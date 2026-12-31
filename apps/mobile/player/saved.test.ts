// What is kept when the app closes or the page loads again, with the site's real modules as the built
// page has them: what `save` tells the app, and what a start puts back of what the app gives. See
// spec/SPEC.md, R5.
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type FromApp, readFromPage } from '../../../packages/shared/src/bridge';
import type { PageLibrary, SongId } from '../../../packages/shared/src/songs';
import type { SavedPlayer } from '../../../packages/shared/src/stored';
import { runNode } from './testing/run-node';

jest.setTimeout(60_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;
const out = join(mkdtempSync(join(tmpdir(), 'player-saved-')), 'player.html');

beforeAll(() => {
  const built = runNode(
    `
      const { script, root, out } = JSON.parse(process.argv[1]);
      const { default: build } = await import(script);
      build({ root, out });
    `,
    { script, root, out },
  );
  expect(built.stderr).toBe('');
});

/** What a run has to hand: the player, what it has told the app and a clock. */
const PLAYER = `
  let { host } = globalThis;
  let { ipod } = host;
  let ip = await page.module('ipod.js');
  let { library } = await page.module('library.js');

  const sent = (...types) => (globalThis.posted ?? []).filter(({ type }) => types.includes(type));
  const saves = () => sent('save');
  /** A copy of the last one: the page goes on changing what it has. */
  const lastSave = () => JSON.parse(JSON.stringify(saves().at(-1) ?? null));

  /** Waits this long in real time, while the page's timers run. */
  const sleep = (ms) => {
    const end = performance.now() + ms;
    return page.until(() => performance.now() >= end, ms + 5000);
  };
  /** Lets this much of the player's time go by, without waiting for it. */
  const realNow = performance.now.bind(performance);
  let stopped = 0;
  const wait = (seconds) => {
    performance.now = () => realNow() + stopped;
    for (let step = 0; step < seconds * 4; step += 1) {
      stopped += 250;
      host.act();
    }
  };

  const hidden = () => {
    document.visibilityState = 'hidden';
    dispatchEvent({ type: 'visibilitychange' });
  };
  const hear = (message) => globalThis.hear({ v: 1, ...message });

  const idOf = (song) => song.id ?? 'demo:' + library.albumOrder.indexOf(song);
  const idsIn = (songs) => songs.map(idOf);
  const press = (button) => {
    host.down(button);
    host.up(button);
  };
  /** Chooses a song in the list of all of them, as Select does. */
  const choose = (index) => {
    host.act(() => {
      ipod.stack.push({ id: 'list', title: 'Songs', songs: library.albumOrder, selected: 0, top: 0 });
      ip.current(ipod).selected = index;
    });
    press('select');
  };

  /** What of the player is kept, with the songs by their IDs. */
  const kept = () => ({
    volume: ipod.volume,
    volumeLimit: ipod.volumeLimit,
    brightness: ipod.brightness,
    settings: ipod.settings,
    onTheGo: idsIn(ipod.onTheGo),
    savedLists: ipod.savedLists.map(([name, songs, seed]) => [name, idsIn(songs), seed ? idOf(seed) : null]),
    ratings: [...ipod.ratings].map(([song, stars]) => [idOf(song), stars]),
    clocks: ipod.clocks,
    main: ipod.main,
    music: ipod.music ?? null,
    queue: ipod.queue && {
      source: idsIn(ipod.queue.source),
      list: idsIn(ipod.queue.list),
      index: ipod.queue.index,
      seconds: ipod.queue.seconds,
      playing: ipod.queue.playing,
    },
    pages: ipod.stack.map(({ id }) => id),
  });
`;

type Message = { type: string; [key: string]: unknown };
type Save = { type: 'save'; site: string; state: SavedPlayer };
type Kept = Omit<SavedPlayer, 'model' | 'version' | 'savedLists' | 'queue'> & {
  savedLists: [string, SongId[], SongId | null][];
  queue: {
    source: SongId[];
    list: SongId[];
    index: number;
    seconds: number;
    playing: boolean;
  } | null;
  pages: string[];
};

/** The phone's time zone, and the date and time at which its page starts. */
type Phone = { zone: string; date: string };

type Start = { fromApp?: FromApp; model?: number | string; at?: Phone };

/** Starts the built page, runs `body` with the player to hand, and returns what that returns. */
function run<T>(body: string, { fromApp, model = 5, at }: Start = {}): T {
  const options = fromApp ? { out, fromApp } : { out, stored: JSON.stringify({ model }) };
  const ran = runNode(
    `
      const { harness, options, date } = JSON.parse(process.argv[1]);
      if (date) {
        const Real = Date;
        const shift = Real.parse(date) - Real.now();
        globalThis.Date = class extends Real {
          constructor(...parts) {
            super(...(parts.length ? parts : [Real.now() + shift]));
          }
          static now() {
            return Real.now() + shift;
          }
        };
      }
      const { openPage } = await import(harness);
      const page = await openPage(options);
      ${PLAYER}
      const result = await (async () => { ${body} })();
      process.stdout.write(JSON.stringify({ result, posted: globalThis.posted ?? [] }));
    `,
    { harness, options, date: at?.date },
    at && { TZ: at.zone },
  );
  expect(ran.stderr).toBe('');
  const { result, posted } = JSON.parse(ran.stdout) as { result: T; posted: unknown[] };
  // The app drops what its check refuses.
  for (const message of posted) expect(readFromPage(JSON.stringify(message))).not.toBeNull();
  return result;
}

const INVENTED: PageLibrary = { own: false, songs: [], recent: [], available: '' };
const demo = (n: number) => `demo:${n}` as SongId;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;

/** A library of one's own, of this many songs. */
const own = (count: number): PageLibrary => ({
  own: true,
  songs: Array.from({ length: count }, (_, n) => ({
    id: uuid(n),
    title: `Song ${n}`,
    artist: 'Artist',
    mainArtist: 'Artist',
    album: 'Album',
    seconds: 100,
    hasCover: false,
  })),
  recent: [],
  available: '1.0 GB',
});

const savedPlayer = (more: Partial<SavedPlayer> = {}): SavedPlayer => ({
  volume: 50,
  volumeLimit: 100,
  brightness: 100,
  model: '5',
  version: '1.0',
  settings: {},
  onTheGo: [],
  savedLists: [],
  ratings: [],
  clocks: [],
  main: ['music', 'settings'],
  music: null,
  queue: null,
  ...more,
});

const given = (more: Partial<FromApp> = {}, model: number | string = 5): FromApp => ({
  library: INVENTED,
  site: JSON.stringify({ model }),
  saved: savedPlayer(),
  place: null,
  now: null,
  ...more,
});

const clock = (city: string, hours: number, alarm: Record<string, unknown> = {}) => ({
  city,
  hours,
  isSummer: false,
  alarm: { on: false, minutes: 480, sound: 'Beep', ...alarm },
});

describe('save', () => {
  test("has the site's own entry word for word, and what was made on the player", () => {
    const got = run<{ start: number; save: Save; entry: string }>(`
      await sleep(1500);
      const start = saves().length;
      const [a, b] = library.albumOrder;
      host.act(() => {
        ipod.volume = 60;
        ipod.onTheGo = [b];
        ipod.savedLists = [['New Playlist 1', [a, b]], ['Like it', [b], a]];
        ipod.ratings.set(a, 3);
      });
      await page.until(() => saves().length > start);
      return { start, save: lastSave(), entry: localStorage.getItem('ipod-1g') };
    `);
    // Nothing has changed at the start, so nothing is said.
    expect(got.start).toBe(0);
    expect(got.save.site).toBe(got.entry);
    expect(JSON.parse(got.save.site)).toMatchObject({ model: 5, version5: '1.0' });
    expect(got.save.state).toEqual({
      volume: 60,
      volumeLimit: 100,
      brightness: 100,
      model: '5',
      version: '1.0',
      settings: expect.objectContaining({
        repeat: 'Off',
        clicker: 'Speaker',
        backlight: '10 Seconds',
      }),
      onTheGo: [demo(1)],
      savedLists: [
        { name: 'New Playlist 1', songs: [demo(0), demo(1)] },
        { name: 'Like it', songs: [demo(1)], seed: demo(0) },
      ],
      ratings: [[demo(0), 3]],
      // The first clock keeps the phone's time, and is marked so.
      clocks: [expect.objectContaining({ city: expect.any(String), isHome: true })],
      main: ['music', 'photos', 'videos', 'extras', 'settings', 'shuffleSongs'],
      music: null,
      queue: null,
    });
    // The Sleep Timer is a countdown: the app holds it.
    expect(got.save.state.settings).not.toHaveProperty('sleep');
  });

  test('is sent at most once a second, however often something changes', () => {
    const got = run<{ times: number[]; last: number }>(`
      const times = [];
      const post = globalThis.page.post;
      globalThis.page.post = (message) => {
        if (message.type === 'save') times.push(performance.now());
        post(message);
      };
      for (let step = 1; step <= 25; step += 1) {
        host.act(() => { ipod.brightness = step; });
        await sleep(100);
      }
      await sleep(1500);
      return { times, last: lastSave().state.brightness };
    `);
    expect(got.times.length).toBeGreaterThanOrEqual(2);
    expect(got.times.length).toBeLessThanOrEqual(5);
    got.times.slice(1).forEach((time, n) => {
      expect(time - (got.times[n] as number)).toBeGreaterThan(950);
    });
    expect(got.last).toBe(25);
  });

  test('is sent at once when the page is hidden, and when the app goes to the background', () => {
    const got = run<number[]>(`
      const counts = [];
      document.visibilityState = 'visible';
      dispatchEvent({ type: 'visibilitychange' });
      counts.push(saves().length);
      hidden();
      counts.push(saves().length);
      dispatchEvent({ type: 'pagehide' });
      counts.push(saves().length);
      hear({ type: 'active', active: false });
      counts.push(saves().length);
      return counts;
    `);
    expect(got).toEqual([0, 1, 2, 3]);
  });

  test('is not sent for the time that passes in a song', () => {
    const got = run<{ after: number; later: number; seconds: number }>(`
      choose(0);
      await page.until(() => saves().length === 1);
      const after = saves().length;
      wait(20);
      await sleep(2500);
      return { after, later: saves().length, seconds: ipod.queue.seconds };
    `);
    expect(got.seconds).toBeGreaterThan(15);
    expect(got.later).toBe(got.after);
  });

  test('goes on with the player of the next model, and only with it', () => {
    const got = run<{ times: number[]; save: Save }>(`
      const before = globalThis.host;
      before.act(() => { before.ipod.simulator.request = { model: 'Nano 2' }; });
      await page.until(() => globalThis.host !== before);
      host = globalThis.host;
      ipod = host.ipod;
      const times = [];
      const post = globalThis.page.post;
      globalThis.page.post = (message) => {
        if (message.type === 'save') times.push(performance.now());
        post(message);
      };
      await page.until(() => times.length === 1);
      host.act(() => { ipod.volume = 33; });
      await page.until(() => times.length === 2);
      await sleep(1500);
      return { times, save: lastSave() };
    `);
    expect(got.save.state.clocks).toEqual([expect.objectContaining({ isHome: true })]);
    expect(got.times).toHaveLength(2);
    expect((got.times[1] as number) - (got.times[0] as number)).toBeGreaterThan(950);
    expect(got.save.state).toMatchObject({ model: 'nano2', volume: 33 });
    expect(JSON.parse(got.save.site)).toMatchObject({ model: 'nano2' });
  });
});

describe('a start', () => {
  test('puts back the volume, its limit, the brightness, the playlists and the ratings', () => {
    const got = run<Kept>('return kept();', {
      fromApp: given({
        saved: savedPlayer({
          volume: 61.5,
          volumeLimit: 70,
          brightness: 32,
          onTheGo: [demo(3), demo(1), demo(3)],
          savedLists: [
            { name: 'New Playlist 1', songs: [demo(2), demo(0)] },
            { name: 'Song - Artist', songs: [demo(4), demo(5)], seed: demo(4) },
          ],
          ratings: [
            [demo(2), 5],
            [demo(0), 1],
          ],
        }),
      }),
    });
    expect(got).toMatchObject({
      volume: 61.5,
      volumeLimit: 70,
      brightness: 32,
      onTheGo: [demo(3), demo(1), demo(3)],
      savedLists: [
        ['New Playlist 1', [demo(2), demo(0)], null],
        ['Song - Artist', [demo(4), demo(5)], demo(4)],
      ],
      ratings: [
        [demo(2), 5],
        [demo(0), 1],
      ],
      queue: null,
      pages: ['main'],
    });
  });

  test('puts back the clocks and the chosen rows of the main and Music menus', () => {
    const clocks = [
      clock('Tokyo', 9, { sound: 'Late Drive', rangAt: 12 }),
      clock('Lima', -5, { minutes: 61 }),
    ];
    const got = run<Kept>('return kept();', {
      model: 6,
      fromApp: given(
        {
          saved: savedPlayer({
            model: '6',
            clocks,
            main: ['songs', 'coverFlow', 'settings'],
            music: ['albums', 'compilations'],
          }),
        },
        6,
      ),
    });
    expect(got.clocks).toEqual(clocks);
    expect(got.main).toEqual(['songs', 'coverFlow', 'settings']);
    expect(got.music).toEqual(['albums', 'compilations']);
  });

  test('keeps a clock list that was emptied', () => {
    const got = run<Kept>('return kept();', { fromApp: given() });
    expect(got.clocks).toEqual([]);
  });

  test('puts the settings back for the same model and version, compared as text', () => {
    const settings = { repeat: 'All', clicker: 'Off', shuffle: 'Songs', backlight: 'Always On' };
    const got = run<Kept & { lit: boolean }>('return { ...kept(), lit: ipod.lit };', {
      fromApp: given({ saved: savedPlayer({ settings }) }),
    });
    expect(got.settings).toMatchObject(settings);
    expect(got.lit).toBe(true);
  });

  test.each([
    ['model', { model: 'nano' }],
    ['version', { version: '1.3' }],
  ])('leaves the settings of another %s out, and puts the rest back', (_, other) => {
    const got = run<Kept>('return kept();', {
      fromApp: given({
        saved: savedPlayer({
          ...other,
          volume: 20,
          settings: { repeat: 'All', clicker: 'Off' },
          onTheGo: [demo(1)],
        }),
      }),
    });
    expect(got.settings).toMatchObject({ repeat: 'Off', clicker: 'Speaker' });
    expect(got).toMatchObject({ volume: 20, onTheGo: [demo(1)] });
  });

  test('leaves out unknown values, rows and cities, and songs that are gone', () => {
    const got = run<Kept>('return kept();', {
      fromApp: given({
        saved: savedPlayer({
          volumeLimit: 3,
          settings: { repeat: 'Twice', shuffle: 'Songs', nothing: 'x', sleep: '15 Minutes' },
          onTheGo: [demo(999), demo(1), uuid(1)],
          savedLists: [
            { name: 'Some left', songs: [demo(999), demo(2)], seed: demo(999) },
            { name: 'Empty', songs: [] },
          ],
          ratings: [
            [demo(999), 4],
            [demo(2), 2],
          ],
          clocks: [
            clock('Atlantis', 1),
            clock('Tokyo', 9, { sound: 'Gone' }),
            clock('Lima', 90),
            clock('Lima', -5, { minutes: 1440 }),
            null,
            'Lima',
            { city: 'Lima', hours: -5 },
          ],
          main: ['bogus', 'songs', 'settings'],
          music: ['albums'],
        }),
      }),
    });
    expect(got).toMatchObject({
      volumeLimit: 100,
      settings: { repeat: 'Off', shuffle: 'Songs', sleep: 'Off' },
      onTheGo: [demo(1)],
      savedLists: [
        ['Some left', [demo(2)], null],
        ['Empty', [], null],
      ],
      ratings: [[demo(2), 2]],
      clocks: [clock('Tokyo', 9)],
      main: ['songs', 'settings'],
      // This model's software has no Music menu to choose the rows of.
      music: null,
    });
    expect(got.settings).not.toHaveProperty('nothing');
  });

  test("keeps the site's own menu and clock where nothing that was saved is known", () => {
    const got = run<Kept>('return kept();', {
      fromApp: given({ saved: savedPlayer({ main: ['bogus'], clocks: [clock('Atlantis', 1)] }) }),
    });
    expect(got.main).toEqual(['music', 'photos', 'videos', 'extras', 'settings', 'shuffleSongs']);
    expect(got.clocks).toHaveLength(1);
    expect(got.clocks).not.toEqual([clock('Atlantis', 1)]);
  });

  test('leaves the rows alone on software that has none to choose', () => {
    const got = run<Kept>('return kept();', {
      model: 1,
      fromApp: given({ saved: savedPlayer({ main: ['music', 'settings'] }) }, 1),
    });
    expect(got.main).toEqual(['playlists', 'artists', 'songs', 'settings', 'about']);
  });

  test('drops the playlists of the invented songs when the songs are own ones', () => {
    const got = run<Kept>('return kept();', {
      fromApp: given({
        library: own(3),
        saved: savedPlayer({
          onTheGo: [demo(0), uuid(2)],
          savedLists: [
            { name: 'Invented', songs: [demo(0), demo(1)] },
            { name: 'Own, gone', songs: [uuid(7)] },
          ],
          ratings: [
            [demo(0), 1],
            [uuid(0), 2],
          ],
        }),
      }),
    });
    expect(got).toMatchObject({
      onTheGo: [uuid(2)],
      savedLists: [['Own, gone', [], null]],
      ratings: [[uuid(0), 2]],
    });
  });

  test('drops the playlists of own songs when the songs are invented again', () => {
    const got = run<Kept>('return kept();', {
      fromApp: given({
        saved: savedPlayer({
          savedLists: [{ name: 'Own', songs: [uuid(1)] }],
          queue: { source: [uuid(1)], list: [uuid(1)], index: 0 },
        }),
      }),
    });
    expect(got).toMatchObject({ savedLists: [], queue: null });
  });

  test('says nothing of what it put back until something changes', () => {
    const got = run<number>('await sleep(1500); return saves().length;', {
      fromApp: given({ saved: savedPlayer({ volume: 12, onTheGo: [demo(999)] }) }),
    });
    expect(got).toBe(0);
  });

  test('starts as new where nothing was saved', () => {
    const got = run<Kept>('return kept();', { fromApp: given({ saved: null }) });
    expect(got).toMatchObject({ volume: 50, onTheGo: [], queue: null, pages: ['main'] });
  });
});

describe('the queue at a start without `now`', () => {
  const ids = [0, 1, 2, 3, 4].map(demo);
  const queue = { source: ids, list: [...ids].reverse(), index: 1 };
  const [last, , , second] = [...ids].reverse() as [SongId, SongId, SongId, SongId];

  const start = (more: Partial<FromApp>, library?: PageLibrary) =>
    run<{ kept: Kept; told: Message[] }>(
      `
        await sleep(300);
        wait(3);
        return { kept: kept(), told: sent('play', 'move', 'stop', 'loudness', 'sleep') };
      `,
      { fromApp: given({ saved: savedPlayer({ queue }), ...(library && { library }), ...more }) },
    );

  test('comes back paused at the place the app has, with one play', () => {
    const got = start({
      saved: savedPlayer({ volume: 40, settings: { repeat: 'All' }, queue }),
      place: { index: 3, id: second, seconds: 77.5 },
    });
    expect(got.kept.queue).toEqual({ ...queue, index: 3, seconds: 77.5, playing: false });
    expect(got.kept.pages).toEqual(['main', 'nowPlaying']);
    expect(got.told).toEqual([
      { v: 1, type: 'loudness', value: expect.closeTo(0.16) },
      {
        v: 1,
        type: 'play',
        seq: 1,
        source: queue.source,
        list: queue.list,
        index: 3,
        seconds: 77.5,
        playing: false,
        repeat: 'all',
      },
    ]);
  });

  test.each([
    ['is at the start of its song without a place from the app', null, 1, 0],
    ['finds the place of the app by its song', { index: 0, id: second, seconds: 9 }, 3, 9],
    ['passes over a place of a song it does not have', { index: 3, id: demo(9), seconds: 9 }, 1, 0],
    ['stops a place at the end of its song', { index: 0, id: last, seconds: 9999 }, 0, -1],
  ])('%s', (_, place, index, seconds) => {
    const got = start({ place });
    expect(got.kept.queue).toMatchObject({ index, playing: false });
    // -1 stands for the length of the song, which the site's library has.
    if (seconds >= 0) expect(got.kept.queue?.seconds).toBe(seconds);
    else expect(got.kept.queue?.seconds).toBeLessThan(600);
    expect(got.told.filter(({ type }) => type === 'play')).toHaveLength(1);
  });

  test.each([
    ['the next one that is left', 1, [uuid(0), uuid(2)], 1],
    ['the first where none is left after it', 2, [uuid(0), uuid(1)], 0],
  ])('goes on at %s when the song of its place is gone', (_, at, songs, index) => {
    const all = [uuid(0), uuid(1), uuid(2)];
    const library = own(3);
    library.songs = library.songs.filter(({ id }) => songs.includes(id));
    const got = start(
      {
        saved: savedPlayer({ queue: { source: all, list: all, index: at } }),
        place: { index: at, id: all[at] as SongId, seconds: 30 },
      },
      library,
    );
    expect(got.kept.queue).toEqual({
      source: songs,
      list: songs,
      index,
      seconds: 0,
      playing: false,
    });
  });

  test('is not there when all of its songs are gone', () => {
    const got = start({}, own(2));
    expect(got.kept.queue).toBeNull();
    expect(got.kept.pages).toEqual(['main']);
    expect(got.told).toEqual([]);
  });

  test('is left to `now` when the app has a queue, and the rest comes back', () => {
    const now: FromApp['now'] = {
      status: { seq: 4, index: 2, id: demo(2), seconds: 5, duration: 600, playing: true },
      list: ids,
      source: ids,
      sleepAt: null,
    };
    const got = start({
      saved: savedPlayer({ volume: 40, settings: { repeat: 'All' }, queue }),
      place: { index: 3, id: second, seconds: 77.5 },
      now,
    });
    expect(got.kept).toMatchObject({ volume: 40, settings: { repeat: 'All' } });
    expect(got.kept.queue).toMatchObject({ list: ids, index: 2, playing: true });
    expect(got.told).toEqual([]);
  });
});

describe('the clocks, at another time or in another zone', () => {
  const summer: Phone = { zone: 'Europe/Berlin', date: '2026-07-10T10:00:00Z' };
  const winter: Phone = { zone: 'Europe/Berlin', date: '2026-12-10T10:00:00Z' };
  const away: Phone = { zone: 'America/New_York', date: '2026-12-10T10:00:00Z' };
  // No city of the site's list is 4.5 hours ahead of London.
  const unlisted: Phone = { zone: 'Asia/Kabul', date: '2026-07-10T10:00:00Z' };

  const ALARM = { on: true, minutes: 420, sound: 'Late Drive' };
  const SET_ALARM = `Object.assign(ipod.clocks[0].alarm, ${JSON.stringify(ALARM)});`;

  /** Changes something on the player at this time and place, and returns what it saves. */
  const saveAt = (at: Phone, change: string) =>
    run<Save>(`host.act(() => { ${change} }); hidden(); return lastSave();`, { model: 'nano', at });

  type Shown = { clocks: Save['state']['clocks']; shown: string[]; phone: string; save: Save };

  /** Puts a save into a new page: its clocks, the times they show and the phone's own time. */
  const restoreAt = (at: Phone, { site, state }: Save) =>
    run<Shown>(
      `
        const { timeOn } = await page.module('cities.js');
        const time = (date) => date.getHours() + ':' + date.getMinutes();
        const clocks = JSON.parse(JSON.stringify(ipod.clocks));
        const shown = ipod.clocks.map((clock) => time(timeOn(clock, ipod.now())));
        hidden();
        return { clocks, shown, phone: time(new Date()), save: lastSave() };
      `,
      { at, fromApp: given({ site, saved: state }, 'nano') },
    );

  test.each([
    ['in winter, saved in summer', summer, winter, 'Berlin', 1],
    ['in another zone', summer, away, 'New York', -5],
    ["from a city that the site's list does not have", unlisted, winter, 'Berlin', 1],
  ])('the first clock keeps the phone’s time %s', (_, then, now, city, hours) => {
    const got = restoreAt(now, saveAt(then, SET_ALARM));
    expect(got.clocks).toEqual([{ city, hours, isSummer: false, alarm: ALARM }]);
    expect(got.shown).toEqual([got.phone]);
    expect(got.save.state.clocks).toEqual([
      { city, hours, isSummer: false, alarm: ALARM, isHome: true },
    ]);
  });

  test('a chosen city and a hand-set Daylight Saving Time stay as saved', () => {
    const save = saveAt(
      summer,
      `
        ipod.clocks[0].isSummer = false;
        // The phone's own city, added by hand, is a chosen one too.
        ipod.clocks = [...ipod.clocks, { ...ipod.clocks[0], isSummer: true, alarm: { ...ipod.clocks[0].alarm } }];
      `,
    );
    const chosen = [
      expect.objectContaining({ city: 'Berlin', hours: 1, isSummer: false }),
      expect.objectContaining({ city: 'Berlin', hours: 1, isSummer: true }),
    ];
    for (const clock of save.state.clocks) expect(clock).not.toHaveProperty('isHome');
    expect(restoreAt(away, save).clocks).toEqual(chosen);
  });

  test("a first clock given another city is the listener's", () => {
    const save = saveAt(summer, "Object.assign(ipod.clocks[0], { city: 'Tokyo', hours: 9 });");
    expect(restoreAt(away, save).clocks).toEqual([
      expect.objectContaining({ city: 'Tokyo', hours: 9, isSummer: true }),
    ]);
  });

  test("a hand-set clock of the phone's own city stays, though the site's list lacks it", () => {
    const save = saveAt(unlisted, `${SET_ALARM} ipod.clocks[0].isSummer = true;`);
    const got = restoreAt(winter, save);
    expect(got.clocks).toEqual([{ city: 'Kabul', hours: 4.5, isSummer: true, alarm: ALARM }]);
    expect(got.save.state.clocks).toEqual(save.state.clocks);
  });

  test('a first clock stays the phone’s own when the zone changes while the page runs', () => {
    const save = run<Save>(`process.env.TZ = 'America/New_York'; hidden(); return lastSave();`, {
      model: 'nano',
      at: summer,
    });
    expect(save.state.clocks).toEqual([expect.objectContaining({ city: 'Berlin', isHome: true })]);
    expect(restoreAt(away, save).clocks).toEqual([
      expect.objectContaining({ city: 'New York', hours: -5, isSummer: false }),
    ]);
  });
});

/** Changes all that is kept, as far as the model shown has it, and starts a queue. */
const MAKE = `
  const songs = library.albumOrder;
  const [a, b, c, d] = songs;
  const release = ip.RELEASES[ipod.version];
  const offers = (menu) =>
    release.settings.includes(menu) || Boolean(release.subSettings?.includes(menu));
  host.act(() => {
    Object.assign(ipod, { volume: 72.5, volumeLimit: 80, brightness: 40 });
    for (const key in ipod.settings) {
      if (key !== 'sleep') ipod.settings[key] = ip.valuesOf(ipod, key).at(-1);
    }
    ipod.onTheGo = [d, b];
    ipod.savedLists = [['New Playlist 1', [c, a]], ['Like it', [a, b], a]];
    ipod.ratings = new Map([[b, 4], [c, 0]]);
    const alarm = (on) => ({ on, minutes: (new Date().getUTCHours() * 60 + 1200) % 1440, sound: 'Late Drive' });
    ipod.clocks = [
      ...ipod.clocks,
      { city: 'Tokyo', hours: 9, isSummer: true, alarm: alarm(false) },
      { city: 'Lima', hours: -5, isSummer: false, alarm: { ...alarm(true), rangAt: 3 } },
    ];
    if (offers('mainMenu')) {
      ipod.main = ip.menuChoices(ipod.version).filter((id, n) => n % 2 === 0 || id === 'settings');
    }
    if (offers('musicMenu')) ipod.music = release.musicChoices.filter((id, n) => n % 2);
  });
  choose(5);
  hidden();
  return lastSave();
`;

// All 15, as the site's generation.js has them.
const EARLY = [1, 2, 3, 'mini', 4, 'photo', 'mini2'];
const MODELS = [...EARLY, 'nano', 5, 'nano2', 6, 'nano3', 'nano4', 7, 'nano5'];

describe('what is saved, put into a new page and saved again', () => {
  test.each(MODELS)('is the same for model %s', (model) => {
    const first = run<Save>(MAKE, { model });
    const { state } = first;
    expect(state).toMatchObject({ model: String(model), volume: 72.5, brightness: 40 });
    expect(Object.keys(state.settings).length).toBeGreaterThan(3);
    expect(state.queue?.list.length).toBeGreaterThan(0);
    const { list, index } = state.queue as NonNullable<SavedPlayer['queue']>;

    const second = run<Save>('hidden(); return lastSave();', {
      fromApp: given({
        site: first.site,
        saved: state,
        place: { index, id: list[index] as SongId, seconds: 12 },
      }),
    });
    expect(second).toEqual(first);
  });

  test("is the same for songs of one's own", () => {
    const fromApp = given({ library: own(8), saved: null });
    const first = run<Save>(
      `
        const [a, b] = library.albumOrder;
        host.act(() => {
          ipod.onTheGo = [b];
          ipod.savedLists = [['New Playlist 1', [a, b]]];
          ipod.ratings.set(b, 5);
        });
        choose(3);
        hidden();
        return lastSave();
      `,
      { fromApp },
    );
    expect(first.state.queue).toMatchObject({ index: 3 });
    expect(first.state.onTheGo).toEqual([uuid(1)]);
    const second = run<Save>('hidden(); return lastSave();', {
      fromApp: { ...fromApp, site: first.site, saved: first.state },
    });
    expect(second).toEqual(first);
  });
});
