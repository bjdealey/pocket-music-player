// The library as a whole: its songs, when it is stored, and who hears of it.
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { readLibrary, type SongId, type StoredSong } from '@pocket-music-player/shared';
import { reportProblem } from '../report';
import type { PickedFile } from './add';
import { createDocuments } from './documents';
import { disk } from './fakeFiles';
import { createLibrary } from './library';

jest.mock('expo-file-system', () => jest.requireActual('./fakeFiles'));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));

/** Songs of their own: an MPEG frame's header, and a number. */
function picked(count: number, { isCopy = false } = {}): PickedFile[] {
  return Array.from({ length: count }, (_, n) => {
    const uri = isCopy ? `file:///cache/${n}.mp3` : `content://media/${n}.mp3`;
    disk.files.set(uri, `\xff\xfb\x90\x00 ${n}`);
    return { uri, name: `${n}.mp3`, bytes: null, isCopy };
  });
}

const OLD: StoredSong = {
  id: '00000000-0000-4000-8000-000000000001' as SongId,
  file: 'music/00000000-0000-4000-8000-000000000001.mp3',
  name: 'old.mp3',
  bytes: 100,
  hash: 'abc',
  addedAt: 1,
  title: 'Old Song',
  artist: '',
  albumArtist: '',
  album: '',
  seconds: 60,
};

/** A song that is stored, with its file: a start leaves out a song whose file is gone. */
const storedBefore = () => {
  disk.files.set(OLD.file, '\xff\xfb\x90\x00 old');
  disk.files.set('library.json', JSON.stringify({ version: 1, songs: [OLD], adding: false }));
};

/** library.json as it is now. */
function stored() {
  const read = readLibrary(disk.files.get('library.json') ?? '');
  if (!read.ok) throw new Error('library.json can not be read');
  return read.value;
}

/** A library whose saves are written down: how many songs, and whether adding goes on. */
function watched() {
  const documents = createDocuments();
  const saves: [number, boolean][] = [];
  const library = createLibrary({
    ...documents,
    save: (name, value, how) => {
      if ('adding' in value) saves.push([value.songs.length, value.adding]);
      return documents.save(name, value, how);
    },
  });
  return { library, saves };
}

const never = () => new AbortController().signal;
const quietly = () => ({ signal: never(), onProgress: () => {} });

beforeEach(() => {
  disk.reset();
  jest.mocked(reportProblem).mockClear();
});

describe('the songs', () => {
  test('that are stored stay, and the new ones follow them', async () => {
    storedBefore();
    const { library } = watched();

    const { added } = await library.add(picked(2), quietly());

    expect(library.songs().map(({ id }) => id)).toEqual([OLD.id, ...added]);
    expect(stored().songs).toEqual(library.songs());
    expect(stored().adding).toBe(false);
  });

  test('of two picks at once are all kept, one pick after the other', async () => {
    const { library, saves } = watched();
    const files = picked(3);

    await Promise.all([
      library.add(files.slice(0, 2), quietly()),
      library.add(files.slice(2), quietly()),
    ]);

    expect(stored().songs).toHaveLength(3);
    expect(saves).toEqual([
      [0, true],
      [2, false],
      [2, true],
      [3, false],
    ]);
  });
});

describe('library.json', () => {
  test('says that adding goes on before the first file, then every 20, and at the end', async () => {
    const { library, saves } = watched();

    await library.add(picked(45), quietly());

    expect(saves).toEqual([
      [0, true],
      [20, true],
      [40, true],
      [45, false],
    ]);
  });

  test('is written once at the end, when that is also a 20th file', async () => {
    const { library, saves } = watched();

    await library.add(picked(40), quietly());

    expect(saves).toEqual([
      [0, true],
      [20, true],
      [40, false],
    ]);
  });

  test('counts skipped files among the 20', async () => {
    const { library, saves } = watched();
    const files = picked(21);
    disk.files.set(files[0]!.uri, 'Notes');

    await library.add(files, quietly());

    expect(saves).toEqual([
      [0, true],
      [19, true],
      [20, false],
    ]);
  });

  test('has what was added up to the last 20th file, should the app end', async () => {
    const { library } = watched();

    await library.add(picked(30), {
      signal: never(),
      onProgress: (done) => {
        if (done === 25) disk.endAfter(0);
      },
    });
    disk.restart();

    expect(stored()).toMatchObject({ adding: true });
    expect(stored().songs).toHaveLength(20);
  });

  test('that can not be written is reported, and the adding goes on', async () => {
    let begun = false;
    disk.before = (_operation, name) => {
      if (begun && name.startsWith('library.json')) throw new Error('Refused');
    };
    const { library } = watched();

    const result = await library.add(picked(2), {
      signal: never(),
      onProgress: () => {
        begun = true;
      },
    });

    expect(result.added).toHaveLength(2);
    expect(library.songs()).toHaveLength(2);
    expect(jest.mocked(reportProblem)).toHaveBeenCalledWith({
      code: 'write-failed',
      format: 'json',
    });
  });
});

