// What each start makes of what is on the phone (spec/interfaces.md, "What is stored").
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { readLibrary, type SongId, type StoredSong } from '@pocket-music-player/shared';
import { Directory, Paths } from 'expo-file-system';
import { createHash } from 'node:crypto';
import { reportProblem } from '../report';
import type { PickedFile } from './add';
import { storeCover } from './covers';
import { createDocuments } from './documents';
import { disk } from './fakeFiles';
import { createLibrary } from './library';
import { pickFiles } from './pick';

jest.mock('expo-file-system', () => jest.requireActual('./fakeFiles'));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));
jest.mock('./covers', () => ({
  ...jest.requireActual<typeof import('./covers')>('./covers'),
  storeCover: jest.fn(),
}));

const zeros = (length: number) => '\0'.repeat(length);
const u32 = (n: number) =>
  String.fromCharCode((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
/** An MPEG-1 layer III frame: 128 kbit/s at 44.1 kHz. */
const FRAME = `\xff\xfb\x90\x00${zeros(413)}`;
const frame = (id: string, data: string) => `${id}${u32(data.length)}\0\0${data}`;
/** An ID3v2.3 tag. Its size is under 128, so that it takes one byte. */
const id3 = (...frames: string[]) => {
  const body = frames.join('');
  return `ID3\x03\0\0\0\0\0${String.fromCharCode(body.length)}${body}`;
};
/** A file with a title, or with none. */
const mp3 = (title = '') => (title ? id3(frame('TIT2', `\0${title}`)) : '') + FRAME;

const sha = (content: string) => createHash('sha256').update(content, 'latin1').digest('hex');
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;
const music = (n: number) => `music/${id(n)}.mp3`;
const cover = (letter: string) => `covers/${letter.repeat(64)}.jpg`;

/** A song as library.json has it. */
const song = (n: number, more: Partial<StoredSong> = {}): StoredSong => ({
  id: id(n),
  file: music(n),
  name: `${n}.mp3`,
  bytes: 100,
  hash: 'abc',
  addedAt: n,
  title: `Song ${n}`,
  artist: 'Ada Vale',
  albumArtist: '',
  album: 'Low Tide',
  seconds: 60,
  ...more,
});

const json = (songs: StoredSong[], adding = false) => JSON.stringify({ version: 1, songs, adding });
const player = JSON.stringify({ version: 1, site: 's', player: null, feel: true, buttons: false });
const place = JSON.stringify({ version: 1, index: 0, id: id(1), seconds: 3 });

/** Puts these files on the phone. */
function put(files: Record<string, string>): void {
  for (const [name, content] of Object.entries(files)) disk.files.set(name, content);
}

const onDisk = () => [...disk.files.keys()].sort();

/** library.json as it is now. */
function stored(file = 'library.json') {
  const read = readLibrary(disk.files.get(file) ?? '');
  if (!read.ok) throw new Error(`${file} can not be read`);
  return read.value;
}

const newLibrary = () => createLibrary(createDocuments());

/** The app starts, on the files as they are. */
async function start() {
  disk.restart();
  const library = newLibrary();
  await library.start();
  return library;
}

const ids = (songs: readonly StoredSong[]) => songs.map((one) => one.id).sort();
const reported = () => jest.mocked(reportProblem).mock.calls.map(([problem]) => problem);

beforeEach(() => {
  disk.reset();
  jest.mocked(reportProblem).mockClear();
  jest.mocked(storeCover).mockReset();
});

describe('a start on which all is well', () => {
  test('has the stored songs, and changes nothing', async () => {
    put({ 'library.json': json([song(1), song(2)]), [music(1)]: mp3(), [music(2)]: mp3() });

    const library = await start();

    expect(library.songs()).toEqual([song(1), song(2)]);
    expect(library.addingCutShort()).toBe(false);
    expect(disk.steps).toEqual([]);
  });

  test('on a new phone has no songs, and writes nothing', async () => {
    const library = await start();

    expect(library.songs()).toEqual([]);
    expect(library.addingCutShort()).toBe(false);
    expect(onDisk()).toEqual([]);
  });

  test('is told to those who listen', async () => {
    put({ 'library.json': json([song(1)]), [music(1)]: mp3() });
    const library = newLibrary();
    const heard: number[] = [];
    library.subscribe(() => heard.push(library.songs().length));

    await Promise.all([library.start(), library.start()]);

    expect(heard).toEqual([1]);
  });
});

describe('a song whose file is gone', () => {
  test('is left out, also of library.json', async () => {
    put({ 'library.json': json([song(1), song(2), song(3)]), [music(2)]: mp3() });

    const library = await start();

    expect(library.songs()).toEqual([song(2)]);
    expect(stored().songs).toEqual([song(2)]);
    expect(onDisk()).toEqual(['library.json', 'library.old.json', music(2)]);
  });

  test('is left out when the whole folder is gone', async () => {
    put({ 'library.json': json([song(1)]) });

    expect((await start()).songs()).toEqual([]);
    expect(stored().songs).toEqual([]);
  });
});

describe('a file that library.json does not know, after adding was cut short', () => {
  const apic = frame('APIC', '\0image/jpeg\0\x03\0\xff\xd8\xff\xe0');

  test('is read and added under the ID in its name, with its date', async () => {
    jest.mocked(storeCover).mockResolvedValue(cover('a'));
    const content = id3(frame('TIT2', '\0Blue Kite'), apic) + FRAME;
    put({ 'library.json': json([song(1)], true), [music(1)]: mp3(), [music(2)]: content });
    disk.dates.set(music(2), 1234);

    const library = await start();

    const added = {
      id: id(2),
      file: music(2),
      name: `${id(2)}.mp3`,
      bytes: content.length,
      hash: sha(content),
      addedAt: 1234,
      title: 'Blue Kite',
      artist: '',
      albumArtist: '',
      album: '',
      seconds: expect.any(Number),
      cover: cover('a'),
    };
    expect(library.songs()).toEqual([song(1), added]);
    expect(stored()).toEqual({ version: 1, songs: [song(1), added], adding: false });
  });

  test('without a title is "Unknown Title"', async () => {
    put({ 'library.json': json([], true), [music(1)]: mp3() });

    expect((await start()).songs()).toMatchObject([{ id: id(1), title: 'Unknown Title' }]);
  });

  test('is said once: the next start was not cut short', async () => {
    put({ 'library.json': json([], true), [music(1)]: mp3() });

    expect((await start()).addingCutShort()).toBe(true);
    const next = await start();
    expect(next.addingCutShort()).toBe(false);
    expect(ids(next.songs())).toEqual([id(1)]);
  });

  test('is not needed to say that adding was cut short', async () => {
    put({ 'library.json': json([], true) });
    const library = newLibrary();
    const heard: boolean[] = [];
    library.subscribe(() => heard.push(library.addingCutShort()));

    await library.start();

    expect(heard).toEqual([true]);
    expect(stored().adding).toBe(false);
  });

  test('stays where it is when its name is no song', async () => {
    put({ 'library.json': json([], true), 'music/notes.txt': 'Notes' });

    expect((await start()).songs()).toEqual([]);
    expect(disk.files.get('music/notes.txt')).toBe('Notes');
  });

  test('that can not be read is in the library all the same, and so is never deleted', async () => {
    put({ 'library.json': json([], true), [music(1)]: mp3('Secret') });
    disk.before = (operation, name) => {
      if (operation === 'read' && name === music(1)) throw new Error('Secret is locked');
    };

    const library = await start();
    expect(library.songs()).toMatchObject([{ id: id(1), title: 'Unknown Title', hash: '' }]);
    expect(reported()).toContainEqual({ code: 'read-failed', format: 'mp3' });
    expect(JSON.stringify(reported())).not.toContain('Secret');

    disk.before = () => {};
    expect(ids((await start()).songs())).toEqual([id(1)]);
    expect(disk.files.has(music(1))).toBe(true);
  });
});

describe('a file that library.json does not know, when adding was not cut short', () => {
  test('is deleted, whatever its name', async () => {
    put({
      'library.json': json([song(1)]),
      [music(1)]: mp3(),
      [music(2)]: mp3(),
      'music/half.new': 'x',
    });

    const library = await start();

    expect(ids(library.songs())).toEqual([id(1)]);
    expect(onDisk()).toEqual(['library.json', music(1)]);
  });

  test('that can not be deleted is reported, and the start goes on', async () => {
    put({ 'library.json': json([]), [music(1)]: mp3(), [music(2)]: mp3() });
    disk.before = (operation, name) => {
      if (operation === 'remove' && name === music(1)) throw new Error('Refused');
    };

    await start();

    expect(onDisk()).toEqual(['library.json', music(1)]);
    expect(reported()).toEqual([{ code: 'delete-failed', format: 'mp3' }]);
  });
});

describe('a library.json that can not be read', () => {
  test('gives way to library.old.json, and what that does not know is added', async () => {
    put({
      'library.json': '{"version":1,"so',
      'library.old.json': json([song(1), song(3)]),
      [music(1)]: mp3(),
      [music(2)]: mp3(),
    });

    const library = await start();

    // Song 3's file is gone.
    expect(library.songs()).toMatchObject([song(1), { id: id(2), title: 'Unknown Title' }]);
    expect(library.addingCutShort()).toBe(false);
    expect(stored().songs).toEqual(library.songs());
    expect(disk.files.has(music(2))).toBe(true);
    expect(disk.files.get('library.json.kept')).toBe('{"version":1,"so');
  });

  test('that is not there at all gives way to library.old.json too', async () => {
    put({ 'library.old.json': json([song(1)], true), [music(1)]: mp3(), [music(2)]: mp3() });

    expect(ids((await start()).songs())).toEqual([id(1), id(2)]);
    expect(stored().songs).toHaveLength(2);
  });

  test.each([
    ['both can not be read', { 'library.json': '!', 'library.old.json': '?' }],
    ['neither is there', {}],
  ])('has every file in music/ read, when %s', async (_what, documents) => {
    put({ ...documents, [music(1)]: mp3('One'), [music(2)]: mp3(), 'music/notes.txt': 'Notes' });
    disk.dates.set(music(1), 7);

    const library = await start();

    expect(library.songs()).toMatchObject([
      { id: id(1), title: 'One', addedAt: 7 },
      { id: id(2), title: 'Unknown Title', addedAt: 0 },
    ]);
    expect(library.addingCutShort()).toBe(false);
    expect(stored().songs).toEqual(library.songs());
    // Nothing of the listener's is deleted, also not what is no song.
    expect(onDisk()).toEqual(expect.arrayContaining([music(1), music(2), 'music/notes.txt']));
  });
});

describe('what a start deletes', () => {
  const inbox = 'file:///tmp/com.bjdealey.pocketmusicplayer-Inbox';

  test('is what the picker left, .new files and unused covers, and nothing else', async () => {
    const kept = {
      'library.json': json([song(1, { cover: cover('a') })]),
      'library.old.json': json([song(2, { cover: cover('b') })]),
      'library.json.kept': 'from before',
      'player.json': player,
      'place.json': place,
      [music(1)]: mp3(),
      [cover('a')]: 'jpeg',
      'file:///cache/cover-source-1': 'picture',
      'file:///cache/tune.wav': 'tune',
      'file:///tmp/other': 'x',
      'content://media/original.mp3': mp3(),
    };
    const deleted = {
      'library.json.new': '{',
      'player.json.new': '{',
      'place.json.new': place,
      [cover('b')]: 'jpeg',
      'file:///cache/DocumentPicker/a.mp3': mp3(),
      'file:///cache/DocumentPicker/b.wav': 'x',
      [`${inbox}/c.mp3`]: mp3(),
    };
    put({ ...kept, ...deleted });

    await start();

    expect(onDisk()).toEqual(Object.keys(kept).sort());
    expect(disk.steps.sort()).toEqual(
      Object.keys(deleted)
        .map((name) => `remove ${name}`)
        .sort(),
    );
    expect(reported()).toEqual([]);
  });

  test('is the files that a preview build made in the place of the picker', async () => {
    const environment = process.env.EXPO_PUBLIC_ENVIRONMENT;
    process.env.EXPO_PUBLIC_ENVIRONMENT = 'preview';
    try {
      expect(await pickFiles()).not.toEqual([]);
    } finally {
      process.env.EXPO_PUBLIC_ENVIRONMENT = environment;
    }

    await start();

    expect(onDisk()).toEqual([]);
  });

  test('is not a .new file that is the only copy of its document', async () => {
    put({ 'player.json.new': player, 'place.json': 'broken', 'place.json.new': place });

    await start();

    expect(disk.files.get('player.json.new')).toBe(player);
    expect(disk.files.get('place.json.new')).toBe(place);
    expect((await createDocuments().read('player'))?.value.site).toBe('s');
  });

  test('is not the cover of a song that the start has only just read', async () => {
    jest.mocked(storeCover).mockImplementation(async () => {
      put({ [cover('a')]: 'jpeg' });
      return cover('a');
    });
    const apic = frame('APIC', '\0image/jpeg\0\x03\0\xff\xd8\xff\xe0');
    put({ [music(1)]: id3(apic) + FRAME });

    await start();

    expect(disk.files.get(cover('a'))).toBe('jpeg');
  });

  test('that can not be deleted is reported, and the start goes on', async () => {
    put({ 'player.json': player, 'player.json.new': '{', [cover('b')]: 'jpeg' });
    put({ 'file:///cache/DocumentPicker/a.mp3': 'x' });
    disk.before = (operation) => {
      if (operation === 'remove') throw new Error('Refused');
    };

    await start();

    expect(reported()).toEqual([
      { code: 'delete-failed', format: 'other' },
      { code: 'delete-failed', format: 'json' },
      { code: 'delete-failed', format: 'jpg' },
    ]);
  });

  test("is not what the picker hands to an add that comes before the start's end", async () => {
    put({ [`${inbox}/old.mp3`]: 'left behind', [`${inbox}/new.mp3`]: mp3('New') });
    const picked: PickedFile = {
      uri: `${inbox}/new.mp3`,
      name: 'new.mp3',
      bytes: null,
      isCopy: true,
    };
    const library = newLibrary();

    const adding = library.add([picked], {
      signal: new AbortController().signal,
      onProgress: () => {},
    });
    await Promise.all([library.start(), adding]);

    expect((await adding).skipped).toEqual([]);
    expect(library.songs()).toMatchObject([{ title: 'New' }]);
    expect([...disk.files.keys()].filter((key) => key.startsWith(inbox))).toEqual([]);
  });

  test('is nothing that the picker leaves after the start began', async () => {
    const library = newLibrary();
    const starting = library.start();
    put({ [`${inbox}/new.mp3`]: mp3() });

    await starting;

    expect(disk.files.has(`${inbox}/new.mp3`)).toBe(true);
  });
});

/** A new pick of these files, each a copy as iPhone's picker makes one. */
const copies = (...titles: string[]): PickedFile[] =>
  titles.map((title) => {
    const uri = `file:///cache/DocumentPicker/${title}.mp3`;
    disk.files.set(uri, mp3(title));
    return { uri, name: `${title}.mp3`, bytes: null, isCopy: true };
  });

const quietly = () => ({ signal: new AbortController().signal, onProgress: () => {} });
const inMusic = () => onDisk().filter((name) => name.startsWith('music/'));

/** From now on library.json can not be written. */
const refuseLibrary = () => {
  disk.before = (operation, name) => {
    if (operation === 'empty' && name === 'library.json.new') throw new Error('Refused');
  };
};

describe('a library.json that can not be written while adding', () => {
  test('from the start: nothing goes into music/, and each file is skipped', async () => {
    put({ 'library.json': json([]) });
    const library = await start();
    refuseLibrary();
    const files = copies('One', 'Two');
    put({ 'content://media/three.mp3': mp3('Three') });
    files.push({ uri: 'content://media/three.mp3', name: '3.mp3', bytes: null, isCopy: false });
    const progress: number[] = [];

    const result = await library.add(files, {
      signal: new AbortController().signal,
      onProgress: (done) => progress.push(done),
    });

    expect(result).toEqual({
      added: [],
      skipped: files.map(({ name }) => ({ name, reason: 'cantRead' })),
      cancelled: false,
    });
    expect(progress).toEqual([1, 2, 3]);
    // The picker's copies are gone, the original is not.
    expect(onDisk()).toEqual(['content://media/three.mp3', 'library.json']);
    expect(reported()).toContainEqual({ code: 'write-failed', format: 'json' });
  });

  test('for want of room is said to be that', async () => {
    put({ 'library.json': json([]) });
    const library = await start();
    const files = copies('One');
    disk.room = 0;

    const { skipped } = await library.add(files, quietly());

    expect(skipped).toEqual([{ name: 'One.mp3', reason: 'noSpace' }]);
    expect(inMusic()).toEqual([]);
  });

  test.each([
    ['from the start of the add', 0],
    ['from the first file on', 1],
  ])('%s deletes no song reported as added, at the next start', async (_when, after) => {
    put({ 'library.json': json([]) });
    const library = await start();
    if (after === 0) refuseLibrary();

    const { added } = await library.add(copies('One', 'Two'), {
      signal: new AbortController().signal,
      onProgress: (done) => {
        if (done === after) refuseLibrary();
      },
    });
    disk.before = () => {};
    const next = await start();

    expect(added).toHaveLength(after === 0 ? 0 : 2);
    expect(ids(next.songs())).toEqual([...added].sort());
    expect(inMusic()).toEqual(added.map((one) => `music/${one}.mp3`).sort());
  });
});

describe('a start that could not list music/', () => {
  /** Listing music/ fails this many times. */
  const refuseListing = (times: number) => {
    let left = times;
    disk.before = (operation, name) => {
      if (operation === 'read' && name === 'music' && left-- > 0) throw new Error('Refused');
    };
  };

  test('is tried again by the next add, which then works', async () => {
    put({ 'library.json': json([song(1)]), [music(1)]: mp3() });
    refuseListing(1);
    const library = newLibrary();
    await library.start();
    expect(library.songs()).toEqual([]);
    expect(reported()).toEqual([{ code: 'read-failed', format: 'other' }]);

    const { added } = await library.add(copies('New'), quietly());

    expect(added).toHaveLength(1);
    expect(library.songs()).toMatchObject([song(1), { id: added[0], title: 'New' }]);
    expect(stored().songs).toEqual(library.songs());
    expect(disk.files.has(music(1))).toBe(true);
  });

  test('is tried again by the next start', async () => {
    put({ 'library.json': json([song(1)]), [music(1)]: mp3() });
    refuseListing(1);
    const library = newLibrary();

    await library.start();
    await library.start();

    expect(library.songs()).toEqual([song(1)]);
  });

  test('has an add skip its files, and write nothing over library.json', async () => {
    put({ 'library.json': json([song(1)]), [music(1)]: mp3() });
    refuseListing(1);
    const library = newLibrary();

    const failed = await library.add(copies('One'), quietly());

    expect(failed).toEqual({
      added: [],
      skipped: [{ name: 'One.mp3', reason: 'cantRead' }],
      cancelled: false,
    });
    expect(onDisk()).toEqual(['library.json', music(1)]);
    expect(stored()).toEqual({ version: 1, songs: [song(1)], adding: false });
    expect((await library.add(copies('Two'), quietly())).added).toHaveLength(1);
    expect(library.songs()).toHaveLength(2);
  });

  test('is tried again without deleting the copies that are still to be added', async () => {
    put({ 'library.json': json([song(1)]), [music(1)]: mp3() });
    refuseListing(1);
    const library = newLibrary();
    await library.start();
    expect(reported()).toEqual([{ code: 'read-failed', format: 'other' }]);
    const [first, second] = copies('One', 'Two') as [PickedFile, PickedFile];

    const results = await Promise.all([
      library.add([first], quietly()),
      library.add([second], quietly()),
    ]);

    expect(results.map(({ skipped }) => skipped)).toEqual([[], []]);
    expect(library.songs()).toMatchObject([song(1), { title: 'One' }, { title: 'Two' }]);
  });
});

describe('a listing of music/ that leaves files out, with no error', () => {
  const phone = (adding: boolean) => ({
    'library.json': json([song(1, { cover: cover('a') }), song(2, { cover: cover('b') })], adding),
    'library.old.json': json([song(1, { cover: cover('a') })]),
    [music(1)]: mp3(),
    [music(2)]: mp3(),
    [cover('a')]: 'jpeg',
    [cover('b')]: 'jpeg',
  });
  const everything = () => new Map(disk.files);

  test.each([
    ['nothing', (name: string) => name.startsWith('music/')],
    ['only a part of the files', (name: string) => name === music(2)],
  ])('takes no song for gone when it gives %s', async (_what, unlisted) => {
    for (const adding of [false, true]) {
      disk.reset();
      jest.mocked(reportProblem).mockClear();
      put(phone(adding));
      const before = everything();
      disk.unlisted = unlisted;

      const library = await start();

      expect(library.songs()).toEqual([]);
      expect(reported()).toEqual([{ code: 'read-failed', format: 'other' }]);
      // Nothing but the app's own probe is written or deleted.
      expect(disk.steps.filter((step) => !step.endsWith(' music/.probe'))).toEqual([]);
      expect(everything()).toEqual(before);

      disk.unlisted = () => false;
      expect(ids((await start()).songs())).toEqual([id(1), id(2)]);
      expect([...disk.files.keys()]).toEqual(expect.arrayContaining([...before.keys()]));
      if (!adding) expect(everything()).toEqual(before);
    }
  });

  test.each([
    ['the first add was cut short', { 'library.json': json([], true) }],
    ['both library files are broken', { 'library.json': '!', 'library.old.json': '?' }],
    ['library.old.json has no song', { 'library.old.json': json([]) }],
  ])('loses nothing when no stored song can show it: %s', async (_what, documents) => {
    put({ ...documents, [music(1)]: mp3(), [music(2)]: mp3() });
    disk.unlisted = (name) => name.startsWith('music/');
    const library = newLibrary();
    await library.start();

    expect(reported()).toContainEqual({ code: 'read-failed', format: 'other' });
    // Nothing may be written that would have a later start delete the files.
    const { added } = await library.add(copies('New'), quietly());
    expect(added).toEqual([]);
    expect(inMusic()).toEqual([music(1), music(2)]);

    disk.unlisted = () => false;
    expect(ids((await start()).songs())).toEqual([id(1), id(2)]);
    expect(inMusic()).toEqual([music(1), music(2)]);
  });

  test('is made again when only the first one failed, with no stored song to show it', async () => {
    put({ 'library.json': json([], true), [music(1)]: mp3() });
    let listings = 0;
    disk.before = (operation, name) => {
      if (operation === 'read' && name === 'music') listings += 1;
    };
    disk.unlisted = (name) => name.startsWith('music/') && listings === 1;

    expect(ids((await start()).songs())).toEqual([id(1)]);
    expect(inMusic()).toEqual([music(1)]);
  });

  test('is not suspected of a music/ that is empty', async () => {
    put({ 'library.json': json([], true) });
    new Directory(Paths.document, 'music').create();

    const library = await start();

    expect(library.addingCutShort()).toBe(true);
    expect(stored().adding).toBe(false);
    expect(onDisk()).toEqual(['library.json', 'library.old.json']);
    expect(reported()).toEqual([]);
  });
});

describe('a start that fails', () => {
  test('to write library.json reports it, has the songs, and reads them again', async () => {
    put({ 'library.json': json([], true), [music(1)]: mp3() });
    disk.before = (operation, name) => {
      if (operation === 'empty' && name === 'library.json.new') throw new Error('No space');
    };

    const library = await start();

    expect(ids(library.songs())).toEqual([id(1)]);
    expect(reported()).toEqual([{ code: 'write-failed', format: 'json' }]);
    expect(stored().adding).toBe(true);
    expect(disk.files.has(music(1))).toBe(true);
  });

  test('to list music/ takes no song for gone, and writes and deletes nothing', async () => {
    put({ 'library.json': json([song(1)]), [music(1)]: mp3(), [music(2)]: mp3() });
    disk.before = (operation, name) => {
      if (operation === 'read' && name === 'music') throw new Error('Refused');
    };
    const library = newLibrary();

    await expect(library.start()).resolves.toBeUndefined();

    expect(library.songs()).toEqual([]);
    expect(reported()).toEqual([{ code: 'read-failed', format: 'other' }]);
    expect(JSON.stringify(reported())).not.toContain('Refused');
    expect(disk.steps).toEqual([]);
  });

  test('the library says that it is read only once it is', async () => {
    put({ 'library.json': json([song(1)]), [music(1)]: mp3() });
    disk.before = (operation, name) => {
      if (operation === 'read' && name === 'music') throw new Error('Refused');
    };
    const library = newLibrary();
    expect(library.isRead()).toBe(false);

    await library.start();
    expect(library.isRead()).toBe(false);

    disk.before = () => {};
    await library.start();
    expect(library.isRead()).toBe(true);
  });

  test.each([
    ['adding was cut short', { 'library.json': json([song(1)], true) }],
    ['library.json is broken', { 'library.json': '!', 'library.old.json': json([song(1)]) }],
    ['both are broken', { 'library.json': '!', 'library.old.json': '?' }],
    ['a song is gone', { 'library.json': json([song(1), song(9)]) }],
  ])('by the app ending at any step loses nothing: %s', async (_what, documents) => {
    const gone = _what === 'a song is gone';
    for (let steps = 0; ; steps += 1) {
      disk.reset();
      put({ [music(1)]: mp3() });
      if (!gone) put({ [music(2)]: mp3() });
      put(documents as Record<string, string>);

      disk.endAfter(steps);
      const ended = await newLibrary()
        .start()
        .then(
          () => disk.left <= 0,
          () => true,
        );
      const library = await start();

      expect(ids(library.songs())).toEqual(gone ? [id(1)] : [id(1), id(2)]);
      expect(ids(stored().songs)).toEqual(ids(library.songs()));
      expect(disk.files.has(music(1))).toBe(true);
      if (!ended) break;
    }
  });
});
