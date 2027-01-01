import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { LibraryFile, PlaceFile, PlayerFile, SongId } from '@pocket-music-player/shared';
import { reportProblem } from '../report';
import { createDocuments, type Documents } from './documents';
import { disk, type Operation } from './fakeFiles';

jest.mock('expo-file-system', () => jest.requireActual('./fakeFiles'));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));

const songId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;

/** A library that says which one it is by how many songs it has. */
const library = (songs: number): LibraryFile => ({
  version: 1,
  songs: Array.from({ length: songs }, (_, n) => ({
    id: songId(n),
    file: `music/${songId(n)}.mp3`,
    name: `${n}.mp3`,
    bytes: 100,
    hash: 'abc',
    addedAt: 1,
    title: `Song ${n}`,
    artist: 'Ada Vale',
    albumArtist: 'Ada Vale',
    album: 'Low Tide',
    seconds: 60,
  })),
  adding: false,
});

const player = (site: string): PlayerFile => ({
  version: 1,
  site,
  player: null,
  feel: true,
  buttons: false,
});

const place = (seconds: number): PlaceFile => ({ version: 1, index: 0, id: songId(1), seconds });

const json = (value: unknown) => JSON.stringify(value);

/** What is found after the app starts again. */
async function found<N extends keyof Documents>(name: N) {
  disk.restart();
  return createDocuments().read(name);
}

const failOn = (operation: Operation, name: string) => {
  disk.before = (now, file) => {
    if (now === operation && file === name) throw new Error('Refused');
  };
};

beforeEach(() => {
  disk.reset();
  jest.mocked(reportProblem).mockClear();
});

describe('saving a document', () => {
  test('there is nothing before the first save', async () => {
    expect(await createDocuments().read('library')).toBeNull();
  });

  test('what is saved is read again', async () => {
    const documents = createDocuments();

    expect(await documents.save('library', library(2))).toEqual({ ok: true });
    expect(await documents.save('player', player('a'))).toEqual({ ok: true });
    expect(await documents.save('place', place(3))).toEqual({ ok: true });

    expect(await found('library')).toEqual({ value: library(2), from: 'newest' });
    expect(await found('player')).toEqual({ value: player('a'), from: 'newest' });
    expect(await found('place')).toEqual({ value: place(3), from: 'newest' });
    expect([...disk.files.keys()].sort()).toEqual(['library.json', 'place.json', 'player.json']);
  });

  test('a document is written to <file>.new and then moved over the old one', async () => {
    const documents = createDocuments();
    await documents.save('player', player('a'));
    disk.steps = [];

    await documents.save('player', player('b'));

    expect(disk.steps).toEqual([
      'empty player.json.new',
      'write player.json.new',
      'write player.json.new',
      'remove player.json',
      'rename player.json.new',
    ]);
    expect(disk.files.get('player.json')).toBe(json(player('b')));
  });

  test('the library before is kept as library.old.json', async () => {
    const documents = createDocuments();
    await documents.save('library', library(1));
    await documents.save('library', library(2));
    await documents.save('library', library(3));

    expect(disk.files.get('library.json')).toBe(json(library(3)));
    expect(disk.files.get('library.old.json')).toBe(json(library(2)));
  });

  test('a later change to the value does not change what is written', async () => {
    const value = player('a');
    const saved = createDocuments().save('player', value);
    value.site = 'changed';
    await saved;

    expect(disk.files.get('player.json')).toBe(json(player('a')));
  });
});