describe('subscribers', () => {
  test('hear of new songs when they are stored: every 20 files and at the end', async () => {
    const { library } = watched();
    const heard: [number, number][] = [];
    let done = 0;
    library.subscribe(() => heard.push([done, library.songs().length]));

    await library.add(picked(45), {
      signal: never(),
      onProgress: (now) => {
        done = now;
        // Between those moments the songs are the same list.
        if (now === 19) expect(library.songs()).toEqual([]);
        if (now === 39) expect(library.songs()).toHaveLength(20);
      },
    });

    expect(heard).toEqual([
      [20, 20],
      [40, 40],
      [45, 45],
    ]);
  });

  test('hear of the stored songs once these are read', async () => {
    storedBefore();
    const { library } = watched();
    const heard: number[] = [];
    library.subscribe(() => heard.push(library.songs().length));

    await library.add(picked(1), quietly());

    expect(heard).toEqual([1, 2]);
  });

  test('hear nothing when nothing was added, or after they left', async () => {
    const { library } = watched();
    const stays = jest.fn();
    const leaves = jest.fn();
    library.subscribe(stays);
    library.subscribe(leaves)();

    await library.add([{ uri: 'content://gone', name: 'a', bytes: 1, isCopy: false }], quietly());
    expect(stays).not.toHaveBeenCalled();

    await library.add(picked(1), quietly());
    expect(stays).toHaveBeenCalledTimes(1);
    expect(leaves).not.toHaveBeenCalled();
  });
});

describe('progress and Cancel', () => {
  test('tells the progress after each file, added or not', async () => {
    const { library } = watched();
    const files = picked(3);
    disk.files.set(files[1]!.uri, 'Notes');
    const progress: [number, number, number][] = [];
    const inMusic = () => [...disk.files.keys()].filter((key) => key.startsWith('music/')).length;

    await library.add(files, {
      signal: never(),
      onProgress: (done, all) => progress.push([done, all, inMusic()]),
    });

    expect(progress).toEqual([
      [1, 3, 1],
      [2, 3, 1],
      [3, 3, 2],
    ]);
  });

  test('stops after the present file, and what was added stays', async () => {
    const { library, saves } = watched();
    const files = picked(6);
    const stop = new AbortController();
    const onProgress = jest.fn();

    // Cancel while the third file is being added.
    disk.before = (operation, name) => {
      if (
        operation === 'write' &&
        name.startsWith('music/') &&
        onProgress.mock.calls.length === 2
      ) {
        stop.abort();
      }
    };
    const result = await library.add(files, { signal: stop.signal, onProgress });

    expect(result).toMatchObject({ cancelled: true, skipped: [] });
    expect(result.added).toHaveLength(3);
    expect(onProgress).toHaveBeenCalledTimes(3);
    expect(stored().songs).toHaveLength(3);
    expect(saves.at(-1)).toEqual([3, false]);
    // The originals are all still there.
    expect(files.every(({ uri }) => disk.files.has(uri))).toBe(true);
  });

  test('deletes what the picker left of the files not reached', async () => {
    const { library } = watched();
    const files = picked(4, { isCopy: true });
    const stop = new AbortController();

    await library.add(files, { signal: stop.signal, onProgress: () => stop.abort() });

    expect(files.filter(({ uri }) => disk.files.has(uri))).toEqual([]);
    expect(library.songs()).toHaveLength(1);
  });

  test('that comes before the first file adds none', async () => {
    const { library } = watched();
    const stop = new AbortController();
    stop.abort();

    const result = await library.add(picked(2), { signal: stop.signal, onProgress: () => {} });

    expect(result).toEqual({ added: [], skipped: [], cancelled: true });
    expect(library.songs()).toEqual([]);
  });

  test('that comes with the last file has cancelled nothing', async () => {
    const { library } = watched();
    const stop = new AbortController();

    const result = await library.add(picked(1), {
      signal: stop.signal,
      onProgress: () => stop.abort(),
    });

    expect(result.cancelled).toBe(false);
  });
});

