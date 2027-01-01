// What `add` does with each file it is given (spec/interfaces.md, "Library in the app").
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { createHash } from 'node:crypto';
import { reportProblem } from '../report';
import type { PickedFile } from './add';
import { storeCover } from './covers';
import { createDocuments } from './documents';
import { disk } from './fakeFiles';
import { createLibrary } from './library';

jest.mock('expo-file-system', () => jest.requireActual('./fakeFiles'));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));
jest.mock('./covers', () => ({ storeCover: jest.fn(), unusedCovers: () => [] }));

const MB = 1024 * 1024;

// The starts of files of each kind, as texts of one character for each byte.
const zeros = (length: number) => '\0'.repeat(length);
const u32 = (n: number) =>
  String.fromCharCode((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const le32 = (n: number) => [...u32(n)].reverse().join('');
/** An MPEG-1 layer III frame's header: 128 kbit/s at 44.1 kHz. */
const FRAME = `\xff\xfb\x90\x00${zeros(413)}`;
const frame = (id: string, data: string) => `${id}${u32(data.length)}\0\0${data}`;
/** An ID3v2.3 tag. Its size is under 128, so that it takes one byte. */
const id3 = (...frames: string[]) => {
  const body = frames.join('');
  return `ID3\x03\0\0\0\0\0${String.fromCharCode(body.length)}${body}`;
};
const title = (text: string) => frame('TIT2', `\0${text}`);
const MP3 = id3(title('Blue Kite')) + FRAME;
const FLAC = `fLaC\x80\0\0\x22${zeros(34)}`;
const WAV = `RIFF${le32(36)}WAVEfmt ${le32(16)}${zeros(16)}data${le32(0)}`;
const mp4 = (brand: string) => `${u32(20)}ftyp${brand}${u32(0)}${brand}`;

/** A file as the picker hands it over: a copy of its own (iPhone), or the original (Android). */
function picked(name: string, content: string, { isCopy = false } = {}): PickedFile {
  const uri = isCopy ? `file:///cache/${name}` : `content://media/${name}`;
  disk.files.set(uri, content);
  return { uri, name, bytes: content.length, isCopy };
}

const newLibrary = () => createLibrary(createDocuments());
const add = (files: PickedFile[], library = newLibrary()) =>
  library.add(files, { signal: new AbortController().signal, onProgress: () => {} });

const inMusic = () => [...disk.files.keys()].filter((key) => key.startsWith('music/'));
const reasons = async (files: PickedFile[]) =>
  (await add(files)).skipped.map(({ reason }) => reason);
const reported = () => jest.mocked(reportProblem).mock.calls.map(([problem]) => problem);

beforeEach(() => {
  disk.reset();
  jest.mocked(reportProblem).mockClear();
  jest.mocked(storeCover).mockReset();
});

describe('what counts as music, by its first bytes', () => {
  test.each([
    ['mp3', 'a tag and frames', MP3],
    ['mp3', 'frames alone', FRAME],
    ['mp3', 'MPEG-2 frames', `\xff\xf3\x90\x00${zeros(100)}`],
    ['m4a', "Apple's own brand", mp4('M4A ')],
    ['m4a', 'an audio book', mp4('M4B ')],
    ['m4a', 'the common brand of MP4', mp4('mp42')],
    ['m4a', 'the base brand of MP4', mp4('isom')],
    ['flac', 'its mark', FLAC],
    ['flac', 'a tag before its mark', id3(title('x')) + FLAC],
    ['wav', 'a RIFF of waves', WAV],
  ])('takes %s: %s', async (kind, _what, content) => {
    const library = newLibrary();
    // A name's ending says nothing.
    const result = await add([picked('song.bin', content)], library);

    expect(result.skipped).toEqual([]);
    const [song] = library.songs();
    expect(song?.file).toBe(`music/${song?.id}.${kind}`);
    expect(disk.files.get(song?.file ?? '')).toBe(content);
  });

  test.each([
    ['nothing', ''],
    ['a text', 'Shopping list'],
    ['a picture', `\xff\xd8\xff\xe0${zeros(20)}`],
    ['a picture in the form of MP4', mp4('heic')],
    ['a film', mp4('qt  ')],
    ['a film of Apple', mp4('M4V ')],
    ['AAC without a file around it', `\xff\xf1\x50\x80${zeros(20)}`],
    ['the same behind a tag', `${id3(title('x'))}\xff\xf1\x50\x80${zeros(20)}`],
    ['Ogg', `OggS${zeros(20)}`],
    ['a RIFF of another kind', `RIFF${le32(4)}AVI `],
    ['a text in UTF-16', '\xff\xfeH\0i\0'],
  ])('skips %s as notMusic', async (_what, content) => {
    const result = await add([picked('song.mp3', content)]);

    expect(result).toEqual({
      added: [],
      skipped: [{ name: 'song.mp3', reason: 'notMusic' }],
      cancelled: false,
    });
    expect(inMusic()).toEqual([]);
  });
});

describe('the song that is added', () => {
  test('has what the file says, and what the app knows of it', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(1234);
    const library = newLibrary();
    const file = picked('01 kite.mp3', MP3);

    const { added } = await add([file], library);

    expect(library.songs()).toEqual([
      {
        id: added[0],
        file: `music/${added[0]}.mp3`,
        name: '01 kite.mp3',
        bytes: MP3.length,
        hash: createHash('sha256').update(MP3, 'latin1').digest('hex'),
        addedAt: 1234,
        title: 'Blue Kite',
        artist: '',
        albumArtist: '',
        album: '',
        seconds: expect.any(Number),
      },
    ]);
    jest.restoreAllMocks();
  });

  test.each([
    ['road.mp3', 'road'],
    // The wrong ending is not part of the name, and another dot is.
    ['road.wav', 'road'],
    ['Road. Part 2', 'Road. Part 2'],
  ])('without a title is called after its name: %s', async (name, expected) => {
    const library = newLibrary();
    await add([picked(name, FRAME)], library);
    expect(library.songs()[0]?.title).toBe(expected);
  });

  test('has its cover kept', async () => {
    const path = `covers/${'a'.repeat(64)}.jpg`;
    jest.mocked(storeCover).mockResolvedValue(path);
    const apic = frame('APIC', '\0image/jpeg\0\x03\0\xff\xd8\xff\xe0');
    const library = newLibrary();

    await add([picked('a.mp3', id3(apic) + FRAME)], library);

    expect(library.songs()[0]?.cover).toBe(path);
    expect(jest.mocked(storeCover)).toHaveBeenCalledWith(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));
  });

  test('is in a file named by a new UUID alone', async () => {
    await add([picked('Secret Song.mp3', MP3), picked('Other.wav', WAV)]);

    const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}';
    expect(inMusic().sort()).toEqual([
      expect.stringMatching(new RegExp(`^music/${uuid}\\.(mp3|wav)$`)),
      expect.stringMatching(new RegExp(`^music/${uuid}\\.(mp3|wav)$`)),
    ]);
  });
});

