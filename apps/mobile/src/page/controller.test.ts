// The page's music messages reach the app's music, and what the app plays reaches the page: with the
// real Player and invented songs, a fake playlist in the phone's place and a fake page.
import {
  type FromPage,
  readFromPage,
  readToPage,
  type SongId,
  type ToPage,
} from '@pocket-music-player/shared';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { AppState, type AppStateStatus } from 'react-native';
import { runInNewContext } from 'node:vm';
import { disk } from '../library/fakeFiles';
import { fakePlaylist } from '../playback/fakePlaylist';
import type { Feel } from '../playback/feel';
import type { Noises } from '../playback/noises';
import type { Marks, Player } from '../playback/player';
import { reportProblem } from '../report';
import { createController } from './controller';

jest.mock('expo-file-system', () => jest.requireActual('../library/fakeFiles'));
jest.mock('expo-audio', () => ({ createAudioPlaylist: jest.fn(), setAudioModeAsync: jest.fn() }));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));
/** The players that were made, to look into them. */
const mockPlayers: Player[] = [];
jest.mock('../playback/player', () => {
  const actual = jest.requireActual<typeof import('../playback/player')>('../playback/player');
  return {
    createPlayer: (...args: Parameters<typeof actual.createPlayer>) => {
      const player = actual.createPlayer(...args);
      mockPlayers.push(player);
      return player;
    },
  };
});

beforeEach(() => {
  disk.reset();
  mockPlayers.length = 0;
  jest.mocked(reportProblem).mockClear();
  jest.mocked(AppState.addEventListener).mockClear();
});

/** A listener without songs of their own: those are tested in library.test.ts. */
const noSongs = {
  start: async () => {},
  isRead: () => true,
  songs: () => [],
  subscribe: () => () => {},
  markUnplayable: jest.fn<Marks['markUnplayable']>(async () => {}),
  markPlayable: jest.fn<Marks['markPlayable']>(async () => {}),
  correctSeconds: jest.fn<Marks['correctSeconds']>(async () => {}),
};

const ids = [0, 1, 2].map((n) => `demo:${n}` as SongId);

/** What the page sends about its invented songs. */
const invented = {
  type: 'invented',
  songs: ids.map((id, n) => ({
    id,
    title: `Title ${n}`,
    artist: 'Artist',
    album: 'Album',
    seconds: 0.5,
    tune: {
      stepSeconds: 0.01,
      steps: 16,
      notes: [{ step: n, hz: 220 + n, steps: 2, level: 0.5, wave: 'sine' }],
    },
  })),
  covers: {},
};

/** A choice of a song with the wheel. */
const play = (seq: number, index = 0, playing = true) => ({
  type: 'play',
  seq,
  source: ids,
  list: ids,
  index,
  seconds: 0,
  playing,
  repeat: 'off',
});

const move = (seq: number, index: number, playing = true, seconds = 0) => ({
  type: 'move',
  seq,
  index,
  id: ids[index],
  seconds,
  playing,
  repeat: 'off',
});

/** For what waits on a promise to run. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** A page as the app sees it: it runs the app's scripts, and keeps the messages they bring. */
function fakePage() {
  const heard: (ToPage | null)[] = [];
  const scripts: string[] = [];
  return {
    heard,
    scripts,
    run(script: string) {
      scripts.push(script);
      runInNewContext(script, { hear: (message: unknown) => heard.push(readToPage(message)) });
    },
    /** What was heard since the last call. */
    take: () => heard.splice(0),
    last: () => heard[heard.length - 1],
  };
}

function setUp({ ask = jest.fn(async () => {}), songs = true, library = noSongs } = {}) {
  const phone = fakePlaylist();
  const noises = { load: jest.fn<Noises['load']>(async () => {}), make: jest.fn<Noises['make']>() };
  const feel = { tap: jest.fn<Feel['tap']>(), setOn: jest.fn<Feel['setOn']>() };
  const controller = createController({
    playlist: () => phone,
    askToNotify: ask,
    library,
    noises,
    feel,
  });
  const appState = jest.mocked(AppState.addEventListener).mock.lastCall?.[1] as (
    state: AppStateStatus,
  ) => void;
  const page = fakePage();
  const disconnect = controller.connect(page.run);
  /** The page sends a message, which the screen has checked. */
  const post = (message: object) => {
    const found = readFromPage(JSON.stringify({ v: 1, ...message }));
    if (!found) throw new Error('the message of the test is not one');
    controller.hear(found);
  };
  if (songs) post(invented);
  return {
    phone,
    noises,
    feel,
    controller,
    page,
    post,
    appState,
    disconnect,
    ask,
    /** The song the phone is on. */
    current: () => phone.sources[phone.state().index]?.uri,
  };
}

