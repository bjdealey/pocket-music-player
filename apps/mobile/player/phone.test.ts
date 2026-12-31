// How the built page takes the phone's tilt and battery from the app, with the site's real modules: the
// model turns by `motion` as the site does by a deviceorientation event, and the screen shows `battery`.
// See spec/SPEC.md, R1.4 and R1.5.
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFromPage } from '../../../packages/shared/src/bridge';
import { runNode } from './testing/run-node';

jest.setTimeout(30_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;
const out = join(mkdtempSync(join(tmpdir(), 'player-phone-')), 'player.html');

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

/** In place of the site's body.js: graphics, so that there is a model to turn. */
const GRAPHICS = `
  export const createBody = async () => ({ draw() {}, setScreen() {}, repaint() {} });
  export const outOf = () => 0;
  export const pluggedAt = () => 0;
`;

/** What a run has to hand: the app's messages, how the model is turned and the Simulator page. */
const PLAYER = `
  let { host } = globalThis;
  let ip = await page.module('ipod.js');
  await page.until(() => document.querySelector('.stage').classList.contains('modelled'));

  const hear = (type, more) => globalThis.hear({ v: 1, type, ...more });
  /** The phone held this way, \`at\` milliseconds into the sensor's clock. */
  const held = (at, beta = 40, gamma = 0) => hear('motion', { alpha: 10, beta, gamma, at });
  const turned = () => {
    const { style } = document.querySelector('.ipod');
    return {
      yaw: parseFloat(style.getPropertyValue('--yaw')),
      pitch: parseFloat(style.getPropertyValue('--pitch')),
    };
  };
  const onSimulator = () =>
    host.act(() => host.ipod.stack.push({ id: 'simulator', selected: 0, top: 0 }));
  /** What the Simulator page says of Tilt, or null when it has no such row. */
  const tiltRow = () => {
    onSimulator();
    const row = ip.rowsOf(host.ipod).find(({ label }) => label === 'Tilt');
    host.act(() => host.ipod.stack.pop());
    return row?.value ?? null;
  };
  const pressTilt = () => {
    onSimulator();
    const at = ip.rowsOf(host.ipod).findIndex(({ label }) => label === 'Tilt');
    host.act(() => { ip.current(host.ipod).selected = at; });
    host.down('select');
    host.up('select');
  };
  const sent = (type) => (globalThis.posted ?? []).filter((message) => message.type === type);
`;

type Options = { stored?: string; reducedMotion?: boolean };

/** Starts the built page, runs `body` with it, and returns what that returns. */
function open(body: string, options: Options = {}) {
  const ran = runNode(
    `
      const { harness, options } = JSON.parse(process.argv[1]);
      const { openPage } = await import(harness);
      const page = await openPage(options);
      const result = await (async () => { ${PLAYER} ${body} })();
      process.stdout.write(JSON.stringify(result ?? null));
    `,
    { harness, options: { ...options, out, modules: { 'body.js': GRAPHICS } } },
  );
  expect(ran.stderr).toBe('');
  return JSON.parse(ran.stdout);
}

const SQUARE = { yaw: 0, pitch: 0 };

describe('the built page', () => {
  test.each(['deviceorientation', 'DeviceOrientationEvent', 'requestPermission', 'getBattery'])(
    'has no %s left in its script',
    (name) => {
      const html = readFileSync(out, 'utf8');
      const [, siteScript = ''] = /<script type="text\/plain" data-host>([\s\S]*?)<\/script>/.exec(
        html,
      ) as RegExpExecArray;
      expect(siteScript).toContain('createTilt'); // the site's script, not an empty match
      expect(siteScript).not.toContain(name);
    },
  );
});

describe('motion', () => {
  test('turns the model as the site does by an event of those angles, at that time', () => {
    const got = open(`
      const { createTilt } = await page.module('tilt.js');
      const tilting = createTilt();
      const angles = [[1000, 40, 0], [1100, 48, 0], [1200, 48, 9]];
      const expected = [];
      const actual = [];
      for (const [at, beta, gamma] of angles) {
        expected.push(tilting.follow({ alpha: 10, beta, gamma, timeStamp: at }, 0));
        held(at, beta, gamma);
        actual.push(turned());
      }
      return { expected, actual };
    `);
    expect(got.actual[0]).toEqual(SQUARE);
    expect(Math.abs(got.actual[2].yaw)).toBeGreaterThan(1);
    expect(Math.abs(got.actual[2].pitch)).toBeGreaterThan(1);
    got.expected.forEach(({ yaw, pitch }: typeof SQUARE, n: number) => {
      expect(got.actual[n].yaw).toBeCloseTo(yaw, 6);
      expect(got.actual[n].pitch).toBeCloseTo(pitch, 6);
    });
  });

  test('takes its time from `at`, not from when it came', () => {
    const got = open(`
      held(1000, 40);
      held(2000, 48); // a second later, which the site takes for a new start
      return turned();
    `);
    expect(got).toEqual(SQUARE);
  });

  test('turns the model that the player became', () => {
    const got = open(`
      held(1000, 40);
      const before = host;
      before.act(() => { before.ipod.simulator.request = { model: 'Nano 2' }; });
      await page.until(() => globalThis.host !== before);
      host = globalThis.host;
      ip = await page.module('ipod.js');
      await page.until(() => document.querySelector('.stage').classList.contains('modelled'));
      held(5000, 40);
      held(5100, 48);
      return { turned: turned(), tilt: tiltRow() };
    `);
    expect(got.turned.pitch).not.toBe(0);
    expect(got.tilt).toBe('On');
  });

  // The app then sends no more, so the page can't wait for a reading to square the model.
  test('that turned the model is undone once the system asks for less motion', () => {
    const got = open(`
      held(1000, 40);
      held(1100, 48);
      const tilted = turned();
      globalThis.matchMedia = () => ({ matches: true });
      host.act();
      return { tilted, turned: turned() };
    `);
    expect(got.tilted.pitch).not.toBe(0);
    expect(got.turned).toEqual(SQUARE);
  });

  test('turns nothing where the system asks for less motion, and there is no Tilt', () => {
    const got = open(
      `
        held(1000, 40);
        held(1100, 48);
        return { turned: turned(), tilt: tiltRow() };
      `,
      { reducedMotion: true },
    );
    expect(got).toEqual({ turned: SQUARE, tilt: null });
  });
});

describe('Tilt, on the Simulator page', () => {
  test('is there once the phone has told of its tilt, and not on a phone without the sensor', () => {
    const got = open(`
      const before = tiltRow();
      held(1000);
      return { before, after: tiltRow() };
    `);
    expect(got).toEqual({ before: null, after: 'On' });
  });

  test('turned off, puts the model square again and is told to the app to keep', () => {
    const got = open(`
      held(1000, 40);
      held(1100, 48);
      const tilted = turned();
      pressTilt(); // the app may stop sending before it has another reading
      const row = tiltRow();
      await page.until(() => sent('save').length);
      return { tilted, turned: turned(), row, save: sent('save').at(-1) };
    `);
    expect(got.tilted.pitch).not.toBe(0);
    expect(got.turned).toEqual(SQUARE);
    expect(got.row).toBe('Off');
    expect(JSON.parse(got.save.site).tilt).toBe(false);
    expect(readFromPage(JSON.stringify(got.save))).not.toBeNull();
  });

  test('stays off for readings that are still on their way', () => {
    const got = open(`
      held(1000, 40);
      pressTilt();
      held(1100, 48);
      return turned();
    `);
    expect(got).toEqual(SQUARE);
  });

  test('that was left off is there as Off, and the app is told before it starts to send', () => {
    const got = open(
      `
        const types = globalThis.posted.map(({ type }) => type);
        return { row: tiltRow(), types, save: sent('save')[0] };
      `,
      { stored: '{"tilt":false}' },
    );
    expect(got.row).toBe('Off');
    expect(got.types.slice(0, 2)).toEqual(['save', 'ready']);
    expect(JSON.parse(got.save.site).tilt).toBe(false);
  });

  test('that is on says nothing to the app at the start', () => {
    const got = open(`return globalThis.posted.map(({ type }) => type);`, {
      stored: '{"tilt":true}',
    });
    expect(got).not.toContain('save');
  });
});

describe('battery', () => {
  test("is the one the screen shows, and stays the player's in another model", () => {
    const got = open(`
      const first = { ...host.ipod.battery };
      hear('battery', { level: 0.25, charging: true });
      const heard = { ...host.ipod.battery };
      const before = host;
      before.act(() => { before.ipod.simulator.request = { model: 'Nano 2' }; });
      await page.until(() => globalThis.host !== before);
      host = globalThis.host;
      const kept = { ...host.ipod.battery };
      hear('battery', { level: 0.75, charging: false });
      return { first, heard, kept, then: { ...host.ipod.battery } };
    `);
    expect(got).toEqual({
      first: { level: 1, charging: false }, // the site's, until the app says
      heard: { level: 0.25, charging: true },
      kept: { level: 0.25, charging: true },
      then: { level: 0.75, charging: false },
    });
  });
});