describe('a file that is there already', () => {
  test('is not added again, however it is called', async () => {
    const first = newLibrary();
    await add([picked('a.mp3', MP3)], first);

    // After a restart: what is stored counts.
    const result = await add([picked('b.mp3', MP3)]);

    expect(result.skipped).toEqual([{ name: 'b.mp3', reason: 'alreadyThere' }]);
    expect(inMusic()).toHaveLength(1);
  });

  test('is not added twice from one pick', async () => {
    expect(await reasons([picked('a.mp3', MP3), picked('b.mp3', MP3)])).toEqual(['alreadyThere']);
    expect(inMusic()).toHaveLength(1);
  });

  test('is told apart from another of the same size', async () => {
    const other = `${MP3.slice(0, -1)}\x01`;
    const result = await add([picked('a.mp3', MP3), picked('b.mp3', other)]);
    expect(result.added).toHaveLength(2);
  });
});

describe('space', () => {
  /** The room that is free, with what is on the disk now. */
  const free = (bytes: number) => {
    disk.room = [...disk.files.values()].reduce((sum, content) => sum + content.length, bytes);
  };

  test('is checked before each file, which is then not begun', async () => {
    const big = picked('big.wav', WAV + zeros(2 * MB));
    const small = picked('small.mp3', MP3);
    free(51 * MB);

    const result = await add([big, small]);

    expect(result.skipped).toEqual([{ name: 'big.wav', reason: 'noSpace' }]);
    expect(result.added).toHaveLength(1);
    expect(disk.steps.filter((done) => /(empty|write) music\//.test(done))).toHaveLength(3);
  });

  test('leaves room for the library itself', async () => {
    const file = picked('a.mp3', MP3);
    free(49 * MB);
    expect(await reasons([file])).toEqual(['noSpace']);
    expect(inMusic()).toEqual([]);
  });

  test("is not asked twice for the picker's copy, which only moves", async () => {
    const big = picked('big.wav', WAV + zeros(2 * MB), { isCopy: true });
    free(51 * MB);
    expect(await reasons([big])).toEqual([]);
  });
});

describe('moving and copying', () => {
  test("moves the picker's copy", async () => {
    const file = picked('a.mp3', MP3, { isCopy: true });

    await add([file]);

    expect(disk.files.has(file.uri)).toBe(false);
    expect(disk.steps).toContain(`rename ${file.uri}`);
    expect(disk.steps.filter((done) => done.startsWith('write music/'))).toEqual([]);
  });

  test('copies another file, and leaves it as it was', async () => {
    const file = picked('a.mp3', MP3);

    await add([file]);

    expect(disk.files.get(file.uri)).toBe(MP3);
    expect(inMusic().map((key) => disk.files.get(key))).toEqual([MP3]);
  });
});

describe('a file that fails', () => {
  test('that is not there is cantRead', async () => {
    const gone = { uri: 'content://media/gone', name: 'gone.mp3', bytes: null, isCopy: false };
    expect(await reasons([gone])).toEqual(['cantRead']);
    expect(reported()).toEqual([{ code: 'read-failed', format: 'other' }]);
  });

  test('that can not be read is cantRead, and the others are added', async () => {
    const files = [picked('secret.mp3', MP3), picked('b.wav', WAV)];
    disk.before = (operation, name) => {
      if (operation === 'read' && name === files[0]?.uri) throw new Error('secret is locked');
    };

    const result = await add(files);

    expect(result.skipped).toEqual([{ name: 'secret.mp3', reason: 'cantRead' }]);
    expect(result.added).toHaveLength(1);
    expect(JSON.stringify(reported())).not.toContain('secret');
  });

  test.each([false, true])(
    'half way into music/ leaves nothing there (picker copy: %s)',
    async (isCopy) => {
      const file = picked('a.mp3', MP3, { isCopy });
      let writes = 0;
      disk.before = (operation, name) => {
        // The second half of a copy, or the move itself.
        if (operation === 'write' && name.startsWith('music/') && ++writes === 2) {
          throw new Error('Refused');
        }
        if (operation === 'rename' && name === file.uri) throw new Error('Refused');
      };

      expect(await reasons([file])).toEqual(['cantRead']);
      expect(inMusic()).toEqual([]);
      expect(disk.files.has(file.uri)).toBe(!isCopy);
      expect(reported()).toContainEqual({ code: 'write-failed', format: 'mp3' });
    },
  );
});

describe('what the picker left', () => {
  test('is deleted, whatever became of the file, and no original is', async () => {
    await add([picked('there.mp3', MP3)]);

    await add([
      picked('notes.txt', 'Notes', { isCopy: true }),
      picked('there.mp3', MP3, { isCopy: true }),
      picked('new.wav', WAV, { isCopy: true }),
      picked('original.txt', 'Notes'),
    ]);

    const left = [...disk.files.keys()].filter((key) => /^(file:\/\/\/cache|content:)/.test(key));
    expect(left.sort()).toEqual(['content://media/original.txt', 'content://media/there.mp3']);
  });

  test('is deleted when there is no space for it', async () => {
    const file = picked('a.mp3', MP3, { isCopy: true });
    disk.room = MP3.length;

    expect(await reasons([file])).toEqual(['noSpace']);
    expect(disk.files.has(file.uri)).toBe(false);
  });

  test('that can not be deleted is reported, and throws nothing', async () => {
    const file = picked('a.txt', 'Notes', { isCopy: true });
    disk.before = (operation, name) => {
      if (operation === 'remove' && name === file.uri) throw new Error('Refused');
    };

    expect(await reasons([file])).toEqual(['notMusic']);
    expect(reported()).toEqual([{ code: 'delete-failed', format: 'other' }]);
  });
});

test('the names of skipped files go nowhere but to the caller', async () => {
  const result = await add([picked('Private Name.txt', 'Notes')]);

  expect(result.skipped).toEqual([{ name: 'Private Name.txt', reason: 'notMusic' }]);
  expect(disk.files.get('library.json')).not.toContain('Private Name');
  expect(JSON.stringify(reported())).not.toContain('Private Name');
});
