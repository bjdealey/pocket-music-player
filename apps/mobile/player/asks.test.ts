// What the player asks of the app, with the site's real modules as the built page has them: the row
// "Your Music", the size that fills the screen, and Copy Values. See spec/interfaces.md, "The
// bridge".
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MODELS } from '../../../generation.js';
import { readFromPage } from '../../../packages/shared/src/bridge';
import { runNode } from './testing/run-node';

jest.setTimeout(30_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;
const out = join(mkdtempSync(join(tmpdir(), 'player-asks-')), 'player.html');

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

/** What a run has to hand: the player, a way through its menus and what it has told the app. */
const PLAYER = `
  const { host } = globalThis;
  const { ipod } = host;
  const ip = await page.module('ipod.js');

  const press = (button) => {
    host.down(button);
    host.up(button);
  };
  const rows = () => ip.rowsOf(ipod);
  /** Moves to the row with this label, and presses Select. */
  const choose = (label) => {
    const index = rows().findIndex((row) => row.label === label);
    if (index < 0) throw new Error('no row ' + label);
    host.act(() => { ip.current(ipod).selected = index; });
    press('select');
  };
  /** To Settings, Simulator, as the listener goes there. */
  const simulator = () => {
    host.act(() => ipod.stack.push({ id: 'settings', selected: 0, top: 0 }));
    choose('Simulator');
  };
  const size = (value) => {
    choose('Size');
    choose(value);
  };

  const TYPES = ['size', 'yourMusic', 'copy'];
  let read = 0;
  /** What was asked of the app since the last look. */
  const asked = () => {
    const news = (globalThis.posted ?? []).slice(read).filter(({ type }) => TYPES.includes(type));
    read = globalThis.posted?.length ?? 0;
    return news.map(({ v, ...message }) => message);
  };
`;

/** Starts the built page, runs `body` with the player to hand, and returns what that returns. */
function run<T>(body: string, kept: object = {}): T {
  const stored = JSON.stringify({ model: 1, ...kept });
  const ran = runNode(
    `
      const { harness, options } = JSON.parse(process.argv[1]);
      const { openPage } = await import(harness);
      const page = await openPage(options);
      ${PLAYER}
      const result = await (async () => { ${body} })();
      process.stdout.write(JSON.stringify({ result, posted: globalThis.posted ?? [] }));
    `,
    { harness, options: { out, stored } },
  );
  expect(ran.stderr).toBe('');
  const { result, posted } = JSON.parse(ran.stdout) as { result: T; posted: unknown[] };
  // The app drops what its check refuses.
  for (const message of posted) expect(readFromPage(JSON.stringify(message))).not.toBeNull();
  return result;
}

type Message = { type: string; [key: string]: unknown };

const full = (value: boolean) => ({ type: 'size', full: value });
const YOUR_MUSIC = { type: 'yourMusic' };

describe('"Your Music" in Settings, Simulator', () => {
  test.each(MODELS)('is a row of model %s, and Select asks the app for it', (model) => {
    const got = run<{ rows: number; asked: Message[]; page: string }>(
      `
        asked();
        simulator();
        const found = rows().filter((row) => row.label === 'Your Music').length;
        choose('Your Music');
        return { rows: found, asked: asked(), page: ip.current(ipod).id };
      `,
      { model },
    );
    // The player stays where it is, under the app's screen.
    expect(got).toEqual({ rows: 1, asked: [YOUR_MUSIC], page: 'simulator' });
  });

  test('asks in Fill Screen too', () => {
    const got = run<Message[]>(
      `
        asked();
        simulator();
        choose('Your Music');
        return asked();
      `,
      { size: 'Fill Screen' },
    );
    expect(got).toEqual([YOUR_MUSIC]);
  });
});

describe('the size', () => {
  test.each([
    ['Fit Window', false],
    ['Large', false],
    ['Actual Size', false],
    ['Fill Screen', true],
  ])('is told at the start: %s', (size, fills) => {
    expect(run<Message[]>('return asked();', { size })).toEqual([full(fills)]);
  });

  test('is told at each change', () => {
    const got = run<Record<string, Message[]>>(`
      asked();
      simulator();
      size('Fill Screen');
      const filled = asked();
      size('Large');
      const large = asked();
      size('Fill Screen');
      const again = asked();
      size('Fit Window');
      return { filled, large, again, fit: asked() };
    `);
    expect(got).toEqual({
      filled: [full(true)],
      large: [full(false)],
      again: [full(true)],
      fit: [full(false)],
    });
  });

  // The app hides or shows its bar, and the web view's own size changes with it.
  test('is not told again when the window’s size changes, or a button is pressed', () => {
    const got = run<Message[]>(
      `
        asked();
        dispatchEvent({ type: 'resize' });
        press('menu');
        return asked();
      `,
      { size: 'Fill Screen' },
    );
    expect(got).toEqual([]);
  });

  test('fills the screen and leaves it without asking the web view to', () => {
    const got = run<{ calls: string[]; full: boolean[] }>(`
      const calls = [];
      document.documentElement.requestFullscreen = async () => { calls.push('request'); };
      document.exitFullscreen = async () => { calls.push('exit'); };
      const body = () => document.body.classList.contains('full');
      simulator();
      size('Fill Screen');
      const filled = body();
      document.fullscreenElement = document.documentElement;
      size('Fit Window');
      return { calls, full: [filled, body()] };
    `);
    expect(got).toEqual({ calls: [], full: [true, false] });
  });

  test('has no requestFullscreen or exitFullscreen in the page', () => {
    expect(readFileSync(out, 'utf8')).not.toMatch(/requestFullscreen|exitFullscreen/);
  });
});

describe('Copy Values', () => {
  test('sends the app the values as they are, and the row says "Copied"', () => {
    const got = run<{ asked: Message[]; value: string; values: object; written: string[] }>(`
      const written = [];
      navigator.clipboard = { writeText: async (text) => { written.push(text); } };
      const { tuning } = await page.module('tuning.js');
      tuning.countsPerRow = 7;
      asked();
      simulator();
      choose('Copy Values');
      const value = rows().find((row) => row.label === 'Copy Values').value;
      return { asked: asked(), value, values: tuning, written };
    `);
    expect(got.value).toBe('Copied');
    expect(got.asked).toEqual([{ type: 'copy', text: JSON.stringify(got.values, null, 2) }]);
    expect(got.values).toMatchObject({ countsPerRow: 7 });
    expect(got.written).toEqual([]);
  });

  test('has no navigator.clipboard in the page', () => {
    expect(readFileSync(out, 'utf8')).not.toContain('navigator.clipboard');
  });
});
