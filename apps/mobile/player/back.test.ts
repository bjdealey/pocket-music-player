// What Android's Back does in the built page, with the site's real modules: the app sends it as a
// press of Menu that says so (spec/SPEC.md, R1.8).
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
const out = join(mkdtempSync(join(tmpdir(), 'player-back-')), 'player.html');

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

/** A wheel that turns, a touch wheel with touch buttons, a click wheel, and a nano's own screens. */
const MODELS = [1, 3, 5, 'Nano 5'];

/** What a run has to hand: the app's messages and the player. */
const PLAYER = `
  const { host } = globalThis;
  const { ipod } = host;
  const ip = await page.module('ipod.js');

  const press = (button, more) => {
    for (const down of [true, false]) globalThis.hear({ v: 1, type: 'press', button, down, ...more });
  };
  const back = () => press('menu', { back: true });
  const screen = () => ip.current(ipod).id;
  const depth = () => ipod.stack.length;
  /** What one step sends the app, its noises by name. */
  const sends = (step) => {
    const before = (globalThis.posted ??= []).length;
    step();
    return globalThis.posted
      .slice(before)
      .map(({ type, name }) => (type === 'noise' ? name : type))
      .filter((type) => ['atHome', 'menuDown', 'menuUp'].includes(type));
  };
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

describe('Back', () => {
  test.each(MODELS)('goes one page up, as Menu does, on model %s', (model) => {
    const got = open(
      `
      press('select');
      press('select');
      const depths = [depth()];
      const sent = sends(back);
      depths.push(depth());
      return { depths, sent };
    `,
      model,
    );
    expect(got.depths).toEqual([3, 2]);
    // The app takes the noise as the page's answer.
    expect(got.sent).toContain('menuDown');
    expect(got.sent).not.toContain('atHome');
  });

  test.each(MODELS)('on the main menu of model %s says atHome in place of the press', (model) => {
    const got = open(
      `
      const main = screen();
      const sent = sends(back);
      return { main, after: screen(), depth: depth(), held: Object.keys(ipod.held), sent };
    `,
      model,
    );
    expect(got).toEqual({ main: 'main', after: 'main', depth: 1, held: [], sent: ['atHome'] });
  });

  test('is at home once it has come back to the main menu', () => {
    const got = open(`
      press('select');
      const first = sends(back);
      return { first, second: sends(back) };
    `);
    expect(got.first).not.toContain('atHome');
    expect(got.second).toEqual(['atHome']);
  });

  test('says atHome with Hold on too', () => {
    const got = open(`
      host.act(() => ip.setLocked(ipod, true));
      return sends(back);
    `);
    expect(got).toEqual(['atHome']);
  });

  test('with Hold on away from the main menu moves nothing, as Menu, and is answered', () => {
    const got = open(`
      press('select');
      host.act(() => ip.setLocked(ipod, true));
      const sent = sends(back);
      return { depth: depth(), sent };
    `);
    expect(got.depth).toBe(2);
    expect(got.sent).toContain('menuDown');
    expect(got.sent).not.toContain('atHome');
  });

  test('turns on a player that is off, as Menu does', () => {
    const got = open(`
      ipod.on = false;
      const sent = sends(back);
      return { on: ipod.on, sent };
    `);
    expect(got.on).toBe(true);
    expect(got.sent).not.toContain('atHome');
  });

  test('silences an alarm on the main menu, as Menu does, but leaves with Hold on', () => {
    const got = open(`
      ipod.ringing = 30;
      const sent = sends(back);
      const ringing = ipod.ringing;
      ipod.ringing = 30;
      host.act(() => ip.setLocked(ipod, true));
      return { sent, ringing, held: sends(back) };
    `);
    expect(got.sent).not.toContain('atHome');
    expect(got.ringing).toBe(0);
    expect(got.held).toEqual(['atHome']);
  });

  test('pulls out the cable that keeps the buttons dead, as Menu does', () => {
    const got = open(`
      host.act(() => ip.setCable(ipod, true));
      const before = Boolean(ip.cableMessage(ipod));
      const sent = sends(back);
      return { before, after: Boolean(ip.cableMessage(ipod)), sent };
    `);
    expect(got.before).toBe(true);
    expect(got.after).toBe(false);
    expect(got.sent).not.toContain('atHome');
  });
});

describe('the Menu button that is not Back', () => {
  test('is pressed on the main menu as before, and says nothing of home', () => {
    const got = open(`
      return sends(() => press('menu'));
    `);
    expect(got).toContain('menuDown');
    expect(got).not.toContain('atHome');
  });
});
