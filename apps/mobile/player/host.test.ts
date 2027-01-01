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
const out = join(mkdtempSync(join(tmpdir(), 'player-host-')), 'player.html');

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

type Options = {
  fromApp?: unknown;
  stored?: string;
  webView?: boolean;
  modules?: Record<string, string>;
};

/** Starts the built page, runs `body` with it as `page`, and returns what that returns. */
function open(body: string, options: Options = {}) {
  const ran = runNode(
    `
      const { harness, options } = JSON.parse(process.argv[1]);
      const { openPage } = await import(harness);
      const page = await openPage(options);
      const result = await (async () => { ${body} })();
      process.stdout.write(JSON.stringify(result ?? null));
    `,
    { harness, options: { ...options, out } },
  );
  expect(ran.stderr).toBe('');
  return JSON.parse(ran.stdout);
}

const ready = { v: 1, type: 'ready' };
/** What the screen says, sent from `ready` on. */
const said = (text: string) => ({ v: 1, type: 'said', text });
/** The main menu of a player that nothing is kept of. */
const atStart = said('Player, Playlists');
/** Said at each start of the software, after `ready`. */
const size = { v: 1, type: 'size', full: false };
const failed = (reason: string) => ({ v: 1, type: 'failed', reason });
/** The messages a page in a browser keeps. */
const POSTED = 'return globalThis.posted;';

/** Asks the player for another model, as its Simulator page does. */
const TURN_INTO_NANO_2 = `
  const before = globalThis.host;
  before.act(() => { before.ipod.simulator.request = { model: 'Nano 2' }; });
  await page.until(() => globalThis.host !== before);
`;

describe('globalThis.host', () => {
  test("is the run's player, in place of Spotify's start", () => {
    const got = open(`
      const { host } = globalThis;
      const screens = () => host.ipod.stack.length;
      const opened = [screens()];
      host.down('select');
      host.up('select');
      opened.push(screens());
      const selected = () => host.ipod.stack.at(-1).selected;
      const rows = [selected()];
      host.act(() => host.rotate(host.ipod, 200));
      rows.push(selected());
      return {
        parts: Object.keys(host).sort(),
        opened,
        rows,
        turnWheel: typeof host.turnWheel,
        title: host.kept.title,
      };
    `);
    expect(got.parts).toEqual([
      'act',
      'down',
      'drawNow',
      'finishDrawing',
      'ipod',
      'kept',
      'letGo',
      'rotate',
      'turnWheel',
      'up',
    ]);
    expect(got.opened).toEqual([1, 2]);
    expect(got.rows[1]).toBeGreaterThan(got.rows[0]);
    expect(got.turnWheel).toBe('function');
    expect(got.title).toBe('Music player');
  });

  test("is the new run's after a change of model, with one ready and one failed for it all", () => {
    const got = open(`
      const first = globalThis.host;
      const heard = globalThis.hear;
      ${TURN_INTO_NANO_2}
      const { host } = globalThis;
      host.down('select');
      host.up('select');
      return {
        ipod: host.ipod === first.ipod,
        kept: host.kept === first.kept,
        hear: globalThis.hear === heard,
        screens: host.ipod.stack.length,
        // The noises of the presses and the models' sounds are sound.test.ts's.
        posted: globalThis.posted.filter(({ type }) => !type.startsWith('noise')),
      };
    `);
    expect(got).toEqual({
      ipod: false,
      kept: true,
      hear: false,
      screens: 2,
      // The new run says its screen and its size again.
      posted: [
        ready,
        atStart,
        size,
        failed('graphics'),
        said('Player, Music'),
        size,
        said('Music, Playlists'),
      ],
    });
  });
});

describe('the page modules', () => {
  test("check messages with the app's own checker, its types stripped", () => {
    const got = open(`
      const { stripTypeScriptTypes } = await import('node:module');
      const { readFileSync } = await import('node:fs');
      process.emitWarning = () => {};
      const own = stripTypeScriptTypes(readFileSync(${JSON.stringify(
        join(root, 'packages', 'shared', 'src', 'bridge.ts'),
      )}, 'utf8'));
      return page.modules['bridge.js'] === own;
    `);
    expect(got).toBe(true);
  });

  test("are imported by the page's script", () => {
    const got = open(`
      return {
        script: document.querySelector('script[data-host]').textContent,
        names: Object.keys(page.modules),
      };
    `);
    expect(got.script).toContain("from './host.js';");
    expect(got.script).not.toContain('if (CLIENT_ID && !before) connectSpotify();');
    expect(got.names).toEqual(expect.arrayContaining(['bridge.js', 'host.js']));
  });
});

