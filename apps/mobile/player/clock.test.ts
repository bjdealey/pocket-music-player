// The page's clock, with the site's real ipod.js as the built page has it, for every model: the app's
// audio is the clock, so the page ends no song, goes to no next one and switches nothing off by
// itself. See spec/interfaces.md, "Who decides".
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runNode } from './testing/run-node';

jest.setTimeout(30_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;
const out = join(mkdtempSync(join(tmpdir(), 'player-clock-')), 'player.html');

/** The site's `MODELS`, in generation.js. */
const MODELS = [
  1,
  2,
  3,
  'mini',
  4,
  'photo',
  'mini2',
  'nano',
  5,
  'nano2',
  6,
  'nano3',
  'nano4',
  7,
  'nano5',
];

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

/** What a run has to hand: the player, the site's modules, and a clock that can jump. */
const PLAYER = `
  const { host } = globalThis;
  const { ipod } = host;
  const { press, current, isAudible, nowPlaying } = await page.module('ipod.js');
  const { songs } = await page.module('library.js');
  const { PHOTOS } = await page.module('photos.js');
  const { createGame, serve } = await page.module('brick.js');
  const generation = await page.module('generation.js');

  const realNow = performance.now.bind(performance);
  let stopped = 0;
  performance.now = () => realNow() + stopped;
  /** The page was stopped this long, and then runs on for a few steps. */
  const gap = (minutes = 40) => {
    stopped += minutes * 60 * 1000;
    host.act();
    host.act();
    host.act();
  };

  const show = (screen) => ipod.stack.push({ selected: 0, top: 0, ...screen });
  /** Chooses a song in a list of all of them, as Select does. */
  const choose = (index) => {
    show({ id: 'list', title: 'Songs', songs });
    current(ipod).selected = index;
    host.act(() => press(ipod, 'select'));
  };
  const pages = () => ipod.stack.map(({ id }) => id);
`;

const START = `
  const starts = [];
  const started = () => starts.push({ wait: ipod.queue.wait, audible: isAudible(ipod) });
  choose(0);
  started();
  // Past the songs that the site's player has read ahead.
  for (let skip = 0; skip < 8; skip += 1) {
    host.act(() => press(ipod, 'next'));
    started();
  }
  const reached = ipod.queue.index;
`;

const SONG_GAPS = `
  const gaps = [];
  for (const repeat of ['Off', 'One', 'All']) {
    for (const playing of [true, false]) {
      // The last song, a moment before its end: where the site ends the queue or starts it again.
      choose(songs.length - 1);
      ipod.settings.repeat = repeat;
      ipod.queue.playing = playing;
      const { queue } = ipod;
      const { list } = queue;
      const { seconds: duration } = nowPlaying(ipod);
      queue.seconds = duration - 0.1;
      const before = pages();
      gap();
      gaps.push({
        repeat,
        playing,
        on: ipod.on,
        sameQueue: ipod.queue === queue && queue.list === list,
        index: queue.index - (songs.length - 1),
        fromEnd: Math.round((duration - queue.seconds) * 1000) / 1000,
        stillWanted: queue.playing === playing,
        samePages: pages().join() === before.join(),
      });
    }
  }
`;

const ONE_STEP = `
  choose(0);
  ipod.queue.seconds = 10;
  host.act();
  const from = ipod.queue.seconds;
  stopped += 40 * 60 * 1000;
  host.act();
  const step = ipod.queue.seconds - from;
`;

const SLEEP = `
  choose(0);
  ipod.settings.sleep = '15 Minutes';
  ipod.sleepLeft = 0.1;
  for (let steps = 0; steps < 4; steps += 1) gap(1);
  const slept = { on: ipod.on, playing: ipod.queue.playing, sleepLeft: ipod.sleepLeft };
  // A timer with time left goes on counting, by the steps and not by the gap.
  ipod.sleepLeft = 15 * 60;
  gap();
  const counting = { on: ipod.on, left: ipod.sleepLeft };
  ipod.sleepLeft = 0;
`;

const SCREENS = `
  ipod.queue = null;

  show({ id: 'slides', title: 'Slideshow', photos: PHOTOS, seconds: 0, playing: true });
  let before = pages();
  gap();
  const slides = { on: ipod.on, slide: current(ipod).selected, samePages: pages().join() === before.join() };
  ipod.stack.pop();

  const game = createGame();
  serve(game);
  show({ id: 'brick', game });
  before = pages();
  gap();
  const brick = { on: ipod.on, balls: game.balls, moving: game.moving, samePages: pages().join() === before.join() };
  ipod.stack.pop();

  // Menu, still down when the page stopped: held, it would leave the page.
  show({ id: 'list', title: 'Songs', songs });
  before = pages();
  host.down('menu');
  gap();
  const held = { on: ipod.on, samePages: pages().join() === before.join() };
`;

describe.each(MODELS)('the page of model %s', (model) => {
  let got: Record<string, unknown> = {};

  beforeAll(() => {
    const ran = runNode(
      `
        const { harness, options } = JSON.parse(process.argv[1]);
        const { openPage } = await import(harness);
        const page = await openPage(options);
        ${PLAYER}
        const result = {};
        { ${START} Object.assign(result, { starts, reached }); }
        { ${SONG_GAPS} Object.assign(result, { gaps }); }
        { ${ONE_STEP} Object.assign(result, { step }); }
        { ${SLEEP} Object.assign(result, { slept, counting }); }
        { ${SCREENS} Object.assign(result, { slides, brick, held }); }
        Object.assign(result, { shown: generation.SHOWN, models: generation.MODELS, warnings: page.warnings });
        process.stdout.write(JSON.stringify(result));
      `,
      { harness, options: { out, stored: JSON.stringify({ model }) } },
    );
    expect(ran.stderr).toBe('');
    got = JSON.parse(ran.stdout);
  });

  test('is that model, one of all 15', () => {
    expect(got.shown).toBe(model);
    expect(got.models).toEqual(MODELS);
  });

  test('starts a song at once, the first one and after a skip', () => {
    expect(got.reached).toBe(8);
    expect(got.starts).toEqual(Array(9).fill({ wait: 0, audible: true }));
  });

  test('keeps song, queue and pages through a gap of 40 minutes, with each Repeat', () => {
    const kept = (repeat: string, playing: boolean) => ({
      repeat,
      playing,
      on: true,
      sameQueue: true,
      index: 0,
      // A song that plays stops at its end. A paused one stays where it was.
      fromEnd: playing ? 0 : 0.1,
      stillWanted: true,
      samePages: true,
    });
    expect(got.gaps).toEqual(
      ['Off', 'One', 'All'].flatMap((repeat) => [kept(repeat, true), kept(repeat, false)]),
    );
  });

  test('counts a gap as one step of 0.25 seconds', () => {
    expect(got.step).toBeCloseTo(0.25, 6);
  });

  test("is not switched off by its Sleep Timer, which the app's runs for", () => {
    expect(got.slept).toEqual({ on: true, playing: true, sleepLeft: 0 });
    const { on, left } = got.counting as { on: boolean; left: number };
    expect(on).toBe(true);
    expect(left).toBeGreaterThan(15 * 60 - 1);
    expect(left).toBeLessThan(15 * 60);
  });

  test('shows no next slide, loses no ball and turns no page through a gap', () => {
    expect(got.slides).toEqual({ on: true, slide: 0, samePages: true });
    expect(got.brick).toEqual({ on: true, balls: 3, moving: true, samePages: true });
    expect(got.held).toEqual({ on: true, samePages: true });
    expect(got.warnings).toEqual([expect.stringContaining('3D model not shown')]);
  });
});