describe('the order of writes', () => {
  const written = () => disk.steps.filter((step) => step.startsWith('empty'));

  test('one write ends before the next begins, in the order they were asked for', async () => {
    const documents = createDocuments();

    await Promise.all([
      documents.save('player', player('a')),
      documents.save('library', library(1)),
      documents.save('place', place(1)),
    ]);

    expect(disk.steps.map((step) => step.split(' ')[1]!.split('.')[0])).toEqual([
      ...Array(4).fill('player'),
      ...Array(4).fill('library'),
      ...Array(4).fill('place'),
    ]);
  });

  test('of several that wait for one file only the newest is written, and all are answered', async () => {
    const documents = createDocuments();
    const first = documents.save('place', place(1));
    // Under way now, so it no longer waits.
    await new Promise((resolve) => setImmediate(resolve));
    disk.steps = [];
    const waiting = [2, 3, 4].map((seconds) => documents.save('player', player(`${seconds}`)));

    expect(await Promise.all([first, ...waiting])).toEqual(Array(4).fill({ ok: true }));
    expect(written().filter((step) => step.includes('player'))).toHaveLength(1);
    expect(disk.files.get('player.json')).toBe(json(player('4')));
  });

  test('the newest takes its turn after what was asked for before it', async () => {
    const documents = createDocuments();

    await Promise.all([
      documents.save('library', library(1)),
      documents.save('player', player('a')),
      documents.save('library', library(2)),
    ]);

    expect(written()).toEqual(['empty player.json.new', 'empty library.json.new']);
    expect(disk.files.get('library.json')).toBe(json(library(2)));
  });

  test('a read sees the writes asked for before it, and none asked for after', async () => {
    const documents = createDocuments();

    const before = documents.save('player', player('a'));
    const read = documents.read('player');
    const after = documents.save('player', player('b'));

    expect(await read).toEqual({ value: player('a'), from: 'newest' });
    await Promise.all([before, after]);
    expect(disk.files.get('player.json')).toBe(json(player('b')));
  });
});

/** How many steps a save takes, after `prepare`. */
async function stepsOf(prepare: () => Promise<unknown>, save: () => Promise<unknown>) {
  disk.reset();
  await prepare();
  disk.steps = [];
  await save();
  return disk.steps.length;
}

describe('a save that is cut short', () => {
  /** Two saves, so that there is a current library and the one before. */
  const twoSaves = async () => {
    const documents = createDocuments();
    await documents.save('library', library(1));
    await documents.save('library', library(2));
  };
  const save = (songs: number) => createDocuments().save('library', library(songs));

  test('after any step the old or the new library is read', async () => {
    const steps = await stepsOf(twoSaves, () => save(3));
    expect(steps).toBeGreaterThanOrEqual(6);
    const seen = new Set<number>();

    for (let done = 0; done <= steps; done++) {
      disk.reset();
      await twoSaves();
      disk.endAfter(done);
      await save(3);

      const after = await found('library');

      expect(after?.from).toBe('newest');
      expect([library(2), library(3)]).toContainEqual(after?.value);
      seen.add(after!.value.songs.length);
    }
    expect([...seen]).toEqual([2, 3]);
  });

  test('a second save cut short after any step, straight after the first, loses nothing', async () => {
    const steps = await stepsOf(twoSaves, () => save(3));

    for (let first = 0; first <= steps; first++) {
      for (let second = 0; second <= steps + 1; second++) {
        disk.reset();
        await twoSaves();
        disk.endAfter(first);
        await save(3);
        disk.restart();
        // What a read after the first end would find. The save must not need that read.
        const kept = disk.files.get('library.json');
        const between =
          kept ?? disk.files.get('library.json.new') ?? disk.files.get('library.old.json');
        disk.endAfter(second);
        await save(4);

        const after = await found('library');

        expect(after?.from).toBe('newest');
        expect([between, json(library(4))]).toContain(json(after?.value));
      }
    }
  });

  test('the first save of all, cut short after any step, leaves nothing or the library', async () => {
    const nothing = async () => {};
    const steps = await stepsOf(nothing, () => save(1));

    for (let done = 0; done <= steps; done++) {
      disk.reset();
      disk.endAfter(done);
      await save(1);

      const after = await found('library');

      expect([undefined, library(1)]).toContainEqual(after?.value);
      // And the next save works.
      expect(await save(2)).toEqual({ ok: true });
      expect((await found('library'))?.value).toEqual(library(2));
    }
  });

  test.each([
    ['player', player('a'), player('b')],
    ['place', place(1), place(2)],
  ] as const)('%s.json is the old or the new one after any step', async (name, old, next) => {
    const first = () => createDocuments().save(name, old);
    const second = () => createDocuments().save(name, next);
    const steps = await stepsOf(first, second);

    for (let done = 0; done <= steps; done++) {
      disk.reset();
      await first();
      disk.endAfter(done);
      await second();

      expect([old, next]).toContainEqual((await found(name))?.value);
    }
  });
});