describe('the data from the app', () => {
  const CLASSES = `
    return {
      model: document.documentElement.className,
      stored: page.stored(),
      fromApp: globalThis.page.fromApp,
      posted: globalThis.posted,
    };
  `;
  const fromApp = (site: string | null) => ({
    library: { own: false, songs: [], recent: [], available: '1 GB' },
    site,
    saved: null,
    place: null,
    now: null,
  });

  test("puts the site's settings in place before the site's first script", () => {
    const site = '{"model":"nano4"}';
    const got = open(CLASSES, { fromApp: fromApp(site), stored: '{"model":5}' });
    expect(got.model).toBe('dock fifth sixth nano4'); // set by the script in the site's head
    expect(JSON.parse(got.stored).model).toBe('nano4');
    expect(got.fromApp).toEqual(fromApp(site));
    expect(got.posted[0]).toEqual(ready);
  });

  test("puts them in word for word, before anything of the site's reads them", () => {
    const site = '{ "model" : "nano4", "extra": "$& </p>" }';
    const got = open('return globalThis.atFirst;', {
      fromApp: JSON.stringify(fromApp(site)).replace(/</g, '\\u003c'),
      // The first of the site's modules that reads the settings.
      modules: {
        'press.js': `
          globalThis.atFirst = localStorage.getItem('ipod-1g');
          export const createPress = () => ({ push() {}, step: (goal) => goal });
        `,
      },
    });
    expect(got).toBe(site);
  });

  // What the web view kept is all there is until the app has stored a save.
  test("keeps the web view's own settings while the app stores none", () => {
    const got = open(CLASSES, { fromApp: fromApp(null), stored: '{"model":"nano4"}' });
    expect(got.model).toBe('dock fifth sixth nano4');
    expect(JSON.parse(got.stored).model).toBe('nano4');
    expect(got.fromApp).toEqual(fromApp(null));
    expect(got.posted[0]).toEqual(ready);
  });

  // What the app gives for a player.json that it can't read (src/page/saved.ts).
  test("puts a new player's settings over what the web view kept", () => {
    const got = open(CLASSES, { fromApp: fromApp('{}'), stored: '{"model":"nano4"}' });
    expect(got.model).toBe('');
    expect(JSON.parse(got.stored).model).not.toBe('nano4');
    expect(got.posted[0]).toEqual(ready);
  });

  test('is not needed: without it the page runs as the site does', () => {
    const got = open(CLASSES, { stored: '{"model":5}' });
    expect(got.model).toBe('dock fifth');
    expect(JSON.parse(got.stored).model).toBe(5);
    expect(got.fromApp).toBeNull();
    expect(got.posted[0]).toEqual(ready);
  });
});

describe('post', () => {
  test('keeps the messages in globalThis.posted in a browser', () => {
    const got = open(POSTED);
    expect(got).toEqual([ready, atStart, size, failed('graphics')]);
    for (const message of got) expect(readFromPage(JSON.stringify(message))).not.toBeNull();
  });

  test('sends them as text by ReactNativeWebView', () => {
    const got = open('return { sent: page.events, posted: globalThis.posted ?? null };', {
      webView: true,
    });
    expect(got.posted).toBeNull();
    expect(got.sent.map((text: string) => JSON.parse(text))).toEqual([
      ready,
      atStart,
      size,
      failed('graphics'),
    ]);
  });
});

