// How the player follows the app's music, with the site's real modules as the built page has them:
// what a status, `ended`, `active` and the app's own queue at the start do to it, and that none of
// them is sent back. See spec/interfaces.md, "Who decides".
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type FromApp, readFromPage } from '../../../packages/shared/src/bridge';
import type { SongId } from '../../../packages/shared/src/songs';
import { runNode } from './testing/run-node';

jest.setTimeout(30_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;
const out = join(mkdtempSync(join(tmpdir(), 'player-following-')), 'player.html');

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

/** What a run has to hand: the player, what it has told the app, the app's messages and a clock. */
const PLAYER = `
  let { host } = globalThis;
  let { ipod } = host;
  let ip = await page.module('ipod.js');
  let { library } = await page.module('library.js');
  const songs = library.albumOrder.length;

  const TYPES = ['play', 'move', 'stop', 'loudness', 'sleep'];
  let read = globalThis.posted?.length ?? 0;
  const told = () => {
    const news = (globalThis.posted ?? []).slice(read).filter(({ type }) => TYPES.includes(type));
    read = globalThis.posted?.length ?? 0;
    return news;
  };

  const realNow = performance.now.bind(performance);
  const realDate = Date.now.bind(Date);
  let stopped = 0;
  performance.now = () => realNow() + stopped;
  Date.now = () => realDate() + stopped;
  /** Lets this much of the player's time go by, in steps as long as its clock takes. */
  const wait = (seconds) => {
    for (let step = 0; step < seconds * 4; step += 1) {
      stopped += 250;
      host.act();
    }
  };
  /** The page was stopped this long, and then runs on for a few steps. */
  const gap = (minutes) => {
    stopped += minutes * 60 * 1000;
    host.act();
    host.act();
    host.act();
  };

  const idOf = (song) => 'demo:' + library.albumOrder.indexOf(song);
  const press = (button) => {
    host.down(button);
    host.up(button);
  };
  const show = (screen) => host.act(() => ipod.stack.push({ selected: 0, top: 0, ...screen }));
  /** Chooses a song in the list of all of them, as Select does. */
  const choose = (index) => {
    show({ id: 'list', title: 'Songs', songs: library.albumOrder });
    host.act(() => { ip.current(ipod).selected = index; });
    press('select');
  };
  /** Holds Play until the player is off. */
  const switchOff = () => {
    host.down('play');
    wait(6);
    host.up('play');
  };
  /** Sets the Sleep Timer on its page. */
  const sleepTimer = (value) => {
    show({ id: 'choice', title: 'Sleep Timer', setting: 'sleep' });
    host.act(() => { ip.current(ipod).selected = ip.rowsOf(ipod).findIndex((row) => row.label === value); });
    press('select');
  };

  const hear = (message) => globalThis.hear({ v: 1, ...message });
  const active = (value) => hear({ type: 'active', active: value });
  const ended = (seq) => hear({ type: 'ended', seq });
  /** A status of the queue's song at this place. */
  const status = (seq, index, more) =>
    hear({ type: 'status', seq, index, id: idOf(ipod.queue.list[index]), seconds: 0, duration: 600, playing: true, ...more });

  /** What the player shows of the music. */
  const shows = () => ({
    on: ipod.on,
    index: ipod.queue?.index ?? null,
    seconds: ipod.queue?.seconds ?? null,
    playing: ipod.queue?.playing ?? null,
  });
  const pages = () => ipod.stack.map(({ id }) => id);
`;

type Message = { type: string; [key: string]: unknown };
type Shown = { on: boolean; index: number | null; seconds: number | null; playing: boolean | null };

/** Starts the built page, runs `body` with the player to hand, and returns what that returns. */
function run<T>(body: string, { now }: { now?: FromApp['now'] } = {}): T {
  const site = JSON.stringify({ model: 5 });
  const library = { own: false, songs: [], recent: [], available: '' };
  const options = now
    ? { out, fromApp: { library, site, saved: null, place: null, now } }
    : { out, stored: site };
  const ran = runNode(
    `
      const { harness, options } = JSON.parse(process.argv[1]);
      const { openPage } = await import(harness);
      const page = await openPage(options);
      ${PLAYER}
      const result = await (async () => { ${body} })();
      process.stdout.write(JSON.stringify({ result, posted: globalThis.posted ?? [] }));
    `,
    { harness, options },
  );
  expect(ran.stderr).toBe('');
  const { result, posted } = JSON.parse(ran.stdout) as { result: T; posted: unknown[] };
  // The app drops what its check refuses.
  for (const message of posted) expect(readFromPage(JSON.stringify(message))).not.toBeNull();
  return result;
}

const move = (seq: number, fields: Record<string, unknown> = {}) =>
  expect.objectContaining({ type: 'move', seq, ...fields });
const started = (seq: number, fields: Record<string, unknown> = {}) =>
  expect.objectContaining({ type: 'play', seq, ...fields });

describe('status', () => {
  test('with an older seq than the last one sent is ignored, any other is taken', () => {
    const got = run<{ old: Shown; same: Shown; newer: Shown; news: Message[] }>(`
      choose(2);
      press('next');
      told();
      status(1, 6, { seconds: 30, playing: false });
      const old = shows();
      status(2, 7, { seconds: 30, playing: false });
      const same = shows();
      status(3, 8, { seconds: 12 });
      const newer = shows();
      wait(5);
      return { old, same, newer, news: told() };
    `);
    expect(got.old).toMatchObject({ index: 3, playing: true });
    expect(got.same).toEqual({ on: true, index: 7, seconds: 30, playing: false });
    expect(got.newer).toEqual({ on: true, index: 8, seconds: 12, playing: true });
    // Nothing is sent back, also not once the clock has gone on.
    expect(got.news).toEqual([]);
  });

  test('is shown: its song on Now Playing and its time going on from there', () => {
    const got = run<{ title: string; wanted: string; later: Shown; page: string }>(`
      choose(2);
      told();
      status(1, 9, { seconds: 50 });
      wait(5);
      return {
        title: ip.nowPlaying(ipod).title,
        wanted: library.albumOrder[9].title,
        later: shows(),
        page: pages().at(-1),
      };
    `);
    expect(got.page).toBe('nowPlaying');
    expect(got.title).toBe(got.wanted);
    expect(got.later.seconds).toBeGreaterThan(54.9);
    expect(got.later.seconds).toBeLessThan(55.5);
  });

  test('with a place past the length that the page has stops at that length', () => {
    const got = run<{ seconds: number; length: number }>(`
      choose(2);
      status(1, 2, { seconds: 100000, playing: false });
      return { seconds: ipod.queue.seconds, length: ip.nowPlaying(ipod).seconds };
    `);
    expect(got.seconds).toBe(got.length);
  });

  test('that plays switches the player on, one that is paused does not', () => {
    const got = run<{ paused: Shown; playing: Shown; news: Message[] }>(`
      choose(2);
      switchOff();
      told();
      status(2, 2, { seconds: 8, playing: false });
      const paused = shows();
      status(2, 3, { seconds: 1 });
      const playing = shows();
      wait(5);
      return { paused, playing, news: told() };
    `);
    expect(got.paused).toMatchObject({ on: false, playing: false });
    expect(got.playing).toEqual({ on: true, index: 3, seconds: 1, playing: true });
    expect(got.news).toEqual([]);
  });

  test('leaves the place that the listener is looking for, and takes pause', () => {
    const got = run<{ forward: Shown; up: Message[]; scrubbed: Shown; left: Message[] }>(`
      choose(0);
      told();
      host.down('next');
      wait(3);
      status(1, 0, { seconds: 4 });
      const forward = shows();
      told();
      host.up('next');
      const up = told();

      press('select'); // the bar turns into the one to scrub with
      host.act(() => host.rotate(ipod, 40));
      told();
      status(2, 1, { seconds: 4, playing: false });
      const scrubbed = shows();
      press('menu');
      return { forward, up, scrubbed, left: told() };
    `);
    expect(got.forward.seconds).toBeGreaterThan(20);
    expect(got.up[0]).toEqual(move(2, { index: 0 }));
    // Not the app's 4 seconds: the place that the listener came to.
    expect((got.up[0] as Message).seconds).toBeGreaterThanOrEqual(got.forward.seconds as number);
    expect(got.scrubbed).toMatchObject({ index: 0, playing: false });
    expect(got.scrubbed.seconds).toBeGreaterThan(got.forward.seconds as number);
    expect(got.left[0]).toEqual(move(3, { index: 0, playing: false }));
  });

  test('is taken by the software of another model too', () => {
    const got = run<{ taken: Shown; news: Message[] }>(`
      choose(3);
      told();
      const before = host;
      host.act(() => { ipod.simulator.request = { model: 'Nano 2' }; });
      await page.until(() => globalThis.host !== before);
      host = globalThis.host;
      ipod = host.ipod;
      ({ library } = await page.module('library.js'));
      status(1, 5, { seconds: 9, playing: false });
      wait(1);
      return { taken: shows(), news: told() };
    `);
    expect(got.taken).toEqual({ on: true, index: 5, seconds: 9, playing: false });
    expect(got.news).toEqual([]);
  });
});

describe('ended', () => {
  test('ends the queue as the site does at its last song', () => {
    type End = { queue: unknown; pages: string[]; main: unknown };
    const got = run<{ site: End; app: End; news: Message[] }>(`
      const end = () => ({ queue: ipod.queue, pages: pages(), main: ip.rowsOf(ipod, ipod.stack[0]).map((row) => row.label) });
      choose(songs - 1);
      press('next');
      const site = end();
      host.act(() => ipod.stack.splice(1));
      choose(songs - 1);
      told();
      ended(3);
      const app = end();
      wait(2);
      return { site, app, news: told() };
    `);
    expect(got.app).toEqual(got.site);
    expect(got.app.queue).toBeNull();
    expect(got.app.pages).not.toContain('nowPlaying');
    expect(got.news).toEqual([]);
  });

  test('with an older seq than the last one sent is ignored', () => {
    const got = run<Shown>(`
      choose(2);
      press('next');
      ended(1);
      return shows();
    `);
    expect(got).toMatchObject({ index: 3, playing: true });
  });
});

describe('the Sleep Timer', () => {
  test('switches the player off when its time has passed and the status is paused', () => {
    const got = run<{ paused: Shown; settings: unknown; news: Message[] }>(`
      choose(2);
      sleepTimer('30 Minutes');
      told();
      active(false);
      gap(40);
      active(true);
      status(1, 4, { seconds: 7, playing: false });
      const paused = shows();
      const settings = [ipod.settings.sleep, ipod.sleepLeft];
      wait(5);
      return { paused, settings, news: told() };
    `);
    expect(got.paused).toEqual({ on: false, index: 4, seconds: 7, playing: false });
    expect(got.settings).toEqual(['Off', 0]);
    expect(got.news).toEqual([]);
  });

  test('leaves the player on for a pause before its time, and counts the time away', () => {
    const got = run<{ paused: Shown; left: number; news: Message[] }>(`
      choose(2);
      sleepTimer('60 Minutes');
      told();
      active(false);
      gap(40);
      active(true);
      status(1, 4, { playing: false });
      const paused = shows();
      const left = ipod.sleepLeft;
      wait(2);
      return { paused, left, news: told() };
    `);
    expect(got.paused).toMatchObject({ on: true, playing: false });
    expect(got.left).toBeGreaterThan(19 * 60);
    expect(got.left).toBeLessThanOrEqual(20 * 60);
    expect(got.news).toEqual([]);
  });

  test('is over when the music plays again after its time', () => {
    const got = run<{ back: unknown; paused: Shown; news: Message[] }>(`
      choose(2);
      sleepTimer('15 Minutes');
      told();
      active(false);
      gap(40);
      active(true);
      status(1, 4);
      const back = [ipod.settings.sleep, ipod.sleepLeft, ipod.on];
      status(1, 4, { playing: false });
      return { back, paused: shows(), news: told() };
    `);
    expect(got.back).toEqual(['Off', 0, true]);
    expect(got.paused).toMatchObject({ on: true, playing: false });
    expect(got.news).toEqual([]);
  });

  test('that the listener turned off switches nothing off', () => {
    const got = run<Shown>(`
      choose(2);
      sleepTimer('15 Minutes');
      sleepTimer('Off');
      gap(40);
      status(1, 4, { playing: false });
      return shows();
    `);
    expect(got).toMatchObject({ on: true, playing: false });
  });

  test('switches off a player with no queue whose time passed while the app was away', () => {
    const got = run<{ on: boolean; settings: unknown; news: Message[] }>(`
      sleepTimer('15 Minutes');
      told();
      active(false);
      gap(40);
      active(true);
      const on = ipod.on;
      const settings = [ipod.settings.sleep, ipod.sleepLeft];
      wait(2);
      return { on, settings, news: told() };
    `);
    expect(got).toEqual({ on: false, settings: ['Off', 0], news: [] });
  });

  test('counts the time away for a player with no queue', () => {
    const got = run<{ on: boolean; left: number }>(`
      sleepTimer('60 Minutes');
      active(false);
      gap(40);
      active(true);
      return { on: ipod.on, left: ipod.sleepLeft };
    `);
    expect(got.on).toBe(true);
    expect(got.left).toBeGreaterThan(19 * 60);
    expect(got.left).toBeLessThanOrEqual(20 * 60);
  });

  test('switches off too when the queue ended and its time has passed', () => {
    const got = run<{ on: boolean; queue: unknown }>(`
      choose(2);
      sleepTimer('15 Minutes');
      active(false);
      gap(40);
      active(true);
      ended(1);
      return { on: ipod.on, queue: ipod.queue };
    `);
    expect(got).toEqual({ on: false, queue: null });
  });
});

describe('active', () => {
  test('false: nothing but save is sent, and no number is used up', () => {
    const got = run<{ away: string[]; back: Shown; next: Message[] }>(`
      choose(2);
      told();
      const before = globalThis.posted.length;
      active(false);
      press('play');
      press('next');
      sleepTimer('15 Minutes');
      wait(2);
      globalThis.page.post({ type: 'said', text: 'kept for later' });
      globalThis.page.post({ type: 'save' });
      const away = globalThis.posted.slice(before).map(({ type }) => type);
      globalThis.posted.pop();
      told();
      active(true);
      status(1, 2, { seconds: 90 });
      const back = shows();
      press('play');
      return { away, back, next: told() };
    `);
    // The page's own, of what is kept as the app leaves, and then the one posted here.
    expect(got.away).toEqual(['save', 'save']);
    expect(got.back).toMatchObject({ index: 2, seconds: 90, playing: true });
    expect(got.next).toEqual([move(2, { index: 2, playing: false })]);
  });

  test.each([
    ['scrubbing', `press('select'); host.act(() => host.rotate(ipod, 40));`],
    ['holding fast forward', `host.down('next'); wait(3);`],
  ])('false while %s: the search ends, and the music is heard again', (_name, search) => {
    type Got = {
      place: number;
      scrubbing: boolean;
      news: Message[];
      later: Message[];
      taken: Shown;
    };
    const got = run<Got>(`
      choose(2);
      told();
      ${search}
      told();
      active(false);
      const place = ipod.queue.seconds;
      const scrubbing = ipod.queue.scrubbing;
      const news = told();
      gap(1);
      active(true);
      status(2, 2, { seconds: 5 });
      const taken = shows();
      wait(1);
      return { place, scrubbing, news, later: told(), taken };
    `);
    expect(got.scrubbing).toBe(false);
    expect(got.place).toBeGreaterThan(1);
    // The place that was found, and then the loudness, so that nothing is heard of the place left.
    expect(got.news).toEqual([
      move(2, { index: 2, seconds: got.place, playing: true }),
      { v: 1, type: 'loudness', value: 0.25 },
    ]);
    expect(got.later).toEqual([]);
    expect(got.taken).toMatchObject({ index: 2, playing: true });
    expect(got.taken.seconds).toBe(5);
  });

  test('false: what is not about the music is sent once the app is in front again', () => {
    const got = run<{ away: string[]; back: string[] }>(`
      active(false);
      const types = () => globalThis.posted.map(({ type }) => type);
      // The noises are made and the covers of the invented songs painted while the app is away.
      // The page's own timers don't keep the process alive: \`until\` does.
      const start = Date.now();
      await page.until(() => Date.now() - start > 1500);
      const away = types();
      active(true);
      await page.until(() => ['invented', 'noises'].every((type) => types().includes(type)));
      return { away, back: types() };
    `);
    expect(got.away).not.toContain('invented');
    expect(got.away).not.toContain('noises');
    expect(got.back.slice(0, got.away.length)).toEqual(got.away);
    // Whichever of the two is ready first.
    expect(got.back.slice(got.away.length).sort()).toEqual(['invented', 'noises']);
  });

  test("true: the page's time waits for a status, and then goes on", () => {
    const got = run<{
      before: Shown;
      waiting: Shown;
      old: Shown;
      taken: Shown;
      later: Shown;
      news: Message[];
    }>(`
      choose(2);
      press('next');
      wait(3);
      told();
      active(false);
      const before = shows();
      gap(40);
      active(true);
      wait(5);
      const waiting = shows();
      status(1, 8, { seconds: 60 }); // of before the listener's last act
      wait(1);
      const old = shows();
      status(2, 8, { seconds: 60 });
      const taken = shows();
      wait(5);
      return { before, waiting, old, taken, later: shows(), news: told() };
    `);
    expect(got.waiting).toEqual(got.before);
    expect(got.old).toEqual(got.before);
    expect(got.taken).toEqual({ on: true, index: 8, seconds: 60, playing: true });
    expect(got.later.seconds).toBeGreaterThan(64.9);
    expect(got.news).toEqual([]);
  });

  test('true: a player without a queue has nothing to wait for', () => {
    const got = run<Message[]>(`
      active(false);
      active(true);
      choose(2);
      return told().filter(({ type }) => type === 'play');
    `);
    expect(got).toEqual([started(1, { index: 2 })]);
  });
});

describe('a gap of 40 minutes in which 12 songs passed', () => {
  const repeats = ['Off', 'One', 'All'];
  const cases = repeats.flatMap((repeat) => [true, false].map((playing) => ({ repeat, playing })));

  test.each(cases)('with Repeat $repeat, playing: $playing', ({ repeat, playing }) => {
    // Repeat All goes round past the last song. Repeat One plays the same song over and over.
    type Got = {
      start: number;
      songs: number;
      away: Shown;
      waiting: Shown;
      taken: Shown;
      later: Shown;
      news: Message[];
      title: string;
      wanted: string;
    };
    const got = run<Got>(`
      const repeat = ${JSON.stringify(repeat)};
      ipod.settings.repeat = repeat;
      const start = repeat === 'All' ? songs - 5 : 2;
      choose(start);
      wait(3);
      told();
      active(false);
      gap(40);
      const away = shows();
      active(true);
      wait(5);
      const waiting = shows();
      const index = repeat === 'One' ? start : (start + 12) % songs;
      status(1, index, { seconds: 40, playing: ${playing} });
      const taken = shows();
      const title = ip.nowPlaying(ipod).title;
      wait(5);
      return { start, songs, away, waiting, taken, later: shows(), news: told(), title, wanted: library.albumOrder[index].title };
    `);
    const { start, songs } = got;
    const index = { Off: start + 12, One: start, All: (start + 12) % songs }[repeat] as number;
    expect(songs).toBeGreaterThan(start + (repeat === 'All' ? 0 : 12));
    if (repeat === 'All') expect(index).toBeLessThan(start);
    // While away, no song ends and nothing is switched off.
    expect(got.away).toMatchObject({ on: true, index: start, playing: true });
    expect(got.waiting).toEqual(got.away);
    expect(got.taken).toEqual({ on: true, index, seconds: 40, playing });
    expect(got.title).toBe(got.wanted);
    if (playing) expect(got.later.seconds).toBeGreaterThan(44.9);
    else expect(got.later).toEqual(got.taken);
    expect(got.news).toEqual([]);
  });

  test('with Repeat Off, past the last song: the queue is over', () => {
    const got = run<{ on: boolean; queue: unknown; pages: string[]; news: Message[] }>(`
      choose(songs - 3);
      told();
      active(false);
      gap(40);
      active(true);
      ended(1);
      wait(5);
      return { on: ipod.on, queue: ipod.queue, pages: pages(), news: told() };
    `);
    expect(got).toMatchObject({ on: true, queue: null, news: [] });
    expect(got.pages).not.toContain('nowPlaying');
  });
});

describe('a page that starts while the app plays', () => {
  // As an app whose queue was shuffled would have it.
  const list = ['demo:5', 'demo:2', 'demo:9', 'demo:0'] as SongId[];
  const source = ['demo:0', 'demo:2', 'demo:5', 'demo:9'] as SongId[];
  const appNow = (
    status: Partial<NonNullable<FromApp['now']>['status']> = {},
    sleepAt: number | null = null,
  ): FromApp['now'] => ({
    status: {
      seq: 7,
      index: 2,
      id: 'demo:9' as SongId,
      seconds: 42,
      duration: 600,
      playing: true,
      ...status,
    },
    list: [...list],
    source: [...source],
    sleepAt,
  });

  test('takes over queue and place, and sends nothing about playing', () => {
    type Got = {
      list: string[];
      source: string[];
      shown: Shown;
      page: string;
      news: Message[];
    };
    const got = run<Got>(
      `
      const list = ipod.queue.list.map(idOf);
      const source = ipod.queue.source.map(idOf);
      const shown = shows();
      const page_ = pages().at(-1);
      wait(5);
      return { list, source, shown, page: page_, news: told() };
    `,
      { now: appNow({ playing: false }) },
    );
    expect(got.list).toEqual(list);
    expect(got.source).toEqual(source);
    expect(got.shown).toEqual({ on: true, index: 2, seconds: 42, playing: false });
    expect(got.page).toBe('nowPlaying');
    expect(got.news).toEqual([]);
  });

  test('numbers its messages from above the seq it was given', () => {
    const got = run<{
      early: Message[];
      old: Shown;
      taken: Shown;
      pause: Message[];
      chosen: Message[];
    }>(
      `
      wait(2);
      const early = (globalThis.posted ?? []).filter(({ type }) => TYPES.includes(type));
      status(6, 0);
      const old = shows();
      status(7, 3, { seconds: 3 });
      const taken = shows();
      press('play');
      const pause = told();
      choose(1);
      return { early, old, taken, pause, chosen: told().filter(({ type }) => type === 'play') };
    `,
      { now: appNow() },
    );
    expect(got.early).toEqual([]);
    expect(got.old).toMatchObject({ index: 2 });
    expect(got.taken).toMatchObject({ index: 3, seconds: 3 });
    expect(got.pause).toEqual([move(8, { index: 3, id: 'demo:0', playing: false })]);
    expect(got.chosen).toEqual([started(9, { index: 1 })]);
  });

  test('sends nothing when the player then switches itself off for lack of use', () => {
    const got = run<{ on: boolean; news: Message[] }>(
      `
      wait(150);
      return { on: ipod.on, news: told() };
    `,
      { now: appNow({ playing: false }) },
    );
    expect(got).toEqual({ on: false, news: [] });
  });

  test('takes over the Sleep Timer', () => {
    const got = run<{ timer: unknown; left: number; news: Message[]; off: Shown }>(
      `
      const timer = ipod.settings.sleep;
      const left = ipod.sleepLeft;
      wait(2);
      const news = told();
      gap(25);
      status(7, 2, { playing: false });
      return { timer, left, news, off: shows() };
    `,
      { now: appNow({}, Date.now() + 20 * 60 * 1000) },
    );
    expect(got.timer).toBe('30 Minutes');
    expect(got.left).toBeGreaterThan(19 * 60);
    expect(got.left).toBeLessThanOrEqual(20 * 60);
    expect(got.news).toEqual([]);
    expect(got.off).toMatchObject({ on: false, playing: false });
  });

  test('is off when the time of the Sleep Timer has passed and the app is paused', () => {
    const got = run<Shown>('return shows();', {
      now: appNow({ playing: false }, Date.now() - 1000),
    });
    expect(got).toEqual({ on: false, index: 2, seconds: 42, playing: false });
  });

  test('lets a Sleep Timer be that ran out before the music was started again', () => {
    const got = run<{ on: boolean; paused: Shown }>(
      `
      press('play');
      press('play');
      status(9, 2, { playing: false });
      return { on: ipod.on, paused: shows() };
    `,
      { now: appNow({}, Date.now() - 60 * 1000) },
    );
    expect(got.paused).toMatchObject({ on: true, playing: false });
  });

  test("keeps its own queue of songs that it doesn't have, and still numbers above", () => {
    const own = '00000000-0000-4000-8000-000000000001' as SongId;
    const now = appNow({ index: 0, id: own }) as NonNullable<FromApp['now']>;
    const got = run<{ queue: unknown; chosen: Message[] }>(
      `
      const queue = ipod.queue;
      told();
      choose(1);
      return { queue, chosen: told().filter(({ type }) => type === 'play') };
    `,
      { now: { ...now, list: [own], source: [own] } },
    );
    expect(got.queue).toBeNull();
    expect(got.chosen).toEqual([started(8)]);
  });

  test('takes over once: another model goes on as this one was', () => {
    const got = run<{ shown: Shown; news: Message[] }>(
      `
      press('play');
      told();
      const before = host;
      host.act(() => { ipod.simulator.request = { model: 'Nano 2' }; });
      await page.until(() => globalThis.host !== before);
      host = globalThis.host;
      ipod = host.ipod;
      wait(1);
      return { shown: shows(), news: told() };
    `,
      { now: appNow() },
    );
    expect(got.shown).toMatchObject({ index: 2, playing: false });
    expect(got.news).toEqual([]);
  });
});
