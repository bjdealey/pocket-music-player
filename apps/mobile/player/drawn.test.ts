// The built page, with the site's real modules, saying when the model's first drawing begins and ends
// (#169). The app turns this on in a preview build's text of the page (src/page/boot.ts): here it is
// turned on in the same way. Its canvases have WebGL, and keep a list of what is asked of them.
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFromPage } from '../../../packages/shared/src/bridge';
import { runNode } from './testing/run-node';

jest.setTimeout(60_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;
const folder = mkdtempSync(join(tmpdir(), 'player-drawn-'));
const asBuilt = join(folder, 'player.html');
const telling = join(folder, 'telling.html');

beforeAll(() => {
  const built = runNode(
    `
      const { script, root, out } = JSON.parse(process.argv[1]);
      const { default: build } = await import(script);
      build({ root, out });
    `,
    { script, root, out: asBuilt },
  );
  expect(built.stderr).toBe('');
  const page = readFileSync(asBuilt, 'utf8');
  writeFileSync(
    telling,
    page.replace('const TELLS_OF_DRAWING = false;', 'const TELLS_OF_DRAWING = true;'),
  );
});

/**
 * Starts the page, lets its frames pass, and gives what it sent and what was asked of WebGL. With
 * `ends`, it first waits for the page to say that the drawing ended: on a busy machine the frames
 * before that take longer than any fixed time.
 */
function open(out: string, { graphics = true, ends = false } = {}) {
  const ran = runNode(
    `
      const { harness, options, ends } = JSON.parse(process.argv[1]);
      const { openPage } = await import(harness);
      const page = await openPage(options);
      const ended = ({ type, done }) => type === 'firstDrawing' && done;
      if (ends) await page.until(() => globalThis.posted.some(ended), 30_000);
      const end = Date.now() + 500;
      await page.until(() => Date.now() > end);
      // A turn of the wheel has the model drawn again.
      globalThis.hear({ v: 1, type: 'turn', rows: 1 });
      const again = Date.now() + 300;
      await page.until(() => Date.now() > again);
      const order = page.graphics.filter((call) => /^webgl\\.(drawArrays|readPixels)$/.test(call));
      process.stdout.write(JSON.stringify({ posted: globalThis.posted, order }));
    `,
    { harness, options: { graphics, out }, ends },
  );
  expect(ran.stderr).toBe('');
  const got = JSON.parse(ran.stdout) as { posted: { type: string }[]; order: string[] };
  // The app drops what its check refuses.
  for (const message of got.posted) expect(readFromPage(JSON.stringify(message))).not.toBeNull();
  const drawing = got.posted.filter(({ type }) => type === 'firstDrawing');
  return { ...got, drawing, types: got.posted.map(({ type }) => type) };
}

describe('the page as it was built, which production has', () => {
  test('says nothing of its drawing and reads no pixel', () => {
    const { drawing, order, types } = open(asBuilt);
    expect(types).toContain('ready');
    expect(drawing).toEqual([]);
    expect(order).toContain('webgl.drawArrays');
    expect(order).not.toContain('webgl.readPixels');
  });
});

describe("the page of a preview build, told to say when it's drawn", () => {
  test("says once that the model's first drawing begins, before ready, and once that it ends", () => {
    const { drawing, types } = open(telling, { ends: true });
    expect(drawing).toEqual([
      { v: 1, type: 'firstDrawing', done: false },
      { v: 1, type: 'firstDrawing', done: true },
    ]);
    expect(types.indexOf('firstDrawing')).toBeLessThan(types.indexOf('ready'));
    expect(types.lastIndexOf('firstDrawing')).toBeGreaterThan(types.indexOf('ready'));
  });

  test('waits for all that the first drawing asked of WebGL, once', () => {
    const { order } = open(telling, { ends: true });
    const read = order.indexOf('webgl.readPixels');
    expect(order.slice(0, read)).toContain('webgl.drawArrays');
    expect(order.filter((call) => call === 'webgl.readPixels')).toHaveLength(1);
  });

  test('never says that the model is drawn without 3D graphics: it says that it has none', () => {
    const { drawing, posted } = open(telling, { graphics: false });
    expect(drawing).toEqual([{ v: 1, type: 'firstDrawing', done: false }]);
    expect(posted).toContainEqual({ v: 1, type: 'failed', reason: 'graphics' });
  });
});