describe('hear', () => {
  test('gives a message to its handler, and drops one that the checker refuses', () => {
    const got = open(`
      const { handlers } = await page.module('host.js');
      const taken = [];
      handlers.turn = (message) => taken.push(message);
      for (const message of [
        { v: 1, type: 'turn', rows: 2, more: 'left out' },
        { v: 2, type: 'turn', rows: 3 },
        { type: 'turn', rows: 4 },
        { v: 1, type: 'turn', rows: '5' },
        { v: 1, type: 'turn', rows: 6000 },
        { v: 1, type: 'spin', rows: 7 },
        { v: 1, type: 'toString' },
        '{"v":1,"type":"turn","rows":8}',
        null,
        undefined,
        { v: 1, type: 'volume', steps: 1 }, // nothing takes it yet
        { v: 1, type: 'turn', rows: -1 },
      ]) globalThis.hear(message);
      return taken;
    `);
    expect(got).toEqual([
      { type: 'turn', rows: 2 },
      { type: 'turn', rows: -1 },
    ]);
  });
});

/** In place of the site's body.js: graphics that draw, and say so. */
const GRAPHICS = `
  export const createBody = async () => ({
    draw: () => globalThis.events.push('drawn'),
    setScreen() {},
    repaint() {},
  });
  export const outOf = () => 0;
  export const pluggedAt = () => 0;
`;

describe('ready', () => {
  test('is sent once, when the software runs and before the model is drawn', () => {
    const got = open(
      `
        await page.until(() => page.events.includes('drawn'));
        return page.events;
      `,
      { webView: true, modules: { 'body.js': GRAPHICS } },
    );
    expect(JSON.parse(got[0])).toEqual(ready);
    const after = got.slice(1).filter((event: string) => event !== 'drawn');
    expect(after.map((text: string) => JSON.parse(text))).toEqual([atStart, size]);
  });
});

describe('failed', () => {
  const PRESS = 'export const createPress = () => ({ push() {}, step: (goal) => goal });';

  test("says 'graphics' where there are no 3D graphics, after ready", () => {
    expect(open(POSTED)).toEqual([ready, atStart, size, failed('graphics')]);
  });

  test("says 'script' when one of the site's modules fails", () => {
    const got = open(POSTED, {
      modules: { 'press.js': "export const createPress = () => {}; throw new Error('broken');" },
    });
    expect(got).toEqual([failed('script')]);
  });

  test("says 'script', and no ready, when the script fails on its way", () => {
    const got = open(POSTED, {
      modules: { 'press.js': "export const createPress = () => { throw new Error('broken'); };" },
    });
    // The graphics, asked for before the error, are still found to be missing.
    expect(got).toEqual([failed('graphics'), failed('script')]);
  });

  test("says 'script' when a module can't be read", () => {
    const got = open(POSTED, { modules: { 'press.js': 'export const createPress = (' } });
    expect(got).toEqual([failed('script')]);
  });

  test("says 'script' when what the app gave can't be read", () => {
    expect(open(POSTED, { fromApp: '{' })).toEqual([failed('script')]);
  });

  test('says it once for two errors at the start, and then no ready', () => {
    const got = open(POSTED, {
      modules: {
        // Errors that the script goes on after, as one in an event's listener.
        'press.js': `
          globalThis.dispatchEvent({ type: 'error' });
          globalThis.dispatchEvent({ type: 'error' });
          ${PRESS}
        `,
      },
    });
    expect(got).toEqual([failed('script'), size, failed('graphics')]);
  });

  test('says nothing of an error once the software runs', () => {
    const got = open(`
      globalThis.dispatchEvent({ type: 'error' });
      return globalThis.posted;
    `);
    expect(got).toEqual([ready, atStart, size, failed('graphics')]);
  });

  test("says 'script' where the site would load the page again", () => {
    const got = open(`
      globalThis.remake = () => { throw new Error('broken'); };
      const { host } = globalThis;
      host.act(() => { host.ipod.simulator.request = { model: 'Nano 2' }; });
      await page.until(() => globalThis.posted.some((message) => message.reason === 'script'));
      return { posted: globalThis.posted, reloads: page.reloads };
    `);
    expect(got).toEqual({
      posted: [ready, atStart, size, failed('graphics'), failed('script')],
      reloads: 0,
    });
  });

  test('has no text of the error', () => {
    const got = open(POSTED, {
      modules: { 'press.js': "throw new Error('file:///private/A song.mp3');" },
    });
    expect(got).toEqual([failed('script')]);
    expect(JSON.stringify(got)).not.toContain('song');
  });
});
