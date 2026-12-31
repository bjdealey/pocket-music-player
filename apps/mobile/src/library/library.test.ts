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
    save: (name, value) => {
      if ('adding' in value) saves.push([value.songs.length, value.adding]);
      return documents.save(name, value);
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