/** A stored song of its own number, with its file, and the cover it shares with others of `cover`. */
function kept(n: number, cover?: string): StoredSong {
  const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;
  return { ...OLD, id, file: `music/${id}.mp3`, name: `${n}.mp3`, hash: `${n}`, cover };
}

const coverOf = (digit: string) => `covers/${digit.repeat(64)}.jpg`;

/** Three songs: the first has a cover of its own, the others share one. */
const THREE = [kept(1, coverOf('a')), kept(2, coverOf('b')), kept(3, coverOf('b'))] as const;

function storedSongs(songs: readonly StoredSong[]) {
  for (const { file, cover } of songs) {
    disk.files.set(file, '\xff\xfb\x90\x00 ...');
    if (cover) disk.files.set(cover, 'jpg');
  }
  disk.files.set('library.json', JSON.stringify({ version: 1, songs, adding: false }));
}

const filesIn = (folder: string) =>
  [...disk.files.keys()].filter((name) => name.startsWith(`${folder}/`)).sort();

const idsOf = (songs: readonly StoredSong[]) => songs.map(({ id }) => id);

/** The app's library, started, with these songs stored. */
async function withStored(songs: readonly StoredSong[] = THREE) {
  storedSongs(songs);
  const { library, saves } = watched();
  await library.start();
  return { library, saves };
}

