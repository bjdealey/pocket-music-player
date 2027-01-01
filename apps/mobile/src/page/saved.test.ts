// What the page saves is in player.json, and a start gives it back with the place: with the real
// documents on a file system in memory.
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { readPlayer, type SavedPlayer, type SongId } from '@pocket-music-player/shared';
import { createDocuments } from '../library/documents';
import { disk } from '../library/fakeFiles';
import { reportProblem } from '../report';
import { createSaved } from './saved';

jest.mock('expo-file-system', () => jest.requireActual('../library/fakeFiles'));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));

beforeEach(() => {
  disk.reset();
  jest.mocked(reportProblem).mockClear();
});

const ids = [0, 1, 2].map((n) => `demo:${n}` as SongId);

/** The site's own settings, with spacing and signs that must stay as they are. */
const SITE = '{ "model" : "nano4", "colornano4": "Purple", "size": "large", "extra": "$& </p>" }';

const player = (more: Partial<SavedPlayer> = {}): SavedPlayer => ({
  volume: 40,
  volumeLimit: 80,
  brightness: 60,
  model: 'nano4',
  version: '1.0',
  settings: { shuffle: 'Songs', repeat: 'All' },
  onTheGo: [ids[1] as SongId],
  savedLists: [{ name: 'New Playlist 1', songs: [ids[0] as SongId] }],
  ratings: [[ids[2] as SongId, 4]],
  clocks: [{ city: 'Oslo', hours: 1 }],
  main: ['music', 'extras'],
  music: null,
  queue: { source: ids, list: ids, index: 1 },
  ...more,
});

/** As the app has it from its start: each call reads what the one before has left on the phone. */
function start() {
  const store = createDocuments();
  return { store, saved: createSaved(store) };
}

