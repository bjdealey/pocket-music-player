// What the page tells the app about the noises of the case, with the site's real modules as the built
// page has them: the sounds of the model shown, and which noise is due, heard and felt. The page plays
// nothing itself. See spec/SPEC.md, R2, and spec/interfaces.md, "The bridge".
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type FromPage, type NoiseName, readFromPage } from '../../../packages/shared/src/bridge';
import { runNode } from './testing/run-node';

jest.setTimeout(60_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;
const out = join(mkdtempSync(join(tmpdir(), 'player-sound-')), 'player.html');

/** The site's models, as its generation.js has them. */
const MODELS = [
  ...[1, 2, 3, 'mini', 4, 'photo', 'mini2', 'nano'],
  ...[5, 'nano2', 6, 'nano3', 'nano4', 7, 'nano5'],
];
const BUTTONS = ['menu', 'next', 'play', 'previous', 'select'];
const BUTTON_NOISES = BUTTONS.flatMap((name) => [`${name}Down`, `${name}Up`]);
const OTHER_NOISES = ['click', 'hold', 'cableIn', 'cableOut', 'earphonesIn', 'earphonesOut'];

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

/** What a run has to hand: the player, the noises' messages and a clock that only the test moves. */
const PLAYER = `
  let { host } = globalThis;
  const posted = () => globalThis.posted ?? [];
  const sounds = () => posted().filter(({ type }) => type === 'noises');
  /** Waits until this many sets of sounds were sent. */
  const sent = (count) => page.until(() => sounds().length >= count, 30_000);

  let read = 0;
  /** The noises since the last call, without the version and type. */
  const told = () => {
    const news = posted().slice(read).filter(({ type }) => type === 'noise');
    read = posted().length;
    return news.map(({ name, heard, felt }) => ({ name, heard, felt }));
  };

  let time = Math.ceil(performance.now()) + 1000;
  performance.now = () => time;
  /** Lets this many milliseconds go by. */
  const pass = (ms) => { time += ms; };

  const press = (button) => {
    pass(100);
    host.down(button);
    host.up(button);
  };
  /** Turns the wheel far enough for one click. */
  const turn = (ms = 100) => {
    pass(ms);
    host.act(() => host.rotate(host.ipod, 200));
  };
  const clickerOff = () => { host.ipod.settings.clicker = 'Off'; };

  /** Asks the player for another model, as its Simulator page does. */
  const turnInto = async (model) => {
    const before = host;
    const count = sounds().length;
    before.act(() => { before.ipod.simulator.request = { model }; });
    await sent(count + 1);
    host = globalThis.host;
  };
`;

type Noise = { name: string; heard: boolean; felt: boolean };
type Sounds = Extract<FromPage, { type: 'noises' }>;

/** Starts the built page with a model, runs `body` with it, and returns what that returns. */
function run<T>(body: string, model: number | string = 5): T {
  const ran = runNode(
    `
      const { harness, options } = JSON.parse(process.argv[1]);
      const { openPage } = await import(harness);
      const page = await openPage(options);
      ${PLAYER}
      const result = await (async () => { ${body} })();
      process.stdout.write(JSON.stringify({ result, posted: posted() }));
    `,
    { harness, options: { out, stored: JSON.stringify({ model }) } },
  );
  expect(ran.stderr).toBe('');
  const { result, posted } = JSON.parse(ran.stdout) as { result: T; posted: unknown[] };
  // The app drops what its check refuses.
  for (const message of posted) expect(readFromPage(JSON.stringify(message))).not.toBeNull();
  return result;
}

const felt = (name: string, heard = true) => ({ name, heard, felt: true });
const heard = (name: string) => ({ name, heard: true, felt: false });

/** What a WAV file says of itself, and its samples. */
function readWav(base64: string) {
  const bytes = Buffer.from(base64, 'base64');
  const text = (from: number) => bytes.toString('latin1', from, from + 4);
  return {
    header: {
      riff: text(0),
      size: bytes.readUInt32LE(4) - (bytes.length - 8),
      wave: text(8),
      fmt: text(12),
      fmtSize: bytes.readUInt32LE(16),
      pcm: bytes.readUInt16LE(20),
      channels: bytes.readUInt16LE(22),
      rate: bytes.readUInt32LE(24),
      byteRate: bytes.readUInt32LE(28),
      block: bytes.readUInt16LE(32),
      bits: bytes.readUInt16LE(34),
      data: text(36),
      dataSize: bytes.readUInt32LE(40) - (bytes.length - 44),
    },
    samples: Array.from({ length: (bytes.length - 44) / 2 }, (_, i) =>
      bytes.readInt16LE(44 + i * 2),
    ),
  };
}

const HEADER = {
  riff: 'RIFF',
  size: 0,
  wave: 'WAVE',
  fmt: 'fmt ',
  fmtSize: 16,
  pcm: 1,
  channels: 1,
  rate: 44_100,
  byteRate: 88_200,
  block: 2,
  bits: 16,
  data: 'data',
  dataSize: 0,
};

describe('createSound', () => {
  test("has the site's four functions, plays nothing and waits for no song", () => {
    const got = run<{ made: string[]; loading: unknown }>(`
      const { sound } = host.kept;
      sound.unlock();
      const loading = sound.update({ song: undefined, seconds: 0, audible: true, volume: 50, clicks: 0 });
      return { made: Object.keys(sound).sort(), loading };
    `);
    // A sound of the page's own would not start: there is no AudioContext here.
    expect(got).toEqual({ made: ['changeCase', 'touch', 'unlock', 'update'], loading: false });
  });
});

describe('the sounds of the model shown', () => {
  test('are sent at the start, as the site makes them, in WAV files of 44,100 Hz', () => {
    const got = run<{ sounds: Sounds[]; site: [string, number[]][] }>(`
      await sent(1);
      const { noisesOf, samplesOf } = await page.module('noises.js');
      const site = Object.entries(noisesOf(5)).map(([name, parts]) => [
        name,
        Array.from(samplesOf(parts, 44100), (sample) => Math.round(sample * 32767)),
      ]);
      return { sounds: sounds(), site };
    `);
    expect(got.sounds).toHaveLength(1);
    const [{ model, wavs }] = got.sounds as [Sounds];
    expect(model).toBe('5');
    expect(Object.keys(wavs).sort()).toEqual([...OTHER_NOISES, ...BUTTON_NOISES].sort());
    for (const [name, samples] of got.site) {
      const wav = readWav(wavs[name as NoiseName] as string);
      expect(wav.header).toEqual(HEADER);
      expect(wav.samples).toEqual(samples);
    }
  });

  // The sixth turns into the seventh as the page runs, the Nano 2 needs the page's modules anew.
  test.each([
    [6, '7th Generation', '7'],
    [5, 'Nano 2', 'nano2'],
  ])('are sent again when model %s turns into the %s', (model, chosen, name) => {
    const got = run<{ models: string[]; differ: boolean; after: Noise[] }>(
      `
        await sent(1);
        await turnInto('${chosen}');
        told();
        turn();
        return {
          models: sounds().map(({ model }) => model),
          differ: sounds()[0].wavs.click !== sounds()[1].wavs.click,
          after: told(),
        };
      `,
      model,
    );
    expect(got.models).toEqual([String(model), name]);
    // The sixth and seventh click alike.
    expect(got.differ).toBe(name === 'nano2');
    expect(got.after).toEqual([felt('click')]);
  });
});

describe('noise', () => {
  test('of a press is sent as the button goes down and comes up, and felt once', () => {
    const got = run<Noise[]>(`
      press('menu');
      return told();
    `);
    // The button's own noise, the clicker's click for it, and the button coming up.
    expect(got).toEqual([felt('menuDown'), heard('click'), heard('menuUp')]);
  });

  test('of a click of the wheel is heard and felt', () => {
    const got = run<Noise[]>(`
      told();
      turn();
      turn();
      return told();
    `);
    expect(got).toEqual([felt('click'), felt('click')]);
  });

  test('of a click of the wheel with the Clicker off is felt and not heard', () => {
    const got = run<{ wheel: Noise[]; button: Noise[] }>(`
      clickerOff();
      told();
      turn();
      const wheel = told();
      press('select');
      return { wheel, button: told() };
    `);
    expect(got.wheel).toEqual([felt('click', false)]);
    expect(got.button).toEqual([felt('selectDown'), heard('selectUp')]);
  });

  test('of clicks that come quicker than 20 a second is left out for some', () => {
    const got = run<{ slow: number; quick: number; off: number }>(`
      told();
      for (let i = 0; i < 20; i++) turn(50);
      const slow = told().length;
      pass(1000);
      for (let i = 0; i < 40; i++) turn(25);
      const quick = told().length;
      clickerOff();
      pass(1000);
      for (let i = 0; i < 40; i++) turn(25);
      return { slow, quick, off: told().length };
    `);
    expect(got).toEqual({ slow: 20, quick: 20, off: 20 });
  });

  test("of the alarm clock's beeps is heard and not felt", () => {
    const got = run<Noise[]>(`
      told();
      host.ipod.ringing = 2;
      for (let i = 0; i < 8; i++) {
        pass(250);
        host.act();
      }
      return told();
    `);
    expect(got.length).toBeGreaterThan(0);
    for (const noise of got) expect(noise).toEqual(heard('click'));
  });

  test('of a part is sent only when it has moved', () => {
    const got = run<Noise[]>(`
      const { sound } = host.kept;
      told();
      for (const part of ['hold', 'cable', 'earphones']) {
        sound.touch(part, false);
        sound.touch(part, true);
        sound.touch(part, true);
        sound.touch(part, false);
      }
      return told();
    `);
    expect(got.map(({ name }) => name)).toEqual([
      'hold',
      'hold',
      'cableIn',
      'cableOut',
      'earphonesIn',
      'earphonesOut',
    ]);
    for (const noise of got) expect(noise).toEqual(heard(noise.name));
  });

  test('of the cable is sent as it arrives in its port and as it leaves', () => {
    const got = run<Noise[]>(`
      const { setCable } = await page.module('ipod.js');
      const names = () => posted().filter(({ type }) => type === 'noise').map(({ name }) => name);
      told();
      // The plug takes a while on its way, which goes by the clock.
      const until = (name) => page.until(() => (pass(10), names().includes(name)));
      host.act(() => setCable(host.ipod, true));
      await until('cableIn');
      host.act(() => setCable(host.ipod, false));
      await until('cableOut');
      return told();
    `);
    expect(got).toEqual([heard('cableIn'), heard('cableOut')]);
  });

  test('that comes while the app is away is dropped, not played later', () => {
    const got = run<Noise[]>(`
      host.down('menu');
      told();
      globalThis.hear({ v: 1, type: 'active', active: false });
      host.up('menu');
      globalThis.hear({ v: 1, type: 'active', active: true });
      return told();
    `);
    expect(got).toEqual([]);
  });
});

describe('every model', () => {
  test.each(MODELS)('sends what the app takes: model %s', (model) => {
    const got = run<{ sounds: Sounds[]; button: Noise[]; wheel: Noise[] }>(
      `
        await sent(1);
        told();
        press('select');
        const button = told();
        turn();
        return { sounds: sounds(), button, wheel: told() };
      `,
      model,
    );
    // The third's buttons do not move, so they make no noise. Their presses are felt all the same.
    const moves = model !== 3;
    const [{ wavs, model: named }] = got.sounds as [Sounds];
    expect(named).toBe(String(model));
    expect(Object.keys(wavs).sort()).toEqual(
      [...OTHER_NOISES, ...(moves ? BUTTON_NOISES : [])].sort(),
    );
    expect(got.button.filter((noise) => noise.felt)).toEqual([felt('selectDown', moves)]);
    expect(got.button).toContainEqual(heard('click'));
    expect(got.button.filter(({ name }) => name === 'selectUp')).toEqual(
      moves ? [heard('selectUp')] : [],
    );
    expect(got.wheel).toEqual([felt('click')]);
  });
});
