// What the app's native buttons do in the built page, with the site's real modules: all that the wheel
// and its buttons do, for a wheel of each kind. See spec/SPEC.md, R7.1.
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFromPage } from '../../../packages/shared/src/bridge';
import { runNode } from './testing/run-node';

jest.setTimeout(30_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;
const out = join(mkdtempSync(join(tmpdir(), 'player-controls-')), 'player.html');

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

/** A wheel that turns, a touch wheel with touch buttons, and a click wheel. */
const WHEELS = [1, 3, 5];

/** What a run has to hand: the app's messages, the player and a clock. */
const PLAYER = `
  const { host } = globalThis;
  const { ipod } = host;
  const ip = await page.module('ipod.js');
  const { tuning } = await page.module('tuning.js');

  const hear = (type, more) => globalThis.hear({ v: 1, type, ...more });
  const press = (button, down) => hear('press', { button, down });
  const tap = (button) => { press(button, true); press(button, false); };
  const turn = (rows) => hear('turn', { rows });
  const volume = (steps) => hear('volume', { steps });

  const realNow = performance.now.bind(performance);
  let stopped = 0;
  performance.now = () => realNow() + stopped;
  /** Lets this much of the player's time go by, in steps as long as its clock takes. */
  const wait = (seconds) => {
    for (let step = 0; step < seconds * 4; step += 1) {
      stopped += 250;
      host.act();
    }
  };

  const screen = () => ip.current(ipod);
  const show = (page) => host.act(() => ipod.stack.push({ selected: 0, top: 0, ...page }));
  const labels = () => ip.rowsOf(ipod).map((row) => row.label);
  /** As a listener does: turns to the row with one of these labels, and presses Select. */
  const choose = (...wanted) => {
    const at = labels().findIndex((label) => wanted.includes(label));
    if (at < 0) throw new Error('No row ' + wanted + ' in ' + labels());
    const rows = at - screen().selected;
    for (let row = 0; row < Math.abs(rows); row += 1) turn(Math.sign(rows));
    if (screen().selected !== at) throw new Error('The wheel did not come to ' + wanted);
    tap('select');
  };
  /** From the main menu to the list of all songs, and the second of them. */
  const toSong = () => {
    if (!labels().includes('Songs')) choose('Music', 'Browse'); // where the model has them
    choose('Songs');
    turn(1);
    tap('select');
  };
  const button = (name) =>
    [...document.querySelectorAll('[data-button]')].find((one) => one.dataset.button === name);
  const sent = (...types) => (globalThis.posted ?? []).filter(({ type }) => types.includes(type));
`;

/** Starts the built page, runs `body` with the player to hand, and returns what that returns. */
function open(body: string, model: number | string = 5) {
  const ran = runNode(
    `
      const { harness, options } = JSON.parse(process.argv[1]);
      const { openPage } = await import(harness);
      const page = await openPage(options);
      ${PLAYER}
      const result = await (async () => { ${body} })();
      process.stdout.write(JSON.stringify({ result, posted: globalThis.posted }));
    `,
    { harness, options: { out, stored: JSON.stringify({ model }) } },
  );
  expect(ran.stderr).toBe('');
  const { result, posted } = JSON.parse(ran.stdout);
  // The app drops what its check refuses.
  for (const message of posted) expect(readFromPage(JSON.stringify(message))).not.toBeNull();
  return result;
}

describe('the buttons', () => {
  test.each(WHEELS)(
    'lead to a song, start it and pause it, with the wheel of model %s',
    (model) => {
      const got = open(
        `
      toSong();
      const chosen = { id: screen().id, index: ipod.queue.index, playing: ipod.queue.playing };
      tap('play');
      const paused = ipod.queue.playing;
      tap('play');
      const again = ipod.queue.playing;
      tap('menu');
      return {
        chosen,
        paused,
        again,
        left: screen().id,
        sent: sent('play', 'move').map(({ type, index, playing }) => ({ type, index, playing })),
      };
    `,
        model,
      );
      expect(got.chosen).toEqual({ id: 'nowPlaying', index: 1, playing: true });
      expect(got.paused).toBe(false);
      expect(got.again).toBe(true);
      expect(got.left).not.toBe('nowPlaying');
      expect(got.sent).toEqual([
        { type: 'play', index: 1, playing: true },
        { type: 'move', index: 1, playing: false },
        { type: 'move', index: 1, playing: true },
      ]);
    },
  );
});

describe('turn', () => {
  test.each(WHEELS)('goes one row each way, whatever the wheel of model %s needs', (model) => {
    const got = open(
      `
      const rows = [screen().selected];
      tuning.countsPerRow = 7;
      turn(1);
      rows.push(screen().selected);
      turn(1);
      rows.push(screen().selected);
      turn(-1);
      rows.push(screen().selected);
      turn(-1);
      rows.push(screen().selected);
      turn(-1); // the first row stays
      rows.push(screen().selected);
      return rows;
    `,
      model,
    );
    expect(got).toEqual([0, 1, 2, 1, 0, 0]);
  });

  test('goes a whole row, also after a finger left part of one', () => {
    const got = open(`
      turn(1);
      turn(1);
      const rows = [screen().selected];
      host.act(() => host.rotate(ipod, 3)); // part of a row, downwards
      turn(-1);
      rows.push(screen().selected);
      host.act(() => host.rotate(ipod, -3)); // and upwards
      turn(1);
      rows.push(screen().selected);
      return rows;
    `);
    expect(got).toEqual([2, 1, 2]);
  });

  test('does on Now Playing what the wheel does there, with as many counts', () => {
    const got = open(`
      toSong();
      tuning.countsPerRow = 6;
      const volumes = [ipod.volume];
      turn(1);
      volumes.push(ipod.volume);
      turn(-1);
      turn(-1);
      volumes.push(ipod.volume);
      // While it looks for a place, a count is a second.
      host.act(() => { ipod.queue.scrubbing = true; });
      const from = ipod.queue.seconds;
      turn(1);
      return { volumes, sought: ipod.queue.seconds - from };
    `);
    // At 96 counts a turn and 96 points a turn, a count is a point.
    expect(got.volumes).toEqual([50, 56, 44]);
    expect(got.sought).toBeGreaterThanOrEqual(6);
    expect(got.sought).toBeLessThan(6.5);
  });

  test('turns the wheel that is drawn, where it turns', () => {
    const got = open(
      `
      turn(1);
      turn(1);
      return document.querySelector('.wheel').style.getPropertyValue('--turned');
    `,
      1,
    );
    expect(got).toBe('30deg'); // two rows of four counts, at 3.75 degrees each
  });
});

describe('volume', () => {
  test('changes by 5 points, sends the loudness, and leaves the page where it is', () => {
    const got = open(`
      turn(1);
      const at = () => [ipod.volume, screen().id, screen().selected, ipod.stack.length];
      const seen = [at()];
      volume(1);
      seen.push(at());
      volume(-1);
      volume(-1);
      seen.push(at());
      return { seen, loudness: sent('loudness').map(({ value }) => value) };
    `);
    expect(got.seen).toEqual([
      [50, 'main', 1, 1],
      [55, 'main', 1, 1],
      [45, 'main', 1, 1],
    ]);
    expect(got.loudness).toHaveLength(3);
    [0.3025, 0.25, 0.2025].forEach((value, at) => expect(got.loudness[at]).toBeCloseTo(value, 9));
  });

  test('stays within the limit, and not below nothing', () => {
    const got = open(`
      const seen = [];
      ipod.volumeLimit = 60;
      ipod.volume = 58;
      volume(1);
      seen.push(ipod.volume);
      volume(-100);
      seen.push(ipod.volume);
      volume(-1);
      seen.push(ipod.volume);
      // Above a limit that was lowered since: it goes down from the limit.
      ipod.volume = 80;
      volume(-1);
      seen.push(ipod.volume);
      return seen;
    `);
    expect(got).toEqual([60, 0, 0, 55]);
  });

  test.each([
    ['a game', `{ id: 'brick', title: 'Brick', game: { balls: 3, paddle: 1, bricks: [] } }`],
    ['a page with a slider', `null`],
    ['Now Playing while a song is rated', `'rating'`],
    ['Now Playing while a place is looked for', `'scrubbing'`],
  ])('changes only the volume on %s', (_, kind) => {
    const got = open(`
      const kind = ${kind};
      if (kind === null) {
        show({ id: 'volumeLimit' });
        choose('Limit');
        if (screen().id !== 'tune') throw new Error('No slider, but ' + screen().id);
      } else if (typeof kind === 'string') {
        toSong();
        host.act(() => { ipod.queue[kind] = true; });
      } else {
        const { createGame } = await page.module('brick.js');
        show({ ...kind, game: createGame() });
      }
      const look = () => JSON.stringify({
        screen: { ...screen(), shown: 0 },
        limit: ipod.volumeLimit,
        ratings: [...ipod.ratings.values()],
        queue: ipod.queue && [ipod.queue.index, ipod.queue.scrubbing, ipod.queue.rating],
      });
      const before = { look: look(), volume: ipod.volume };
      volume(-1);
      return { before, after: { look: look(), volume: ipod.volume } };
    `);
    expect(got.after.volume).toBe(got.before.volume - 5);
    expect(got.after.look).toBe(got.before.look);
  });

  test('is shown on Now Playing, as when the wheel changes it', () => {
    const got = open(`
      toSong();
      ipod.lit = false;
      volume(1);
      return { bar: ipod.volumeBar, lit: ipod.lit, said: document.querySelector('.spoken').textContent };
    `);
    expect(got.bar).toBeGreaterThan(0);
    expect(got.lit).toBe(true);
    expect(got.said).toContain('volume 55');
  });

  test('is left alone by a locked player, as the wheel leaves it', () => {
    const got = open(`
      ipod.locked = true;
      volume(1);
      turn(1);
      tap('select');
      return { volume: ipod.volume, selected: screen().selected, pages: ipod.stack.length };
    `);
    expect(got).toEqual({ volume: 50, selected: 0, pages: 1 });
  });
});

describe('press', () => {
  test('holds the button down until it comes up, so that Next fast forwards', () => {
    const got = open(`
      toSong();
      const from = ipod.queue.seconds;
      press('next', true);
      const drawn = button('next').classList.contains('down');
      wait(3);
      const held = { index: ipod.queue.index, sought: ipod.queue.seconds - from };
      press('next', false);
      return {
        drawn,
        held,
        up: button('next').classList.contains('down'),
        after: ipod.queue.index,
        moves: sent('move').length,
      };
    `);
    expect(got.drawn).toBe(true);
    expect(got.held.index).toBe(1);
    expect(got.held.sought).toBeGreaterThan(5); // more than the 3 seconds that went by
    expect(got.up).toBe(false);
    expect(got.after).toBe(1); // a hold is no press
    expect(got.moves).toBe(1); // the place that was found
  });

  test.each(WHEELS)('down and up at once is a press, on model %s', (model) => {
    const got = open(
      `
      toSong();
      tap('next');
      const next = ipod.queue.index;
      tap('previous');
      return { next, previous: ipod.queue.index };
    `,
      model,
    );
    expect(got).toEqual({ next: 2, previous: 1 });
  });

  test('is let go when the app is left, without being pressed', () => {
    const got = open(`
      toSong();
      press('next', true);
      press('menu', true);
      hear('active', { active: false });
      const left = {
        held: Object.keys(ipod.held),
        drawn: ['next', 'menu'].filter((name) => button(name).classList.contains('down')),
        index: ipod.queue.index,
        page: screen().id,
      };
      // What the finger does later comes to nothing.
      press('next', false);
      press('menu', false);
      return { left, index: ipod.queue.index, page: screen().id };
    `);
    expect(got).toEqual({
      left: { held: [], drawn: [], index: 1, page: 'nowPlaying' },
      index: 1,
      page: 'nowPlaying',
    });
  });
});
