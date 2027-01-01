// What the page tells the app about the music, with the site's real modules as the built page has them:
// one message for whatever starts, changes or stops it. See spec/interfaces.md, "Who decides".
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
const out = join(mkdtempSync(join(tmpdir(), 'player-playing-')), 'player.html');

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

/** What a run has to hand: the player, what it has told the app since the last look, and a clock. */
const PLAYER = `
  let { host } = globalThis;
  let { ipod } = host;
  let ip = await page.module('ipod.js');
  let { library } = await page.module('library.js');

  const TYPES = ['play', 'move', 'stop', 'loudness', 'sleep'];
  let read = 0;
  const told = () => {
    const news = globalThis.posted.slice(read).filter(({ type }) => TYPES.includes(type));
    read = globalThis.posted.length;
    return news;
  };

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

  const idOf = (song) => 'demo:' + library.albumOrder.indexOf(song);
  const press = (button) => {
    host.down(button);
    host.up(button);
  };
  const show = (screen) => host.act(() => ipod.stack.push({ selected: 0, top: 0, ...screen }));
  /** Goes to the row of this label on the page shown, and presses a button there. */
  const onRow = (label, button = 'select') => {
    const at = ip.rowsOf(ipod).findIndex((row) => row.label === label || row.label.startsWith(label + ' - '));
    if (at < 0) throw new Error('No row ' + label);
    host.act(() => { ip.current(ipod).selected = at; });
    press(button);
  };
  /** Chooses a song in the list of all of them, as Select does. */
  const choose = (index) => {
    show({ id: 'list', title: 'Songs', songs: library.songs });
    onRow(library.songs[index].title);
  };
  /** Chooses a setting's row: it shows the next value, or a page of them to take one from. */
  const set = (row, value) => {
    show({ id: 'settings' });
    onRow(row);
    if (value) onRow(value);
    host.act(() => ipod.stack.splice(1));
  };
`;

type Message = { type: string; [key: string]: unknown };

/** Starts the built page, runs `body` with the player to hand, and returns what that returns. */
function play<T = Record<string, Message[]>>(body: string, model: number | string = 5): T {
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
  const { result, posted } = JSON.parse(ran.stdout) as { result: T; posted: unknown[] };
  // The app drops what its check refuses.
  for (const message of posted) expect(readFromPage(JSON.stringify(message))).not.toBeNull();
  return result;
}

const loudness = (value: number) => ({ v: 1, type: 'loudness', value });
const stop = (seq: number) => ({ v: 1, type: 'stop', seq });
const move = (seq: number, fields: Record<string, unknown> = {}) =>
  expect.objectContaining({ type: 'move', seq, ...fields });
const started = (seq: number, fields: Record<string, unknown> = {}) =>
  expect.objectContaining({ type: 'play', seq, ...fields });

