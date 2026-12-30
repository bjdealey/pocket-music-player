// One picked file's way into the library (spec/SPEC.md, R3.2 to R3.6). The file comes from anywhere:
// only its first bytes say what it is, and only a new ID names the app's copy.
import type { SongId, StoredSong } from '@pocket-music-player/shared';
import { randomUUID } from 'expo-crypto';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { type Problem, reportProblem } from '../report';
import { storeCover } from './covers';
import { readTags } from './tags';

/** `isCopy`: a copy that the picker made, as iPhone's always does. It is moved, or else deleted. */
export type PickedFile = { uri: string; name: string; bytes: number | null; isCopy: boolean };
export type SkipReason = 'notMusic' | 'alreadyThere' | 'noSpace' | 'cantRead';
export type Outcome = { song: StoredSong } | { skipped: SkipReason };

/** Kept free for library.json with the copy before it and the one being written, and for covers. */
const SPARE_BYTES = 50 * 1024 * 1024;
const FOLDER = 'music';

type Kind = 'mp3' | 'm4a' | 'flac' | 'wav';

/** The major brands of an MP4 file with sound. Pictures and films of Apple's have others. */
const M4A_BRANDS = [
  ...['M4A ', 'M4B ', 'mp41', 'mp42', 'dash'],
  ...['isom', 'iso2', 'iso4', 'iso5', 'iso6'],
];

const latin = (bytes: Uint8Array) => String.fromCharCode(...bytes);

/** Whether there is too little room for so many further bytes. */
export const outOfRoom = (bytes = 0): boolean => Paths.availableDiskSpace < bytes + SPARE_BYTES;

/** The header of an MPEG audio frame of layer III. */
const isMp3Frame = ([a = 0, b = 0, c = 0]: Uint8Array) =>
  a === 0xff &&
  (b & 0xe0) === 0xe0 &&
  // A version and a layer III, then a bit rate and a sample rate that there are.
  (b & 0x18) !== 0x08 &&
  (b & 0x06) === 0x02 &&
  (c & 0xf0) !== 0xf0 &&
  (c & 0x0c) !== 0x0c;

/** The header of an AAC frame with no file around it (ADTS), which is not taken. */
const isAacFrame = ([a = 0, b = 0]: Uint8Array) => a === 0xff && (b & 0xf6) === 0xf0;

/** What the file is by its first bytes, or nothing for what is not taken. Throws if unreadable. */
async function kindOf(file: File): Promise<Kind | undefined> {
  const handle = file.open(FileMode.ReadOnly);
  try {
    // From where a handle starts, without a seek: not every provider's file on Android has one.
    const head = await handle.readBytes(12);
    const start = latin(head);
    if (start.startsWith('fLaC')) return 'flac';
    if (start.startsWith('RIFF') && start.slice(8) === 'WAVE') return 'wav';
    if (start.slice(4, 8) === 'ftyp') {
      return M4A_BRANDS.includes(start.slice(8)) ? 'm4a' : undefined;
    }
    if (!start.startsWith('ID3')) return isMp3Frame(head) ? 'mp3' : undefined;
    // A tag says nothing of the sound behind it.
    const [a = 0, b = 0, c = 0, d = 0] = head.subarray(6);
    handle.offset = 10 + a * 0x200000 + b * 0x4000 + c * 0x80 + d;
    const behind = await handle.readBytes(4);
    if (latin(behind) === 'fLaC') return 'flac';
    return isAacFrame(behind) ? undefined : 'mp3';
  } finally {
    handle.close();
  }
}

/** Deletes a file if it is there. One that stays is reported, and nothing is thrown. */
export function discardFile(uri: string, format: Problem['format']): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    reportProblem({ code: 'delete-failed', format });
  }
}

/** Deletes the picker's copy, if it is still there. An original is never touched. */
export function discardCopy({ uri, isCopy }: PickedFile): void {
  if (isCopy) discardFile(uri, 'other');
}

/** The listener's name for the file, with the ending of what the file is. */
const nameAs = (name: string, kind: Kind) =>
  `${name.replace(/\.(mp3|m4a|m4b|mp4|flac|wav)$/i, '')}.${kind}`;

/**
 * Brings the file into music/, unless it is one of `songs` already. Never throws. A file that is
 * skipped leaves nothing in music/, and no copy of the picker's stays in either case.
 */
export async function addFile(picked: PickedFile, songs: readonly StoredSong[]): Promise<Outcome> {
  let kind: Kind | undefined;
  let target: File | undefined;
  try {
    const source = new File(picked.uri);
    kind = await kindOf(source);
    if (!kind) return { skipped: 'notMusic' };

    const bytes = source.size;
    const hash = await source.digest('SHA-256');
    if (songs.some((song) => song.bytes === bytes && song.hash === hash)) {
      return { skipped: 'alreadyThere' };
    }
    // The picker's copy only moves, so it takes no further room.
    if (outOfRoom(picked.isCopy ? 0 : bytes)) {
      return { skipped: 'noSpace' };
    }

    const id = randomUUID() as SongId;
    const path = `${FOLDER}/${id}.${kind}`;
    target = new File(Paths.document, path);
    new Directory(Paths.document, FOLDER).create({ intermediates: true, idempotent: true });
    // A move changes `source` to name where the file now is, and leaves `target` as it was.
    await (picked.isCopy ? source.move(target) : source.copy(target));

    const { cover, ...tags } = await readTags(target, nameAs(picked.name, kind));
    const stored = cover && (await storeCover(cover));
    return {
      song: {
        id,
        file: path,
        name: picked.name,
        bytes,
        hash,
        addedAt: Date.now(),
        ...tags,
        ...(stored && { cover: stored }),
      },
    };
  } catch {
    // The error's text can hold the file's name, so only a code goes on.
    reportProblem({ code: target ? 'write-failed' : 'read-failed', format: kind ?? 'other' });
    if (target) discardFile(target.uri, kind ?? 'other');
    return { skipped: 'cantRead' };
  } finally {
    discardCopy(picked);
  }
}