describe('remove', () => {
  test('takes the songs out of library.json and deletes their files', async () => {
    const { library } = await withStored();

    expect(await library.remove(new Set([THREE[1].id]))).toBe(true);

    expect(idsOf(library.songs())).toEqual([THREE[0].id, THREE[2].id]);
    expect(stored()).toMatchObject({ adding: false, songs: [THREE[0], THREE[2]] });
    expect(filesIn('music')).toEqual([THREE[0].file, THREE[2].file]);
  });

  test('deletes a cover once no other song has it', async () => {
    const { library } = await withStored();

    await library.remove(new Set([THREE[1].id]));
    expect(filesIn('covers')).toEqual([coverOf('a'), coverOf('b')]);

    await library.remove(new Set([THREE[2].id]));
    expect(filesIn('covers')).toEqual([coverOf('a')]);
  });

  test('writes library.json before it deletes anything', async () => {
    const { library } = await withStored();
    disk.steps = [];

    await library.remove(new Set([THREE[0].id]));

    const written = disk.steps.lastIndexOf('rename library.json.new');
    const deleted = disk.steps.filter((step) => /^remove (music|covers)\//.test(step));
    expect(written).toBeGreaterThanOrEqual(0);
    expect(deleted).toEqual([`remove ${THREE[0].file}`, `remove ${coverOf('a')}`]);
    expect(disk.steps.indexOf(deleted[0]!)).toBeGreaterThan(written);
  });

  test('tells of the songs left before their files go', async () => {
    const { library } = await withStored();
    const heard: [SongId[], string[]][] = [];
    library.subscribe(() => heard.push([idsOf(library.songs()), filesIn('music')]));

    await library.remove(new Set([THREE[0].id]));

    expect(heard).toEqual([[[THREE[1].id, THREE[2].id], THREE.map(({ file }) => file)]]);
  });

  test('is put right at the next start, wherever the app ended', async () => {
    const left = [THREE[2]];
    const gone = new Set([THREE[0].id, THREE[1].id]);
    const outcomes = new Set<number>();

    for (let steps = 0, ended = true; ended; steps += 1) {
      disk.reset();
      const { library } = await withStored();
      disk.endAfter(steps);
      await library.remove(gone).catch(() => false);
      ended = disk.left <= 0;
      disk.restart();

      const next = watched().library;
      await next.start();

      const songs = next.songs();
      outcomes.add(songs.length);
      expect([idsOf(THREE), idsOf(left)]).toContainEqual(idsOf(songs));
      // Every file has its song, and every song its file and cover.
      expect(filesIn('music')).toEqual(songs.map(({ file }) => file));
      expect(filesIn('covers')).toEqual([...new Set(songs.map(({ cover }) => cover))]);
    }
    // It ended both before library.json was replaced and after.
    expect([...outcomes].sort()).toEqual([1, 3]);
  });

  test('removes nothing if library.json can’t be written', async () => {
    const { library } = await withStored();
    disk.before = (_operation, name) => {
      if (name.startsWith('library.json')) throw new Error('Refused');
    };
    const hear = jest.fn();
    library.subscribe(hear);

    expect(await library.remove(new Set([THREE[0].id]))).toBe(false);

    expect(hear).not.toHaveBeenCalled();
    expect(library.songs()).toHaveLength(3);
    expect(filesIn('music')).toHaveLength(3);
    expect(filesIn('covers')).toHaveLength(2);
    expect(jest.mocked(reportProblem)).toHaveBeenCalledWith({
      code: 'write-failed',
      format: 'json',
    });
  });

  test.each([
    ['the new library can’t be moved into place', ['library.json.new']],
    ['nor the one before be moved back', ['library.json.new', 'library.old.json']],
  ])('removes nothing at the next start either, if %s', async (_why, refused) => {
    const { library } = await withStored();
    disk.before = (operation, name) => {
      if (operation === 'rename' && refused.includes(name)) throw new Error('Refused');
    };

    expect(await library.remove(new Set(idsOf(THREE)))).toBe(false);
    expect(library.songs()).toHaveLength(3);

    disk.before = () => {};
    const next = watched().library;
    await next.start();

    expect(idsOf(next.songs())).toEqual(idsOf(THREE));
    expect(filesIn('music')).toEqual(THREE.map(({ file }) => file));
    expect(filesIn('covers')).toEqual([coverOf('a'), coverOf('b')]);
  });

  test('removes nothing at the next start either, if library.json couldn’t be read', async () => {
    storedSongs(THREE);
    // The one before is from when there was only the first song.
    const shorter = { version: 1, songs: [THREE[0]], adding: false };
    disk.files.set('library.old.json', JSON.stringify(shorter));
    disk.files.set('library.json', '{');
    disk.before = (operation, name) => {
      if (operation === 'write' && name === 'library.json.new') throw new Error('Refused');
    };
    const { library } = watched();
    await library.start();
    expect(library.songs()).toHaveLength(3);

    disk.before = (operation, name) => {
      if (operation === 'rename' && name === 'library.json.new') throw new Error('Refused');
    };
    expect(await library.remove(new Set([THREE[1].id]))).toBe(false);

    disk.before = () => {};
    const next = watched().library;
    await next.start();

    expect(filesIn('music')).toEqual(THREE.map(({ file }) => file));
    expect(next.songs()).toHaveLength(3);
  });

  test.each([
    ['one step fails', (step: number, failing: number) => step === failing],
    ['every step from one on fails', (step: number, failing: number) => step >= failing],
  ])('answers what the next start finds, when %s', async (_how, fails) => {
    const left = [THREE[1], THREE[2]];
    const answers = new Set<boolean>();

    for (let failing = 0, refused = true; refused; failing += 1) {
      disk.reset();
      const { library } = await withStored();
      // So that there is a library.old.json to be written over.
      disk.files.set('library.old.json', disk.files.get('library.json')!);
      let step = 0;
      refused = false;
      disk.before = (operation) => {
        if (operation === 'read' || !fails(step++, failing)) return;
        refused = true;
        throw new Error('Refused');
      };

      const answer = await library.remove(new Set([THREE[0].id]));
      answers.add(answer);
      const expected = idsOf(answer ? left : THREE);
      expect(idsOf(library.songs())).toEqual(expected);

      disk.before = () => {};
      const next = watched().library;
      await next.start();

      expect(idsOf(next.songs())).toEqual(expected);
      expect(filesIn('music')).toEqual(next.songs().map(({ file }) => file));
      expect(filesIn('covers')).toEqual([...new Set(next.songs().map(({ cover }) => cover))]);
    }
    expect([...answers].sort()).toEqual([false, true]);
  });

  test('removes nothing if the library can’t be read', async () => {
    storedSongs(THREE);
    disk.before = () => {
      throw new Error('Refused');
    };
    const { library, saves } = watched();

    expect(await library.remove(new Set([THREE[0].id]))).toBe(false);

    expect(saves).toEqual([]);
    expect(filesIn('music')).toHaveLength(3);
  });

  test('reads the library first, should nothing have done so', async () => {
    storedSongs(THREE);
    const { library } = watched();

    await library.remove(new Set([THREE[0].id]));

    expect(idsOf(library.songs())).toEqual([THREE[1].id, THREE[2].id]);
  });

  test('leaves all as it is for songs that are not there', async () => {
    const { library, saves } = await withStored();
    saves.length = 0;

    expect(await library.remove(new Set([kept(9).id]))).toBe(true);

    expect(saves).toEqual([]);
    expect(filesIn('music')).toHaveLength(3);
  });

  test('of all songs leaves no file of theirs, and no song', async () => {
    const { library } = await withStored();

    await library.remove(new Set(idsOf(THREE)));

    expect(library.songs()).toEqual([]);
    expect(stored().songs).toEqual([]);
    expect(filesIn('music')).toEqual([]);
    expect(filesIn('covers')).toEqual([]);
  });

  test('deletes the app’s copies only, never the originals', async () => {
    const { library } = watched();
    const files = picked(2);

    const { added } = await library.add(files, quietly());
    await library.remove(new Set(added));

    expect(filesIn('music')).toEqual([]);
    expect(files.every(({ uri }) => disk.files.has(uri))).toBe(true);
  });

  test('takes its turn after the adding that goes on, which would else bring them back', async () => {
    const { library, saves } = await withStored();
    saves.length = 0;

    const adding = library.add(picked(2), quietly());
    const removing = library.remove(new Set([THREE[0].id]));
    await Promise.all([adding, removing]);

    expect(saves).toEqual([
      [3, true],
      [5, false],
      [4, false],
    ]);
    expect(library.songs()).toHaveLength(4);
    expect(filesIn('music')).toHaveLength(4);
  });
});

describe('a change to a song while others are removed', () => {
  /** What the phone's player says of the songs as it loads and plays them. */
  const tellOf = (library: ReturnType<typeof createLibrary>) =>
    Promise.all([
      library.correctSeconds(THREE[0].id, 90),
      library.correctSeconds(THREE[1].id, 90),
      library.markUnplayable(THREE[2].id),
    ]);

  test.each([
    ['written', 'write'],
    ['moved into place', 'rename'],
  ])('that comes while library.json is %s is kept, and brings none back', async (_, moment) => {
    const { library } = await withStored();
    let told: Promise<unknown> | undefined;
    disk.before = (operation, name) => {
      if (operation === moment && name === 'library.json.new') told ??= tellOf(library);
    };

    expect(await library.remove(new Set([THREE[0].id]))).toBe(true);
    await told;

    const left = [
      { ...THREE[1], seconds: 90 },
      { ...THREE[2], unplayable: true },
    ];
    expect(told).toBeDefined();
    expect(stored()).toMatchObject({ adding: false });
    expect(stored().songs).toEqual(left);
    expect(library.songs()).toEqual(left);
    expect(filesIn('music')).toEqual(left.map(({ file }) => file));

    disk.before = () => {};
    const next = watched().library;
    await next.start();
    expect(next.songs()).toEqual(left);
  });

  test('that comes while a removal fails is kept, with all the songs', async () => {
    const { library } = await withStored();
    let told: Promise<unknown> | undefined;
    disk.before = (operation, name) => {
      if (operation !== 'rename' || name !== 'library.json.new' || told) return;
      told = tellOf(library);
      throw new Error('Refused');
    };

    expect(await library.remove(new Set([THREE[0].id]))).toBe(false);
    await told;

    const all = [
      { ...THREE[0], seconds: 90 },
      { ...THREE[1], seconds: 90 },
      { ...THREE[2], unplayable: true },
    ];
    expect(stored().songs).toEqual(all);
    expect(library.songs()).toEqual(all);
  });

  test('does not wait for a removal that waits for adding', async () => {
    const { library } = await withStored();
    let changed: Promise<void> | undefined;
    let removing: Promise<boolean> | undefined;
    const marks: (true | undefined)[] = [];

    await library.add(picked(3), {
      signal: never(),
      onProgress: (done) => {
        if (done === 1) {
          removing = library.remove(new Set([THREE[0].id]));
          changed = library.markUnplayable(THREE[1].id);
        }
        if (done === 3) marks.push(stored().songs[1]?.unplayable);
      },
    });
    await Promise.all([changed, removing]);

    expect(marks).toEqual([true]);
    expect(stored()).toMatchObject({ adding: false });
    expect(stored().songs[0]).toEqual({ ...THREE[1], unplayable: true });
    expect(library.songs()).toHaveLength(5);
  });
});

describe('a removed file that will not go', () => {
  test('is reported by its kind alone, and deleted at the next start', async () => {
    const { library } = await withStored();
    disk.before = (operation, name) => {
      if (operation === 'remove' && name === THREE[0].file) throw new Error('Refused');
    };

    expect(await library.remove(new Set([THREE[0].id]))).toBe(true);
    expect(jest.mocked(reportProblem).mock.calls).toEqual([
      [{ code: 'delete-failed', format: 'mp3' }],
    ]);

    disk.before = () => {};
    await watched().library.start();
    expect(filesIn('music')).toEqual([THREE[1].file, THREE[2].file]);
  });
});

describe('a song that can’t be played', () => {
  const inFile = () => stored().songs.find(({ id }) => id === OLD.id);

  test('is marked in library.json, and subscribers hear of it', async () => {
    storedBefore();
    const { library } = watched();
    const heard: (true | undefined)[] = [];
    library.subscribe(() => heard.push(library.songs()[0]?.unplayable));

    await library.markUnplayable(OLD.id);

    expect(inFile()).toEqual({ ...OLD, unplayable: true });
    expect(library.songs()).toEqual([{ ...OLD, unplayable: true }]);
    expect(heard.at(-1)).toBe(true);
  });

  test('loses the mark when it plays', async () => {
    storedBefore();
    const { library } = watched();
    await library.markUnplayable(OLD.id);

    await library.markPlayable(OLD.id);

    expect(inFile()).toEqual(OLD);
    expect(inFile()).not.toHaveProperty('unplayable');
  });

  test('is written once, however often it is said', async () => {
    storedBefore();
    const { library, saves } = watched();

    await library.markPlayable(OLD.id);
    await library.markUnplayable(OLD.id);
    await library.markUnplayable(OLD.id);

    expect(saves).toEqual([[1, false]]);
  });

  test('that the library does not have changes nothing', async () => {
    storedBefore();
    const { library, saves } = watched();

    await library.markUnplayable('demo:1' as SongId);
    await library.markPlayable('demo:1' as SongId);

    expect(saves).toEqual([]);
  });

  test('marked while files are added leaves it said that adding goes on', async () => {
    storedBefore();
    const { library, saves } = watched();
    let marking: Promise<void> | undefined;

    await library.add(picked(2), {
      signal: never(),
      onProgress: (done) => {
        if (done === 1) marking = library.markUnplayable(OLD.id);
      },
    });
    await marking;

    expect(saves).toEqual([
      [1, true],
      [2, true],
      [3, false],
    ]);
    expect(inFile()?.unplayable).toBe(true);
  });
});

describe('the length that the phone’s player has of a song', () => {
  const seconds = () => stored().songs[0]?.seconds;

  test('corrects the song’s when they differ by more than a second', async () => {
    storedBefore();
    const { library } = watched();

    await library.correctSeconds(OLD.id, 61.5);

    expect(seconds()).toBe(61.5);
    expect(library.songs()[0]?.seconds).toBe(61.5);
  });

  test('leaves it when they differ by a second or less, or is no length', async () => {
    storedBefore();
    const { library, saves } = watched();

    for (const length of [61, 59, 60.5, 0, Number.NaN, Infinity]) {
      await library.correctSeconds(OLD.id, length);
    }

    expect(saves).toEqual([]);
    expect(seconds()).toBe(60);
  });
});