describe('the page and the app’s music', () => {
  test('a song that is chosen plays, and the page hears of it', async () => {
    const { phone, page, post, current } = setUp();
    post(play(1, 1));
    await settle();
    expect(current()).toMatch(/demo-1\.wav$/);
    expect(disk.files.get(current() as string)?.startsWith('RIFF')).toBe(true);
    expect(phone.state().playing).toBe(true);
    expect(page.last()).toEqual({
      type: 'status',
      seq: 1,
      index: 1,
      id: 'demo:1',
      seconds: 0,
      duration: 0,
      playing: true,
    });
  });

  test('a song that gives an error is told to the library, and the next one plays', async () => {
    const { phone, page, post } = setUp();
    post(play(1));
    await settle();

    phone.fail();

    expect(noSongs.markUnplayable).toHaveBeenCalledWith('demo:0' as SongId);
    expect(page.last()).toMatchObject({ type: 'status', seq: 1, index: 1, playing: true });
  });

  test('pause goes both ways', async () => {
    const { phone, page, post } = setUp();
    post(play(1));
    await settle();

    post(move(2, 0, false, 12));
    expect(phone.state()).toMatchObject({ playing: false, seconds: 12 });
    expect(page.last()).toMatchObject({ type: 'status', seq: 2, seconds: 12, playing: false });

    post(move(3, 0, true, 12));
    expect(phone.state().playing).toBe(true);
    // A call, or the lock screen.
    phone.systemPause();
    expect(page.last()).toMatchObject({ type: 'status', seq: 3, playing: false });
  });

  test('next goes both ways', async () => {
    const { phone, page, post, current } = setUp();
    post(play(1));
    await settle();

    post(move(2, 1));
    expect(current()).toMatch(/demo-1\.wav$/);
    expect(page.last()).toMatchObject({ type: 'status', seq: 2, index: 1, id: 'demo:1' });

    // The phone goes on by itself.
    phone.finish();
    expect(current()).toMatch(/demo-2\.wav$/);
    expect(page.last()).toMatchObject({ type: 'status', seq: 2, index: 2, id: 'demo:2' });
  });

  test('the end of the queue is told as ended, and not as a status', async () => {
    const { phone, page, post } = setUp();
    post(play(1, 2));
    await settle();
    page.take();
    phone.finish();
    expect(page.take()).toEqual([{ type: 'ended', seq: 1 }]);
  });

  test('the end of the queue that the page asks for reaches the phone', async () => {
    const { phone, post } = setUp();
    post(play(1));
    await settle();
    post({ type: 'stop', seq: 2 });
    expect(phone.sources).toEqual([]);
    expect(mockPlayers[0]?.now()).toBeNull();
  });

  test('the place in the queue is kept, also while the app is in the background', async () => {
    const { phone, post, appState } = setUp();
    post(play(1));
    await settle();
    appState('background');
    phone.finish();
    await settle();
    expect(JSON.parse(disk.files.get('place.json') as string)).toEqual({
      version: 1,
      index: 1,
      id: 'demo:1',
      seconds: 0,
    });
  });

  test('loudness and the Sleep Timer reach the Player', async () => {
    const { phone, post } = setUp();
    post({ type: 'loudness', value: 0.25 });
    post(play(1));
    await settle();
    expect(phone.volume).toBe(0.25);
    post({ type: 'sleep', at: 1_900_000_000_000 });
    expect(mockPlayers[0]?.now()?.sleepAt).toBe(1_900_000_000_000);
    post({ type: 'sleep', at: null });
    expect(mockPlayers[0]?.now()?.sleepAt).toBeNull();
  });

  test('messages about other things make no player', () => {
    const { page, post } = setUp();
    post({ type: 'ready' });
    post({ type: 'said', text: 'Music' });
    post({ type: 'atHome' });
    expect(mockPlayers).toEqual([]);
    expect(page.heard).toEqual([]);
  });

  test('a song that is chosen before the page has sent its songs plays once they are there', async () => {
    const { phone, post, current } = setUp({ songs: false });
    post(play(1, 1));
    post(move(2, 2));
    await settle();
    expect(phone.sources).toEqual([]);
    post(invented);
    await settle();
    expect(current()).toMatch(/demo-2\.wav$/);
    expect(phone.state().playing).toBe(true);
  });

  test('a message is one call of hear, with the JSON as in the page’s data block', async () => {
    const { controller, page, post } = setUp();
    post(play(1));
    await settle();
    expect(page.scripts.at(-1)).toMatch(
      /^globalThis\.hear\?\.\(\{"v":1,"type":"status",.*\}\);true;$/,
    );
    // The page may not have made `hear` yet.
    expect(() => runInNewContext(page.scripts.at(-1) as string, {})).not.toThrow();

    // Later messages hold text of music files. No ID of today can, so this one goes to the
    // controller unread.
    const odd = '</script>\u2028\u2029' as SongId;
    controller.hear({ ...play(2), source: [odd], list: [odd] } as FromPage);
    const script = page.scripts.at(-1) as string;
    expect(script).toContain('\\u003c/script>\\u2028\\u2029');
    expect(script).not.toMatch(/[<\u2028\u2029]/);
    const hear = jest.fn();
    runInNewContext(script, { hear });
    expect(hear).toHaveBeenCalledWith(expect.objectContaining({ seq: 2, id: odd }));
  });
});