/** For every save to reach the disk. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

const onDisk = (name = 'player.json') => {
  const text = disk.files.get(name);
  return text === undefined ? undefined : (JSON.parse(text) as unknown);
};

const place = (index: number, id: SongId, seconds: number) =>
  JSON.stringify({ version: 1, index, id, seconds });

const NOTHING = { saved: null, place: null };

describe('what the page saves', () => {
  test('is written to player.json, with what is felt on and the buttons off', async () => {
    const { saved } = start();
    await saved.read();
    saved.keep(SITE, player());
    await settle();
    expect(onDisk()).toEqual({
      version: 1,
      site: SITE,
      player: player(),
      feel: true,
      buttons: false,
    });
    expect(readPlayer(disk.files.get('player.json') as string).ok).toBe(true);
  });

  test('tells whether the buttons show, as the file has it', async () => {
    const before = start();
    await before.saved.read();
    expect(before.saved.showsButtons()).toBe(false);
    disk.files.set(
      'player.json',
      JSON.stringify({ version: 1, site: null, player: null, feel: true, buttons: true }),
    );
    const { saved } = start();
    await saved.read();
    expect(saved.showsButtons()).toBe(true);
  });

  test('leaves the two switches as the file has them', async () => {
    disk.files.set(
      'player.json',
      JSON.stringify({ version: 1, site: null, player: null, feel: false, buttons: true }),
    );
    const { saved } = start();
    await saved.read();
    saved.keep(SITE, player());
    await settle();
    expect(onDisk()).toMatchObject({ site: SITE, feel: false, buttons: true });
  });

  test('is given back at the next start', async () => {
    const first = start();
    await first.saved.read();
    first.saved.keep(SITE, player());
    await settle();

    expect(await start().saved.read()).toEqual({ site: SITE, saved: player(), place: null });
  });

  test('is what the newest save has', async () => {
    const { saved } = start();
    await saved.read();
    saved.keep(SITE, player());
    saved.keep(SITE, player({ volume: 1 }));
    saved.keep(SITE, player({ volume: 2 }));
    await settle();
    expect((await start().saved.read()).saved).toMatchObject({ volume: 2 });
  });

  test('that can’t be written is reported once, by a code', async () => {
    const { saved } = start();
    await saved.read();
    disk.room = 0;
    saved.keep(SITE, player());
    await settle();
    saved.keep(SITE, player({ volume: 1 }));
    await settle();
    expect(jest.mocked(reportProblem).mock.calls).toEqual([
      [{ code: 'write-failed', format: 'json' }],
    ]);
  });
});

describe('the place', () => {
  async function startWith(queue: SavedPlayer['queue'], kept: string) {
    disk.files.set(
      'player.json',
      JSON.stringify({
        version: 1,
        site: SITE,
        player: player({ queue }),
        feel: true,
        buttons: false,
      }),
    );
    disk.files.set('place.json', kept);
    return (await start().saved.read()).place;
  }

  test('is the app’s own, which may be further on than the save', async () => {
    const queue = { source: ids, list: ids, index: 0 };
    expect(await startWith(queue, place(2, ids[2] as SongId, 83.25))).toEqual({
      index: 2,
      id: ids[2],
      seconds: 83.25,
    });
  });

  test('is left out when the saved queue has another song there', async () => {
    const queue = { source: ids, list: ids, index: 0 };
    expect(await startWith(queue, place(2, ids[0] as SongId, 10))).toBeNull();
  });

  test('is left out without a queue', async () => {
    expect(await startWith(null, place(0, ids[0] as SongId, 10))).toBeNull();
  });
});

describe('a first start', () => {
  test('has nothing to give, and leaves the web view’s own settings', async () => {
    expect(await start().saved.read()).toEqual({ site: null, ...NOTHING });
    expect(reportProblem).not.toHaveBeenCalled();
  });

  test('after a first save that was cut short leaves them too', async () => {
    disk.files.set('player.json.new', '{"version":1,"si');
    expect(await start().saved.read()).toEqual({ site: null, ...NOTHING });
    expect(disk.files.get('player.json.new.kept')).toBe('{"version":1,"si');
  });
});

describe('a player.json that can’t be read', () => {
  const newer = JSON.stringify({
    version: 2,
    site: SITE,
    player: null,
    feel: true,
    buttons: false,
  });

  test.each([
    ['is cut off', '{"version":1,"site":"{'],
    ['is empty', ''],
    ['is of a newer version', newer],
  ])('and %s is kept as player.json.kept, and the player starts as new', async (_, text) => {
    disk.files.set('player.json', text);
    disk.files.set('place.json', place(1, ids[1] as SongId, 30));

    // Not null: the page puts this over what its web view kept.
    expect(await start().saved.read()).toEqual({ site: '{}', ...NOTHING });
    expect(disk.files.get('player.json.kept')).toBe(text);
    expect(disk.files.has('player.json')).toBe(false);
  });

  test('leaves the player new until something is saved', async () => {
    disk.files.set('player.json', 'broken');
    await start().saved.read();

    const next = start();
    expect(await next.saved.read()).toEqual({ site: '{}', ...NOTHING });
    next.saved.keep(SITE, player());
    await settle();
    expect(await start().saved.read()).toEqual({ site: SITE, saved: player(), place: null });
    expect(disk.files.get('player.json.kept')).toBe('broken');
  });

  test('and can’t be set aside is left as it is, and not written over', async () => {
    disk.files.set('player.json', 'broken');
    disk.before = (operation, name) => {
      if (operation === 'rename' && name === 'player.json') throw new Error('no');
    };
    const { saved } = start();
    expect(await saved.read()).toEqual({ site: '{}', ...NOTHING });
    saved.keep(SITE, player());
    await settle();
    expect(disk.files.get('player.json')).toBe('broken');
  });
});

describe('the switches of "Your music"', () => {
  const file = (more: object = {}) =>
    JSON.stringify({
      version: 1,
      site: SITE,
      player: player(),
      feel: true,
      buttons: false,
      ...more,
    });

  const switches = (at: ReturnType<typeof start>) => at.saved.switches.get();

  test('start with the buttons off and what is felt on', () => {
    expect(switches(start())).toEqual({ feel: true, buttons: false });
  });

  test('are written to player.json when set, with what the page saved', async () => {
    const at = start();
    await at.saved.read();
    at.saved.keep(SITE, player());
    at.saved.switches.set({ buttons: true });
    // At once, before anything is written.
    expect(switches(at)).toEqual({ feel: true, buttons: true });
    expect(at.saved.showsButtons()).toBe(true);
    await settle();
    expect(onDisk()).toEqual({
      version: 1,
      site: SITE,
      player: player(),
      feel: true,
      buttons: true,
    });
  });

  test('are the same after a restart', async () => {
    const first = start();
    await first.saved.read();
    first.saved.switches.set({ buttons: true });
    first.saved.switches.set({ feel: false });
    await settle();

    const next = start();
    next.saved.switches.load();
    await settle();
    expect(switches(next)).toEqual({ feel: false, buttons: true });
  });

  test('are kept when the page saves after one was set', async () => {
    const at = start();
    await at.saved.read();
    at.saved.switches.set({ feel: false });
    at.saved.keep(SITE, player({ volume: 3 }));
    await settle();
    expect(onDisk()).toMatchObject({ player: { volume: 3 }, feel: false, buttons: false });
  });

  test('set before the file was read write over nothing that it holds', async () => {
    disk.files.set('player.json', file({ buttons: true }));
    const at = start();
    at.saved.switches.set({ feel: false });
    await settle();
    expect(onDisk()).toEqual({
      version: 1,
      site: SITE,
      player: player(),
      feel: false,
      buttons: true,
    });
    expect(switches(at)).toEqual({ feel: false, buttons: true });
  });

  test('tell those who listen when read and when set, until they stop', async () => {
    disk.files.set('player.json', file({ feel: false }));
    const at = start();
    const heard: object[] = [];
    const stop = at.saved.switches.subscribe(() => heard.push(switches(at)));
    at.saved.switches.load();
    await settle();
    at.saved.switches.set({ buttons: true });
    stop();
    at.saved.switches.set({ buttons: false });
    expect(heard).toEqual([
      { feel: false, buttons: false },
      { feel: false, buttons: true },
    ]);
  });

  test('are the same object until one changes', async () => {
    const at = start();
    await at.saved.read();
    const before = switches(at);
    await at.saved.read();
    at.saved.switches.load();
    await settle();
    expect(switches(at)).toBe(before);
  });

  test('are not put back by a later read when they could not be written', async () => {
    disk.files.set('player.json', file());
    const at = start();
    await at.saved.read();
    disk.room = 0;
    at.saved.switches.set({ buttons: true });
    await settle();
    await at.saved.read();
    expect(switches(at)).toEqual({ feel: true, buttons: true });
    expect(jest.mocked(reportProblem).mock.calls).toEqual([
      [{ code: 'write-failed', format: 'json' }],
    ]);
  });

  test('set after a player.json that can’t be read leave the player new', async () => {
    disk.files.set('player.json', 'broken');
    const first = start();
    await first.saved.read();
    first.saved.switches.set({ buttons: true });
    await settle();
    // Not null: the page would keep what its web view has.
    expect(await start().saved.read()).toEqual({ site: '{}', ...NOTHING });
  });
});

describe('a read that fails outright', () => {
  const store = () => ({
    read: () => Promise.reject(new Error('the text of /private/var/error')),
    save: jest.fn<() => Promise<{ ok: true }>>(),
    unreadable: () => false,
  });

  test('for the switches of a screen is reported, without its text', async () => {
    createSaved(store()).switches.load();
    await settle();
    expect(jest.mocked(reportProblem).mock.calls).toEqual([
      [{ code: 'read-failed', format: 'other' }],
    ]);
  });

  test('before a switch is turned is reported, and nothing is written over the file', async () => {
    const failing = store();
    const { switches } = createSaved(failing);
    switches.set({ buttons: true });
    await settle();
    expect(jest.mocked(reportProblem).mock.calls).toEqual([
      [{ code: 'read-failed', format: 'other' }],
    ]);
    expect(failing.save).not.toHaveBeenCalled();
    expect(switches.get().buttons).toBe(false);
  });
});
