// What a music file says of its song (spec/SPEC.md, R3.4). The file comes from anywhere, so what
// is read of it is bounded (CONSTRAINTS.md, "Security and privacy"), and nothing here throws.
import type { StoredSong } from '@pocket-music-player/shared';
import { type File, type FileHandle, FileMode } from 'expo-file-system';
import { getCover, type IAudioMetadata, type IOptions, parseFromTokenizer } from 'music-metadata';
import { AbstractRandomAccessTokenizer, EndOfStreamError } from 'strtok3';
import { type Problem, reportProblem } from '../report';

const MB = 1024 * 1024;
export const MAX_TAG_BYTES = 32 * MB;
export const MAX_COVER_BYTES = 20 * MB;
/**
 * How often the file may be asked for something or skipped on in. A long song takes under a hundred
 * calls, and one with junk after every frame some thousands. A file of nothing but tiny parts takes
 * millions, even within MAX_TAG_BYTES: seconds to minutes of that, with the app standing still.
 */
const MAX_CALLS = 50_000;
/**
 * How many entries one list of tags may have, how many all tags of a file together, and how long
 * their texts may be together. A song tagged in full stays far below. The parser holds each new
 * value against all before it, and joins the artists and each role of the people who took part anew
 * with each one: over a small file of very many it takes seconds, with the app standing still.
 */
const MAX_LIST = 1000;
const MAX_TAGS = 5000;
const MAX_TAG_TEXT = 1_000_000;
/** A title or a name is far shorter. The library and the page hold every song's. */
const MAX_TEXT = 500;
/** A week. A header that says more lies, and the stored library takes no number without end. */
const MAX_SECONDS = 7 * 24 * 60 * 60;
/** How much is asked of the file at once, so that small reads don't each go to the system. */
const BLOCK = 64 * 1024;

/** The fields of a stored song that its file gives. */
export type SongTags = Pick<
  StoredSong,
  'title' | 'artist' | 'albumArtist' | 'album' | 'genre' | 'composer' | 'track' | 'disc' | 'seconds'
> & {
  /** The picture as the file holds it. */
  cover?: Uint8Array;
};

/**
 * music-metadata's view of the file's handle. Gives no more than MAX_TAG_BYTES of it, and answers no
 * more than MAX_CALLS calls.
 */
class HandleTokenizer extends AbstractRandomAccessTokenizer {
  fileInfo: { size: number; path: string };
  overLimit = false;
  readFailed = false;
  private readonly handle: FileHandle;
  private read = 0;
  private calls = 0;
  private block: Uint8Array = new Uint8Array(0);
  private blockStart = 0;

  constructor(handle: FileHandle, size: number, name: string) {
    super({ maxBufferSize: MAX_TAG_BYTES });
    this.handle = handle;
    // The name's ending says which parser to try, when the first bytes don't.
    this.fileInfo = { size, path: name };
  }

  override async ignore(length: number): Promise<number> {
    this.count();
    return super.ignore(length);
  }

  private count(): void {
    if (++this.calls > MAX_CALLS) this.giveUp();
  }

  /** To the parser the file ends here, so that it keeps what it has. */
  private giveUp(): never {
    this.overLimit = true;
    throw new EndOfStreamError();
  }

  protected async readAt(
    target: Uint8Array,
    { length, position, mayBeLess }: { length: number; position: number; mayBeLess: boolean },
  ): Promise<number> {
    // Every read and every peek comes through here.
    this.count();
    const wanted = Math.max(0, Math.min(length, this.fileInfo.size - position));
    let done = 0;
    while (done < wanted) {
      const at = position + done - this.blockStart;
      if (at >= 0 && at < this.block.length) {
        const part = this.block.subarray(at, at + wanted - done);
        target.set(part, done);
        done += part.length;
        continue;
      }
      this.block = await this.load(position + done, wanted - done);
      this.blockStart = position + done;
      if (this.block.length === 0) break;
    }
    if (done < length && !mayBeLess) throw new EndOfStreamError();
    return done;
  }

  private async load(position: number, needed: number): Promise<Uint8Array> {
    const left = MAX_TAG_BYTES - this.read;
    if (needed > left) this.giveUp();
    const length = Math.min(Math.max(needed, BLOCK), left, this.fileInfo.size - position);
    try {
      this.handle.offset = position;
      const bytes = await this.handle.readBytes(length);
      this.read += bytes.length;
      return bytes;
    } catch (error) {
      // Passed on to `parse`, whose caller reports it as a failed read.
      this.readFailed = true;
      throw error;
    }
  }
}

/** Where the blocks before a FLAC file's sound start: at its first byte, or behind an ID3 tag. */
async function flacStart(tokenizer: HandleTokenizer): Promise<number | undefined> {
  const head = new Uint8Array(10);
  await tokenizer.peekBuffer(head, { position: 0, mayBeLess: true });
  const [a = 0, b = 0, c = 0, d = 0] = head.subarray(6);
  const start =
    String.fromCharCode(...head.subarray(0, 3)) === 'ID3'
      ? 10 + a * 0x200000 + b * 0x4000 + c * 0x80 + d
      : 0;
  await tokenizer.peekBuffer(head, { position: start, mayBeLess: true });
  return String.fromCharCode(...head.subarray(0, 4)) === 'fLaC' ? start : undefined;
}

/**
 * Whether a FLAC file ends before its blocks do, by the lengths they give. The parser takes such a
 * file as far as it goes, and says nothing of it.
 */