describe('the lock screen', () => {
  const details = (n: number) => ({ title: `Title ${n}`, artist: 'Artist', album: 'Album' });

  test('has the invented song’s details, also in the background', async () => {
    const { phone, post, appState } = setUp();
    post(play(1));
    await settle();
    expect(phone.lockScreen).toEqual([details(0)]);
    appState('background');
    phone.finish();
    expect(phone.lockScreen.at(-1)).toEqual(details(1));
  });

  test('what was done there reaches the page on coming back, with its last seq', async () => {
    const { phone, page, post, appState } = setUp();
    post(play(1));
    await settle();
    appState('background');
    page.take();
    phone.systemNext();
    phone.systemPause();
    appState('active');
    expect(page.last()).toMatchObject({
      type: 'status',
      seq: 1,
      index: 1,
      id: 'demo:1',
      playing: false,
    });
  });
});

describe('the screen and the page come and go', () => {
  test('the music goes on without a page, and a new page hears of it', async () => {
    const { phone, controller, page, post, disconnect } = setUp();
    post(play(1));
    await settle();
    disconnect();
    page.take();
    phone.tick(3);
    expect(page.heard).toEqual([]);
    expect(phone.state().playing).toBe(true);

    const next = fakePage();
    controller.connect(next.run);
    phone.tick(3);
    expect(next.last()).toMatchObject({ type: 'status', id: 'demo:0', seconds: 6, playing: true });
    expect(page.heard).toEqual([]);
  });

  test('an old screen that goes after a new one came leaves the new one be', async () => {
    const { phone, controller, post, disconnect } = setUp();
    const next = fakePage();
    controller.connect(next.run);
    disconnect();
    post(play(1));
    await settle();
    phone.tick(1);
    expect(next.last()).toMatchObject({ type: 'status', seconds: 1 });
  });

  test('a song that a new page chooses plays, though the page numbers from the start', async () => {
    const { post, current } = setUp();
    post(play(1));
    await settle();
    post(move(2, 1));
    // The page is made again, and was given nothing of the music.
    post(invented);
    post(play(1, 2));
    expect(current()).toMatch(/demo-2\.wav$/);
  });
});

describe('the app in front or not', () => {
  test('in the background nothing is sent to the page', async () => {
    const { phone, page, post, appState } = setUp();
    post(play(1));
    await settle();
    page.take();
    appState('inactive');
    appState('background');
    expect(page.take()).toEqual([{ type: 'active', active: false }]);
    phone.tick(5);
    phone.finish();
    phone.systemPause();
    expect(page.heard).toEqual([]);
  });

  test('coming back gives active and at once the status', async () => {
    const { phone, page, post, appState } = setUp();
    post(play(1));
    await settle();
    appState('background');
    page.take();
    phone.finish();
    phone.tick(7);
    appState('active');
    expect(page.take()).toEqual([
      { type: 'active', active: true },
      {
        type: 'status',
        seq: 1,
        index: 1,
        id: 'demo:1',
        seconds: 7,
        duration: 180,
        playing: true,
      },
    ]);
  });

  test('a queue that ended meanwhile is told on coming back', async () => {
    const { phone, page, post, appState } = setUp();
    post(play(1, 2));
    await settle();
    appState('background');
    page.take();
    phone.finish();
    appState('active');
    expect(page.take()).toEqual([
      { type: 'active', active: true },
      { type: 'ended', seq: 1 },
    ]);
  });

  test('with no queue there is no status', async () => {
    const { page, post, appState } = setUp();
    appState('background');
    appState('active');
    expect(page.take()).toEqual([
      { type: 'active', active: false },
      { type: 'active', active: true },
    ]);
    post(play(1, 2));
    await settle();
    post({ type: 'stop', seq: 2 });
    page.take();
    appState('background');
    appState('active');
    expect(page.take()).toEqual([
      { type: 'active', active: false },
      { type: 'active', active: true },
    ]);
  });
});

