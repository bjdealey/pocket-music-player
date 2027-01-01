// The built page, with the site's real modules, told by the app to stop drawing and to start again
// (#163). Its canvases here have WebGL, and keep a list of what is asked of them.
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFromPage } from '../../../packages/shared/src/bridge';
import { runNode } from './testing/run-node';

jest.setTimeout(60_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;
const out = join(mkdtempSync(join(tmpdir(), 'player-still-')), 'player.html');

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

/** What a run has to hand. */
const PLAYER = `
  const hear = (type, more) => globalThis.hear({ v: 1, type, ...more });
  const stop = () => hear('drawing', { on: false });
  const start = () => hear('drawing', { on: true });
  const press = (button) => {
    for (const down of [true, false]) hear('press', { button, down });
  };
  const types = () => globalThis.posted.map(({ type }) => type);
  /** From the main menu to the first song, which plays. */
  const playSong = () => {
    hear('turn', { rows: 2 });
    press('select');
    press('select');
  };
  /** Time for the player's clock, and for all that it has asked to be drawn. */
  const pass = async (ms) => {
    const end = Date.now() + ms;
    await page.until(() => Date.now() > end);
  };
  const lcd = () => Buffer.from(document.querySelector('#lcd').pixels).toString('base64');
  const drawnSince = (at) => page.graphics.slice(at);
`;

/** Starts the built page, runs `body` with it as `page`, and returns what that returns. */
function open(body: string, { graphics = true, warnings = [] as string[] } = {}) {
  const ran = runNode(
    `
      const { harness, options } = JSON.parse(process.argv[1]);
      const { openPage } = await import(harness);
      const page = await openPage(options);
      ${PLAYER}
      const result = await (async () => { ${body} })();
      process.stdout.write(JSON.stringify({ result, posted: globalThis.posted, warnings: page.warnings }));
    `,
    { harness, options: { graphics, out } },
  );
  expect(ran.stderr).toBe('');
  const got = JSON.parse(ran.stdout);
  const { result, posted } = got;
  expect(got.warnings).toEqual(warnings);
  // The app drops what its check refuses.
  for (const message of posted) expect(readFromPage(JSON.stringify(message))).not.toBeNull();
  return result;
}

describe('the page told to stop drawing', () => {
  test('draws with WebGL and on its canvases until then', () => {
    const got = open(`
      await pass(300);
      return [...new Set(page.graphics)];
    `);
    expect(got).toEqual(expect.arrayContaining(['webgl.drawArrays', '2d.putImageData']));
  });

  test('waits for what it has asked of WebGL, and only then answers', () => {
    const got = open(`
      await pass(300);
      const at = page.graphics.length;
      const post = globalThis.page.post;
      globalThis.page.post = (message) => {
        if (message.type === 'drawingStopped') page.graphics.push('answered');
        post(message);
      };
      stop();
      return { drawn: drawnSince(at), answers: types().filter((type) => type === 'drawingStopped') };
    `);
    expect(got).toEqual({ drawn: ['webgl.readPixels', 'answered'], answers: ['drawingStopped'] });
  });

  test('draws nothing more, whatever the app sends', () => {
    const got = open(`
      await pass(300);
      stop();
      const at = page.graphics.length;
      press('select');
      press('select');
      hear('turn', { rows: 2 });
      hear('volume', { steps: 1 });
      hear('motion', { alpha: 1, beta: 20, gamma: 30, at: 1000 });
      hear('motion', { alpha: 2, beta: 40, gamma: 10, at: 1500 });
      hear('battery', { level: 0.1, charging: false });
      press('menu');
      playSong();
      await pass(800);
      return { drawn: drawnSince(at), hidden: document.documentElement.style.visibility };
    `);
    expect(got).toEqual({ drawn: [], hidden: 'hidden' });
  });

  test('goes on with the music, its messages and what it keeps', () => {
    const got = open(`
      stop();
      const at = globalThis.posted.length;
      playSong();
      await page.until(() => types().includes('save'), 10_000);
      return globalThis.posted.slice(at).map(({ type }) => type);
    `);
    expect(got).toEqual(expect.arrayContaining(['play', 'said', 'save']));
  });

  test('answers while it waits to hear where the music is', () => {
    const got = open(`
      playSong();
      hear('active', { active: false });
      hear('active', { active: true });
      const away = globalThis.page.away;
      stop();
      return { away, last: types().at(-1) };
    `);
    expect(got).toEqual({ away: 'waiting', last: 'drawingStopped' });
  });

  test('answers without 3D graphics too', () => {
    const got = open(
      `
        stop();
        return types().at(-1);
      `,
      { graphics: false, warnings: ['3D model not shown: WebGL is not available'] },
    );
    expect(got).toBe('drawingStopped');
  });

  test('paints no cover of the invented songs until it draws again', () => {
    const got = open(`
      stop();
      const at = page.graphics.length;
      await pass(1500);
      const meanwhile = { drawn: drawnSince(at), sent: types().includes('invented') };
      start();
      await page.until(() => types().includes('invented'), 40_000);
      return meanwhile;
    `);
    expect(got).toEqual({ drawn: [], sent: false });
  });
});

describe('the page told to draw again', () => {
  test('draws at once what is true by then, not the picture from before', () => {
    // The picture of the menu two rows further down, once the screen has come to rest.
    const further = open(`
      await pass(600);
      const before = lcd();
      hear('turn', { rows: 2 });
      await pass(1500);
      return { before, after: lcd() };
    `);
    const got = open(`
      await pass(600);
      stop();
      const before = lcd();
      hear('turn', { rows: 2 });
      await pass(600);
      const meanwhile = lcd();
      const at = page.graphics.length;
      start();
      return {
        before,
        meanwhile,
        after: lcd(),
        drawn: [...new Set(drawnSince(at))],
        hidden: document.documentElement.style.visibility,
      };
    `);
    expect(further.after).not.toBe(further.before);
    expect(got.before).toBe(further.before);
    expect(got.meanwhile).toBe(further.before);
    expect(got.after).toBe(further.after);
    expect(got.drawn).toEqual(
      expect.arrayContaining(['2d.putImageData', 'webgl.texImage2D', 'webgl.drawArrays']),
    );
    expect(got.hidden).toBe('');
  });

  test('does nothing if it never stopped', () => {
    const got = open(`
      await pass(300);
      const at = page.graphics.length;
      start();
      return drawnSince(at);
    `);
    expect(got).toEqual([]);
  });
});