async function flacCutShort(tokenizer: HandleTokenizer): Promise<boolean> {
  const start = await flacStart(tokenizer);
  if (start === undefined) return false;
  const header = new Uint8Array(4);
  let at = start + 4;
  do {
    await tokenizer.peekBuffer(header, { position: at });
    const [, high = 0, middle = 0, low = 0] = header;
    at += 4 + high * 0x10000 + middle * 0x100 + low;
    if (at > tokenizer.fileInfo.size) return true;
    // The top bit marks the last block.
  } while ((header[0] ?? 0) < 0x80);
  return false;
}

type Found = Pick<IAudioMetadata, 'common' | 'format' | 'quality'>;
type Failure = Extract<Problem['code'], 'read-failed' | 'tags-unreadable'>;

/**
 * The parser's observer: hands what was found so far to `keep`, holds the file's tags to MAX_TAGS,
 * and throws once their texts are too long together.
 */
function bounded(keep: (found: Found) => void): NonNullable<IOptions['observer']> {
  let length = 0;
  return ({ metadata, tag }) => {
    keep(metadata);
    // `maxMetadataEntries` bounds each list only. All of a file's tags together, repeats too, the
    // collector bounds by a field of its own, which no option lowers. A test watches the field.
    (metadata as unknown as { maxTotalEntries: number }).maxTotalEntries = MAX_TAGS;
    if (tag.type === 'common' && typeof tag.value === 'string') length += tag.value.length;
    if (length > MAX_TAG_TEXT) throw new Error('Too much text');
  };
}

/** Reads the file as far as it goes: what was found, and what went wrong on the way. */
async function parse(file: File, name: string): Promise<{ found?: Found; failure?: Failure }> {
  let handle: FileHandle | undefined;
  let tokenizer: HandleTokenizer | undefined;
  let found: Found | undefined;
  let failure: Failure | undefined;
  try {
    handle = file.open(FileMode.ReadOnly);
    const size = handle.size ?? file.size;
    tokenizer = new HandleTokenizer(handle, size, name);
    found = await parseFromTokenizer(tokenizer, {
      // ID3v2.3 names no separator, and a slash is part of many names, such as "AC/DC".
      id3v23Separator: '',
      // Asks for a length that no header gives. An MP3's is judged from samples of it. Other kinds
      // are read through for it, which only a file within the limit allows.
      duration: size <= MAX_TAG_BYTES || name.toLowerCase().endsWith('.mp3'),
      estimateDuration: true,
      maxMemoryAllocation: MAX_TAG_BYTES,
      maxMetadataEntries: MAX_LIST,
      // Keeps what has been found, should a later part of the file be broken.
      observer: bounded((metadata) => {
        found = metadata;
      }),
    });
    // A file that was given up on is not walked through again.
    if (!tokenizer.overLimit && (await flacCutShort(tokenizer))) failure = 'tags-unreadable';
  } catch {
    // The error's text can hold what the file holds, so only a code goes on.
    failure = tokenizer && !tokenizer.readFailed ? 'tags-unreadable' : 'read-failed';
  }
  try {
    handle?.close();
  } catch {
    failure ??= 'read-failed';
  }
  if (tokenizer?.overLimit) failure ??= 'tags-unreadable';
  // Neither a length nor a rate: nothing in it was taken for sound.
  if (!found?.format.duration && !found?.format.sampleRate) failure ??= 'tags-unreadable';
  // What the parser skips over it only warns of. "Exceeds": a length that the file doesn't have.
  if (found?.quality.warnings.some(({ message }) => /exceed/i.test(message))) {
    failure ??= 'tags-unreadable';
  }
  return { found, failure };
}

/**
 * A text of the file on one line, and no longer than MAX_TEXT. A file can put a number or bytes
 * where the parser's types promise a text: then there is none.
 */
function text(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .slice(0, MAX_TEXT)
    .replace(/[\uD800-\uDBFF]$/, '')
    .replace(/\p{Cc}+/gu, ' ')
    .trim();
}

/** A track's or a disc's number. */
const place = (value: number | undefined): number | undefined =>
  Number.isSafeInteger(value) && (value as number) > 0 ? value : undefined;

const kinds: readonly Problem['format'][] = ['mp3', 'm4a', 'flac', 'wav'];

/**
 * The song's fields, as far as the file gives them. `name` is what the listener knows the file by:
 * a song without a title is called so, without the ending. A missing artist or album stays empty.
 */
export async function readTags(file: File, name: string = file.name): Promise<SongTags> {
  const format = kinds.find((kind) => name.toLowerCase().endsWith(`.${kind}`)) ?? 'other';
  const { found, failure } = await parse(file, name);
  if (failure) reportProblem({ code: failure, format });

  const common: Partial<IAudioMetadata['common']> = found?.common ?? {};
  const pictures = common.picture ?? [];
  const fitting = pictures.filter(({ data }) => data.length <= MAX_COVER_BYTES);
  if (fitting.length < pictures.length) reportProblem({ code: 'cover-failed', format });
  const cover = getCover({
    common: { ...common, picture: fitting } as IAudioMetadata['common'],
    tracks: [],
  });

  const genre = text(common.genres?.[0]);
  const composer = common.composers?.map(text).filter(Boolean).join(', ').slice(0, MAX_TEXT);
  const track = place(common.trackNumber);
  const disc = place(common.discNumber);
  const seconds = found?.format.duration ?? 0;
  const dot = name.lastIndexOf('.');
  return {
    title: text(common.title) || text(dot > 0 ? name.slice(0, dot) : name),
    artist: text(common.artist),
    albumArtist: text(common.albumArtist),
    album: text(common.album),
    ...(genre && { genre }),
    ...(composer && { composer }),
    ...(track && { track }),
    ...(disc && { disc }),
    seconds: seconds > 0 && seconds <= MAX_SECONDS ? seconds : 0,
    // A copy: the picture's bytes can be a view into all the tags, which would then stay in memory.
    ...(cover && { cover: new Uint8Array(cover.data) }),
  };
}