// While it is away, the page holds back all but `save`, and on coming back it waits for a status
// before it sends the rest (player/page.js). The app can't give one without the invented songs.
test('a page that still owes its songs is not sent away, so that it can send them', async () => {
  const { phone, page, post, appState } = setUp({ songs: false });
  post(play(1));
  appState('background');
  expect(page.take()).toEqual([]);
  appState('active');
  expect(page.take()).toEqual([{ type: 'active', active: true }]);
  post(invented);
  await settle();
  expect(phone.state().playing).toBe(true);
  expect(page.last()).toMatchObject({ type: 'status', seq: 1, playing: true });
});

describe('the notification permission', () => {
  /** An answer that the test gives. */
  function question() {
    let answer = () => {};
    let fail = () => {};
    const ask = jest.fn(
      () =>
        new Promise<void>((resolve, reject) => {
          answer = resolve;
          fail = () => reject(new Error('no'));
        }),
    );
    return { ask, answer: () => answer(), fail: () => fail() };
  }

  test('is asked for before the first song plays, and only then', async () => {
    const { ask, answer } = question();
    const { phone, post, current } = setUp({ ask });
    expect(ask).not.toHaveBeenCalled();
    post({ type: 'loudness', value: 0.5 });
    post(play(1));
    post(move(2, 1));
    await settle();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(phone.sources).toEqual([]);

    answer();
    await settle();
    expect(current()).toMatch(/demo-1\.wav$/);
    expect(phone.state().playing).toBe(true);
    post(move(3, 2));
    post(play(4, 0));
    expect(current()).toMatch(/demo-0\.wav$/);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  test('music plays all the same when it can’t be had, and that is reported by a code', async () => {
    const { ask, fail } = question();
    const { phone, post } = setUp({ ask });
    post(play(1));
    fail();
    await settle();
    expect(phone.state().playing).toBe(true);
    // Nothing but the code: the error's own text is not passed on.
    expect(jest.mocked(reportProblem).mock.calls).toEqual([
      [{ code: 'permission-failed', format: 'other' }],
    ]);
  });

  test('that is answered has nothing to report', async () => {
    const { ask, answer } = question();
    const { post } = setUp({ ask });
    post(play(1));
    answer();
    await settle();
    expect(reportProblem).not.toHaveBeenCalled();
  });

  test('isn’t asked for by a queue that is only held, but before it plays', async () => {
    const { phone, post, ask } = setUp();
    post(play(1, 0, false));
    expect(phone.sources).not.toEqual([]);
    expect(ask).not.toHaveBeenCalled();
    post(move(2, 0));
    expect(ask).toHaveBeenCalledTimes(1);
    await settle();
    expect(phone.state().playing).toBe(true);
  });

  // Android's question puts the app in the background while it is open.
  test('the status reaches a page that was sent away by the question', async () => {
    const { ask, answer } = question();
    const { page, post, appState } = setUp({ ask });
    post(play(1));
    appState('background');
    answer();
    await settle();
    appState('active');
    expect(page.heard.at(-2)).toEqual({ type: 'active', active: true });
    expect(page.last()).toMatchObject({ type: 'status', seq: 1, playing: true });
  });
});

describe('the noises', () => {
  test('the sounds of a model are given to the noises', () => {
    const { noises, post } = setUp({ songs: false });
    post({ type: 'noises', model: '5', wavs: { click: 'UklGRg==' } });
    expect(noises.load).toHaveBeenCalledWith('5', { click: 'UklGRg==' });
  });

  test.each([
    { heard: true, felt: true, made: 1 },
    { heard: true, felt: false, made: 1 },
    { heard: false, felt: true, made: 0 },
  ])(
    'a noise with heard $heard and felt $felt is made if heard, and handed to the taps',
    ({ heard, felt, made }) => {
      const { noises, feel, post } = setUp({ songs: false });
      post({ type: 'noise', name: 'menuDown', heard, felt });
      expect(noises.make.mock.calls).toEqual(Array.from({ length: made }, () => ['menuDown']));
      // Feel leaves out what is not to be felt.
      expect(feel.tap).toHaveBeenCalledWith(expect.objectContaining({ name: 'menuDown', felt }));
    },
  );

  test('a noise touches nothing of the music', () => {
    const { phone, page, post } = setUp({ songs: false });
    post({ type: 'noise', name: 'click', heard: true, felt: true });
    expect(mockPlayers).toEqual([]);
    expect(phone.sources).toEqual([]);
    expect(page.heard).toEqual([]);
  });
});

describe('what is kept', () => {
  const SITE = '{ "model" : "nano4", "colornano4": "Purple", "size": "large" }';

  const state = (more: object = {}) => ({
    volume: 40,
    volumeLimit: 80,
    brightness: 60,
    model: 'nano4',
    version: '1.0',
    settings: { repeat: 'All' },
    onTheGo: [ids[1]],
    savedLists: [],
    ratings: [],
    clocks: [],
    main: ['music'],
    music: null,
    queue: { source: ids, list: ids, index: 0 },
    ...more,
  });

  /** The page of an app that starts: it is given what was kept, and then sends its songs. */
  async function open(options: { library?: typeof noSongs } = {}) {
    const app = setUp({ songs: false, ...options });
    const given = await app.controller.fromApp();
    app.post(invented);
    return { ...app, given };
  }

  test('a first start gives the page the library and nothing else', async () => {
    const { given } = await open();
    expect(given).toEqual({
      library: { own: false, songs: [], recent: [], available: expect.any(String) },
      site: null,
      saved: null,
      place: null,
      now: null,
    });
  });

  test('the page’s save is written to player.json', async () => {
    const { post } = await open();
    post({ type: 'save', site: SITE, state: state() });
    await settle();
    expect(JSON.parse(disk.files.get('player.json') as string)).toEqual({
      version: 1,
      site: SITE,
      player: state(),
      feel: true,
      buttons: false,
    });
    expect(mockPlayers).toEqual([]);
  });

  test('after a restart the model, color and size are given back, word for word', async () => {
    const { post } = await open();
    post({ type: 'save', site: SITE, state: state({ queue: null }) });
    await settle();

    const { given } = await open();
    expect(given).toMatchObject({ site: SITE, saved: state({ queue: null }), place: null });
  });

  test('after a restart the queue is there and paused, at its place', async () => {
    const first = await open();
    first.post(play(1));
    first.post({ type: 'save', site: SITE, state: state() });
    await settle();
    // The phone goes on while it is locked, and the page sends nothing.
    first.appState('background');
    first.phone.finish();
    first.phone.tick(30);
    await settle();

    const next = await open();
    const place = { index: 1, id: ids[1], seconds: 30 };
    expect(next.given).toMatchObject({ saved: state(), place, now: null });
    // What the page does with that: it puts the queue back, paused (player/saved.js).
    next.post({ ...play(1, place.index, false), seconds: place.seconds });
    await settle();
    expect(next.current()).toMatch(/demo-1\.wav$/);
    expect(next.phone.state()).toMatchObject({ playing: false, seconds: 30 });
    expect(next.ask).not.toHaveBeenCalled();
  });

  test.each([true, false])(
    'a page that starts while something is held, playing %s, is given it as it is now',
    async (playing) => {
      const { controller, phone, post } = await open();
      post(play(1, 1));
      await settle();
      if (!playing) post(move(2, 1, false));
      await settle();
      post({ type: 'save', site: SITE, state: state() });
      post({ type: 'sleep', at: 1_900_000_000_000 });
      phone.tick(20);
      await settle();

      const given = await controller.fromApp();
      expect(given.now).toEqual({
        status: {
          seq: playing ? 1 : 2,
          index: 1,
          id: ids[1],
          seconds: 20,
          duration: 180,
          playing,
        },
        list: ids,
        source: ids,
        sleepAt: 1_900_000_000_000,
      });
      expect(given.saved).toEqual(state());
    },
  );

  test('a queue that has ended is not given as playing or paused', async () => {
    const { controller, phone, post } = await open();
    post(play(1, 2));
    await settle();
    phone.finish();
    expect((await controller.fromApp()).now).toBeNull();
  });

  // Such a page shows the invented songs, and has left out of what was kept all that is of others.
  test('nothing is written over by a page that was not given the library', async () => {
    const first = await open();
    first.post({ type: 'save', site: SITE, state: state() });
    await settle();
    const kept = disk.files.get('player.json');

    const { post, given } = await open({ library: { ...noSongs, isRead: () => false } });
    expect(given).toMatchObject({ site: SITE, saved: state() });
    post({ type: 'save', site: '{}', state: state({ onTheGo: [], queue: null }) });
    await settle();
    expect(disk.files.get('player.json')).toBe(kept);
  });
});