describe('play', () => {
  test('is sent for a chosen song, with the queue in its order and the loudness before it', () => {
    const got = play<{ news: Message[]; ids: string[]; later: Message[] }>(`
      choose(2);
      const news = told();
      wait(5);
      return { news, ids: library.songs.map(idOf), later: told() };
    `);
    expect(got.news).toEqual([
      loudness(0.25),
      {
        v: 1,
        type: 'play',
        seq: 1,
        source: got.ids,
        list: got.ids,
        index: 2,
        seconds: 0,
        playing: true,
        repeat: 'off',
      },
    ]);
    // The song's time goes on by itself: that is no news.
    expect(got.later).toEqual([]);
  });

  test("is sent for a list, Shuffle, Shuffle Songs and another list's songs", () => {
    const got = play<Record<string, Message[]> & { album: string[]; source: string[] }>(`
      const [name] = library.albumOrder.map(({ album }) => album).sort().reverse();
      const album = library.albumOrder.filter((song) => song.album === name).map(idOf);
      choose(0);
      told();
      host.act(() => ipod.stack.splice(1));
      show({ id: 'albums' });
      onRow(name, 'play');
      const list = told();
      choose(0);
      told();
      host.act(() => ipod.stack.splice(1));
      set('Shuffle');
      const shuffle = told();
      host.act(() => ipod.stack.splice(1));
      onRow('Shuffle Songs');
      return { list, album, shuffle, songs: told(), source: library.songs.map(idOf) };
    `);
    expect(got.list).toEqual([started(2, { list: got.album, index: 0, playing: true })]);
    // The song that plays stays, first in the new order.
    const shuffled = got.shuffle?.[0] as Message & { list: string[] };
    expect(got.shuffle).toEqual([started(4, { source: got.source, index: 0 })]);
    expect(shuffled.list).not.toEqual(got.source);
    expect([...shuffled.list].sort()).toEqual([...got.source].sort());
    expect(got.songs).toEqual([started(5, { source: got.source })]);
  });

  test("is sent for On-The-Go, a slideshow's music and an alarm's", () => {
    const got = play<Record<string, Message[]> & { added: string[]; drive: string[] }>(
      `
      // Two songs for On-The-Go, by Select held on each.
      show({ id: 'list', title: 'Songs', songs: library.songs });
      for (const at of [4, 1]) {
        host.act(() => { ip.current(ipod).selected = at; });
        host.down('select');
        wait(1.5);
        host.up('select');
      }
      const quiet = told();
      host.act(() => ipod.stack.splice(1));
      show({ id: 'playlists' });
      onRow('On-The-Go');
      onRow(library.songs[4].title);
      const onTheGo = told();

      const drive = library.playlists.find(([name]) => name === 'Late Drive')[1].map(idOf);
      host.act(() => ipod.stack.splice(1));
      ipod.settings.slideMusic = 'Late Drive';
      show({ id: 'photos' });
      host.act(() => { ip.current(ipod).selected = ip.rowsOf(ipod).findIndex((row) => row.photos); });
      press('play');
      const slides = told();

      host.act(() => ipod.stack.splice(1));
      choose(0);
      told();
      const { timeOn } = await page.module('cities.js');
      const [clock] = ipod.clocks;
      const there = timeOn(clock, ipod.now());
      const minutes = there.getHours() * 60 + there.getMinutes();
      Object.assign(clock.alarm, { on: true, minutes, sound: 'Late Drive', rangAt: 0 });
      wait(0.5);
      return { quiet, onTheGo, added: [library.songs[4], library.songs[1]].map(idOf), slides, drive, alarm: told() };
    `,
      'photo',
    );
    expect(got.quiet).toEqual([]);
    expect(got.onTheGo).toEqual([loudness(0.25), started(1, { list: got.added })]);
    expect(got.slides).toEqual([started(2, { list: got.drive, playing: true })]);
    expect(got.alarm).toEqual([started(4, { list: got.drive, index: 0, playing: true })]);
  });
});

describe('move', () => {
  test('is sent for another song or place, pause and Repeat, each with the next number', () => {
    const got = play<Record<string, Message[]> & { ids: string[] }>(`
      choose(2);
      told();
      const news = {};
      wait(5);
      host.act(() => ipod.stack.splice(1));
      choose(2);
      news.again = told();
      host.act(() => ipod.stack.splice(1));
      choose(6);
      news.other = told();
      press('next');
      news.next = told();
      wait(5);
      press('previous');
      news.restart = told();
      press('previous');
      news.back = told();
      wait(2);
      told();
      press('play');
      news.pause = told();
      wait(2);
      news.paused = told();
      press('play');
      news.resume = told();
      set('Repeat');
      news.repeat = told();
      return { ...news, ids: library.songs.map(idOf) };
    `);
    expect(got.again).toEqual([
      {
        v: 1,
        type: 'move',
        seq: 2,
        index: 2,
        id: got.ids[2],
        seconds: 0,
        playing: true,
        repeat: 'off',
      },
    ]);
    expect(got.other).toEqual([move(3, { index: 6, id: got.ids[6], seconds: 0 })]);
    expect(got.next).toEqual([move(4, { index: 7, id: got.ids[7], seconds: 0 })]);
    expect(got.restart).toEqual([move(5, { index: 7, seconds: 0 })]);
    expect(got.back).toEqual([move(6, { index: 6, seconds: 0 })]);
    expect(got.pause).toEqual([move(7, { index: 6, playing: false })]);
    expect((got.pause?.[0] as Message).seconds).toBeGreaterThan(1.9);
    expect(got.paused).toEqual([]);
    expect(got.resume).toEqual([move(8, { playing: true })]);
    expect(got.repeat).toEqual([move(9, { repeat: 'one', playing: true })]);
  });

  test('is sent when the radio, the camera or the cable pause the song', () => {
    const got = play(
      `
        const news = {};
        const { setEarphones } = ip;
        host.act(() => setEarphones(ipod, true));
        const paused = (name, open) => {
          host.act(() => ipod.stack.splice(1));
          choose(0);
          told();
          host.act(() => ipod.stack.splice(1));
          open();
          news[name] = told();
        };
        paused('radio', () => onRow('Radio'));
        paused('camera', () => onRow('Video Camera'));
        paused('cable', () => host.act(() => ip.setCable(ipod, true)));
        return news;
      `,
      'nano5',
    );
    expect(got.radio).toEqual([move(2, { playing: false })]);
    expect(got.camera).toEqual([move(4, { playing: false })]);
    expect(got.cable).toEqual([move(6, { playing: false })]);
  });

  test('is sent when the player is switched off, also when it was paused', () => {
    const got = play(`
      const news = {};
      const off = () => {
        host.down('play');
        wait(6);
        host.up('play');
        return told().filter(({ type }) => type === 'move');
      };
      choose(0);
      told();
      news.playing = off();
      news.on = ipod.on;
      press('menu');
      news.woken = told();
      wait(1);
      news.paused = off();
      return news;
    `);
    // Play pauses when let go, and held it switches off: only the switch is left to say.
    expect(got.playing).toEqual([move(2, { playing: false })]);
    expect(got.woken).toEqual([]);
    expect(got.paused).toEqual([move(3, { playing: false })]);
  });
});