describe('a file that cannot be read', () => {
  const twoSaves = async () => {
    const documents = createDocuments();
    await documents.save('library', library(1));
    await documents.save('library', library(2));
  };

  test('is renamed to <file>.kept, and the one before is read', async () => {
    await twoSaves();
    disk.files.set('library.json', '{"version":1,');

    expect(await found('library')).toEqual({ value: library(1), from: 'old' });
    expect(disk.files.get('library.json.kept')).toBe('{"version":1,');
    expect(disk.files.has('library.json')).toBe(false);
    expect(reportProblem).toHaveBeenCalledWith({ code: 'read-failed', format: 'json' });
  });

  test('a file of a newer version is kept too', async () => {
    const newer = json({ ...player('a'), version: 2 });
    disk.files.set('player.json', newer);

    expect(await found('player')).toBeNull();
    expect([...disk.files]).toEqual([['player.json.kept', newer]]);
  });

  test('so is one that the system fails to read', async () => {
    await twoSaves();
    failOn('read', 'library.json');

    expect(await found('library')).toEqual({ value: library(1), from: 'old' });
    expect(disk.files.get('library.json.kept')).toBe(json(library(2)));
  });

  test('so is library.old.json, and then there is no library', async () => {
    await twoSaves();
    disk.files.set('library.json', 'one');
    disk.files.set('library.old.json', 'two');

    expect(await found('library')).toBeNull();
    expect([...disk.files].sort()).toEqual([
      ['library.json.kept', 'one'],
      ['library.old.json.kept', 'two'],
    ]);
  });

  test('a file kept before is not written over', async () => {
    for (const content of ['one', 'two', 'three']) {
      disk.files.set('player.json', content);
      await found('player');
    }

    expect([...disk.files].sort()).toEqual([
      ['player.json.kept', 'one'],
      ['player.json.kept-2', 'two'],
      ['player.json.kept-3', 'three'],
    ]);
  });

  test('a save keeps it, also when it was never read', async () => {
    disk.files.set('library.json', 'broken');
    disk.files.set('library.old.json', json(library(1)));

    expect(await createDocuments().save('library', library(2))).toEqual({ ok: true });

    expect(disk.files.get('library.json.kept')).toBe('broken');
    expect(disk.files.get('library.old.json')).toBe(json(library(1)));
    expect(disk.files.get('library.json')).toBe(json(library(2)));
  });

  test('is not written over when it cannot be renamed', async () => {
    disk.files.set('player.json', 'broken');
    failOn('rename', 'player.json');
    const documents = createDocuments();

    expect(await documents.read('player')).toBeNull();
    expect(await documents.save('player', player('b'))).toEqual({ ok: false });
    expect([...disk.files]).toEqual([['player.json', 'broken']]);
  });
});

describe('a <file>.new that cannot be read, with no <file> that can', () => {
  // A crash between the two steps of a move leaves it as the only copy of the newest document.
  test('is kept when the system fails to read it', async () => {
    disk.files.set('player.json.new', json(player('a')));
    failOn('read', 'player.json.new');
    const documents = createDocuments();

    expect(await documents.read('player')).toBeNull();
    expect(await documents.save('player', player('b'))).toEqual({ ok: true });

    expect(disk.files.get('player.json.new.kept')).toBe(json(player('a')));
    expect(disk.files.get('player.json')).toBe(json(player('b')));
    expect(reportProblem).toHaveBeenCalledWith({ code: 'read-failed', format: 'json' });
  });

  test('is kept by a save when it was never read', async () => {
    const newer = json({ ...player('a'), version: 2 });
    disk.files.set('player.json.new', newer);

    expect(await createDocuments().save('player', player('b'))).toEqual({ ok: true });

    expect(disk.files.get('player.json.new.kept')).toBe(newer);
    expect(disk.files.get('player.json')).toBe(json(player('b')));
  });

  test('is kept when the library before it is read', async () => {
    disk.files.set('library.old.json', json(library(1)));
    disk.files.set('library.json.new', json(library(2)));
    failOn('read', 'library.json.new');
    const documents = createDocuments();

    expect(await documents.read('library')).toEqual({ value: library(1), from: 'old' });
    expect(await documents.save('library', library(3))).toEqual({ ok: true });

    expect(disk.files.get('library.json.new.kept')).toBe(json(library(2)));
    expect(disk.files.get('library.json')).toBe(json(library(3)));
  });

  test('is kept when <file> is set aside as well', async () => {
    disk.files.set('player.json', 'one');
    disk.files.set('player.json.new', 'two');

    expect(await createDocuments().save('player', player('b'))).toEqual({ ok: true });

    expect(disk.files.get('player.json.kept')).toBe('one');
    expect(disk.files.get('player.json.new.kept')).toBe('two');
  });

  test('is not written over when it cannot be renamed', async () => {
    disk.files.set('player.json.new', json(player('a')));
    disk.before = (operation, name) => {
      if (name === 'player.json.new' && (operation === 'read' || operation === 'rename')) {
        throw new Error('Refused');
      }
    };

    expect(await createDocuments().save('player', player('b'))).toEqual({ ok: false });

    expect([...disk.files]).toEqual([['player.json.new', json(player('a'))]]);
  });
});

