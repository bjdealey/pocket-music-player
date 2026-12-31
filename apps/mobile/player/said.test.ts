// How the built page tells the app what the player's screen says, for a screen reader, with the site's
// real modules: each change of the text that the site gives its own screen readers. See spec/SPEC.md,
// R7.1.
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
const out = join(mkdtempSync(join(tmpdir(), 'player-said-')), 'player.html');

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

/** What a run has to hand: the app's messages, the player and what its screen says. */
const PLAYER = `
  const { host } = globalThis;
  const ip = await page.module('ipod.js');
  const hear = (type, more) => globalThis.hear({ v: 1, type, ...more });
  const tap = (button) => {
    hear('press', { button, down: true });
    hear('press', { button, down: false });
  };
  const turn = (rows) => hear('turn', { rows });
  /** Turns to the row with this label and presses Select. */
  const choose = (label) => {
    const rows = ip.rowsOf(host.ipod).map((row) => row.label);
    const by = rows.indexOf(label) - ip.current(host.ipod).selected;
    for (let row = 0; row < Math.abs(by); row += 1) turn(Math.sign(by));
    tap('select');
  };
  const status = () => document.querySelector('.spoken').textContent;
  const said = () =>
    (globalThis.posted ?? []).filter(({ type }) => type === 'said').map(({ text }) => text);
`;

/** Starts the built page of a model 5, runs `body` with the player, and returns what that returns. */
function open(body: string) {
  const ran = runNode(
    `
      const { harness, options } = JSON.parse(process.argv[1]);
      const { openPage } = await import(harness);
      const page = await openPage(options);
      ${PLAYER}
      const result = await (async () => { ${body} })();
      process.stdout.write(JSON.stringify({ result, posted: globalThis.posted }));
    `,
    { harness, options: { out, stored: JSON.stringify({ model: 5 }) } },
  );
  expect(ran.stderr).toBe('');
  const { result, posted } = JSON.parse(ran.stdout);
  // The app drops what its check refuses.
  for (const message of posted) expect(readFromPage(JSON.stringify(message))).not.toBeNull();
  return result;
}

describe('said', () => {
  test('is sent at the start, after ready, with what the screen says', () => {
    const got = open(`
      const types = globalThis.posted.map(({ type }) => type);
      return { said: said(), status: status(), ready: types.indexOf('ready'), first: types.indexOf('said') };
    `);
    expect(got.status).not.toBe('');
    expect(got.said.at(-1)).toBe(got.status);
    expect(got.ready).toBeGreaterThanOrEqual(0);
    expect(got.first).toBeGreaterThan(got.ready);
  });

  test('is sent on each change of the text, with the same text', () => {
    const got = open(`
      const steps = [];
      const step = (act) => {
        const before = said().length;
        act();
        steps.push({ sent: said().slice(before), status: status() });
      };
      step(() => turn(1));
      step(() => turn(-1));
      step(() => tap('select'));
      return steps;
    `);
    for (const { sent, status } of got) expect(sent).toEqual([status]);
    expect(new Set(got.map(({ status }: { status: string }) => status)).size).toBe(3);
  });

  test('is not sent again while the text stays', () => {
    const got = open(`
      const before = said().length;
      host.act();
      turn(-1); // the first row stays
      host.act();
      return said().length - before;
    `);
    expect(got).toBe(0);
  });

  test('names the song that plays, and whether it is paused', () => {
    const got = open(`
      choose('Music');
      choose('Browse');
      choose('Songs');
      tap('select'); // the first of all songs
      const playing = said().at(-1);
      tap('play');
      return { playing, paused: said().at(-1) };
    `);
    expect(got.playing).toMatch(/^Now Playing, .+, .+, playing/);
    expect(got.paused).toMatch(/^Now Playing, .+, .+, paused/);
  });
});