describe('fast forward, rewind and scrubbing', () => {
  test('are silent while they go on, and end in one move and the loudness from before', () => {
    const got = play<Record<string, Message[]>>(`
      const news = {};
      choose(0);
      told();
      for (const button of ['next', 'previous']) {
        host.down(button);
        wait(2);
        news[button + 'Down'] = told();
        // Rewound for longer, to reach the song's start.
        wait(button === 'next' ? 2 : 6);
        news[button + 'Held'] = told();
        host.up(button);
        news[button + 'Up'] = told();
      }
      return news;
    `);
    expect(got.nextDown).toEqual([loudness(0)]);
    expect(got.nextHeld).toEqual([]);
    expect(got.nextUp).toEqual([move(2, { index: 0, playing: true }), loudness(0.25)]);
    expect((got.nextUp?.[0] as Message).seconds).toBeGreaterThan(20);
    expect(got.previousDown).toEqual([loudness(0)]);
    expect(got.previousHeld).toEqual([]);
    expect(got.previousUp).toEqual([move(3, { index: 0, seconds: 0 }), loudness(0.25)]);
  });

  test('are silent for scrubbing with the wheel, and for pause says so at once', () => {
    const got = play<Record<string, Message[]>>(`
      const news = {};
      choose(0);
      told();
      press('select'); // the bar turns into the one to scrub with
      news.begun = told();
      host.act(() => host.rotate(ipod, 40));
      host.act(() => host.rotate(ipod, 40));
      wait(1);
      news.turned = told();
      press('play');
      news.paused = told();
      press('menu');
      news.left = told();
      return news;
    `);
    expect(got.begun).toEqual([loudness(0)]);
    expect(got.turned).toEqual([]);
    // 80 seconds on from where the song had come to.
    expect(got.paused).toEqual([move(2, { playing: false })]);
    const [paused] = got.paused as (Message & { seconds: number })[];
    expect(paused?.seconds).toBeGreaterThan(80);
    expect(paused?.seconds).toBeLessThan(85);
    expect(got.left).toEqual([
      move(3, { playing: false, seconds: paused?.seconds }),
      loudness(0.25),
    ]);
  });
});

describe('stop', () => {
  test('is sent when the queue is gone: past the last song, by a restart and another software', () => {
    const got = play<Record<string, Message[]>>(`
      const news = {};
      choose(library.songs.length - 1);
      told();
      press('next');
      news.past = told();
      press('play');
      news.after = told();

      host.act(() => ipod.stack.splice(1));
      choose(0);
      told();
      host.down('menu');
      host.down('select');
      wait(8);
      host.up('menu');
      host.up('select');
      news.restart = told().filter(({ type }) => type !== 'loudness');
      wait(20);

      choose(0);
      told();
      const other = ip.VERSIONS.find((version) => version !== ipod.version);
      host.act(() => ip.switchVersion(ipod, other));
      news.software = told().filter(({ type }) => type !== 'loudness');
      return news;
    `);
    expect(got.past).toEqual([stop(2)]);
    expect(got.after).toEqual([]);
    expect(got.restart).toEqual([stop(4)]);
    expect(got.software).toEqual([stop(6)]);
  });
});