describe('a save that fails', () => {
  test('a full disk gives an error value and leaves the old file', async () => {
    const documents = createDocuments();
    await documents.save('library', library(1));
    await documents.save('library', library(2));
    const before = [...disk.files].sort();
    disk.room = json(library(1)).length + json(library(2)).length + 10;

    expect(await documents.save('library', library(3))).toEqual({ ok: false });
    // Nothing of what was begun is left to take up room.
    expect([...disk.files].sort()).toEqual(before);

    disk.room = Infinity;
    expect(await documents.save('library', library(3))).toEqual({ ok: true });
    expect((await found('library'))?.value).toEqual(library(3));
  });

  test('a move that fails leaves the new library for the next start', async () => {
    const documents = createDocuments();
    await documents.save('library', library(1));
    failOn('rename', 'library.json.new');

    expect(await documents.save('library', library(2))).toEqual({ ok: false });

    disk.before = () => {};
    // The only copy of the newest library is library.json.new, which the next save writes to.
    disk.room = 0;
    expect(await documents.save('library', library(3))).toEqual({ ok: false });
    expect(await found('library')).toEqual({ value: library(2), from: 'newest' });
  });

  /** A current library and the one before, then a save that only counts if it all works. */
  const allOrNothing = async () => {
    const documents = createDocuments();
    await documents.save('library', library(1));
    await documents.save('library', library(2));
    return {
      documents,
      save: () => documents.save('library', library(3), { orNothing: true }),
    };
  };

  test.each([
    ['empty', 'library.json.new'],
    ['write', 'library.json.new'],
    ['remove', 'library.old.json'],
    ['rename', 'library.json'],
    ['rename', 'library.json.new'],
  ] as const)('with orNothing, a failed %s of %s leaves the old one', async (operation, name) => {
    const { save } = await allOrNothing();
    failOn(operation, name);

    expect(await save()).toEqual({ ok: false });

    disk.before = () => {};
    expect(disk.files.has('library.json.new')).toBe(false);
    expect(await found('library')).toEqual({ value: library(2), from: 'newest' });
  });

  test('with orNothing, a new one that cannot be taken back counts as saved', async () => {
    const { documents, save } = await allOrNothing();
    disk.before = (operation, name) => {
      const moved = operation === 'rename' && name !== 'library.json';
      if (moved || (operation === 'remove' && name === 'library.json.new')) {
        throw new Error('Refused');
      }
    };

    expect(await save()).toEqual({ ok: true });
    // It is the only copy of the newest library, so nothing may be written over it.
    expect(await documents.save('library', library(4))).toEqual({ ok: false });

    disk.before = () => {};
    expect(await found('library')).toEqual({ value: library(3), from: 'newest' });
  });

  test('a newer save that takes the place of one with orNothing has it too', async () => {
    const { documents, save } = await allOrNothing();
    failOn('rename', 'library.json.new');

    const answers = await Promise.all([save(), documents.save('library', library(4))]);

    expect(answers).toEqual([{ ok: false }, { ok: false }]);
    disk.before = () => {};
    expect(await found('library')).toEqual({ value: library(2), from: 'newest' });
  });

  test('nothing is written while the new library cannot be moved into place', async () => {
    disk.files.set('library.json.new', json(library(2)));
    failOn('rename', 'library.json.new');
    const documents = createDocuments();

    expect(await documents.read('library')).toEqual({ value: library(2), from: 'newest' });
    expect(await documents.save('library', library(3))).toEqual({ ok: false });
    expect([...disk.files]).toEqual([['library.json.new', json(library(2))]]);
  });
});