describe('loudness', () => {
  test('is the volume, within the limit, squared, and sent when it changes', () => {
    const got = play<{ up: Message[]; limit: Message[]; volume: number }>(`
      choose(0);
      told();
      host.act(() => host.rotate(ipod, 40));
      const up = told();
      const { volume } = ipod;
      host.act(() => ipod.stack.splice(1));
      show({ id: 'volumeLimit' });
      onRow('Limit');
      host.act(() => host.rotate(ipod, -100000));
      return { up, volume, limit: told().slice(-1) };
    `);
    expect(got.volume).toBeGreaterThan(50);
    expect(got.up).toEqual([loudness((got.volume / 100) ** 2)]);
    expect(got.limit).toEqual([loudness((10 / 100) ** 2)]);
  });

  test('is not sent before there is a song or a change', () => {
    const got = play(`
      wait(2);
      press('select');
      press('menu');
      return { news: told() };
    `);
    expect(got.news).toEqual([]);
  });
});

describe('sleep', () => {
  test('has the time at which the timer ends, or null, and the countdown is no news', () => {
    const got = play<Record<string, Message[]> & { before: number; after: number }>(`
      const news = {};
      const timer = (value) => {
        show({ id: 'choice', title: 'Sleep Timer', setting: 'sleep' });
        onRow(value);
        return told();
      };
      news.before = Date.now();
      news.set = timer('15 Minutes');
      news.after = Date.now();
      wait(5);
      news.counting = told();
      news.shorter = timer('60 Minutes').length + timer('30 Minutes').length;
      news.again = timer('30 Minutes');
      news.off = timer('Off');
      news.stillOff = timer('Off');
      timer('15 Minutes');
      ipod.sleepLeft = 0.5;
      wait(2);
      news.ran = told();
      timer('15 Minutes');
      host.down('play');
      wait(6);
      host.up('play');
      news.switchedOff = told();
      return news;
    `);
    const [set] = got.set as (Message & { at: number })[];
    expect(got.set).toEqual([{ v: 1, type: 'sleep', at: expect.any(Number) }]);
    expect(set?.at).toBeGreaterThanOrEqual(got.before + 900_000);
    expect(set?.at).toBeLessThanOrEqual(got.after + 900_000);
    expect(got.counting).toEqual([]);
    expect(got.shorter).toBe(2);
    expect(got.again).toEqual([{ v: 1, type: 'sleep', at: expect.any(Number) }]);
    expect(got.off).toEqual([{ v: 1, type: 'sleep', at: null }]);
    expect(got.stillOff).toEqual([]);
    expect(got.ran).toEqual([]);
    expect(got.switchedOff).toEqual([{ v: 1, type: 'sleep', at: null }]);
  });
});

describe('what says nothing', () => {
  test('EQ and Sound Check', () => {
    const got = play(`
      choose(0);
      told();
      set('EQ', 'Rock');
      set('Sound Check');
      return { news: told(), settings: [ipod.settings.equalizer, ipod.settings.soundCheck] };
    `);
    expect(got.settings).toEqual(['Rock', 'On']);
    expect(got.news).toEqual([]);
  });

  test('another model of the same body, and of another', () => {
    const got = play<Record<string, Message[]> & { same: boolean; anew: boolean }>(`
      const news = {};
      choose(3);
      told();
      const into = async (model, anew) => {
        const before = host;
        host.act(() => { ipod.simulator.request = { model }; });
        if (anew) await page.until(() => globalThis.host !== before);
        host = globalThis.host;
        ipod = host.ipod;
        ip = await page.module('ipod.js');
        ({ library } = await page.module('library.js'));
        wait(1);
        return host === before;
      };
      news.same = await into('Sixth generation', false);
      news.changed = told();
      news.anew = !(await into('Nano 2', true));
      news.changedAnew = told();
      press('play');
      news.pause = told();
      return news;
    `);
    expect(got.same).toBe(true);
    expect(got.anew).toBe(true);
    expect(got.changed).toEqual([]);
    expect(got.changedAnew).toEqual([]);
    expect(got.pause).toEqual([move(2, { index: 3, playing: false })]);
  });
});

/** The site's `MODELS`, in generation.js. */
const MODELS = [
  ...[1, 2, 3, 'mini', 4, 'photo', 'mini2', 'nano'],
  ...[5, 'nano2', 6, 'nano3', 'nano4', 7, 'nano5'],
];

test.each(MODELS)('model %s tells of a song and its pause', (model) => {
  const got = play<{ news: Message[] }>(
    `
      choose(0);
      press('play');
      return { news: told() };
    `,
    model,
  );
  expect(got.news.map(({ type }) => type)).toEqual(['loudness', 'play', 'move']);
});
