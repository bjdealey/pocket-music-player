// The Sleep Timer in the app (spec R4.5): the Player looks at the time at each status of the
// playlist, which also comes with the phone locked, where a JavaScript timer would not run.
import type { SongId } from '@pocket-music-player/shared';
import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { fakePlaylist } from './fakePlaylist';
import { createPlayer, type PlayerStatus } from './player';

jest.mock('expo-audio', () => ({ createAudioPlaylist: jest.fn(), setAudioModeAsync: jest.fn() }));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;

const song = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;
const list = [song(0), song(1), song(2)];
const queue = { source: list, list };

const at = (seconds = 0, playing = true) => ({ seconds, playing, repeat: 'off' as const });

/** Time goes by, as for a phone that is locked: no JavaScript timer runs for it. */
const pass = (milliseconds: number) => jest.setSystemTime(Date.now() + milliseconds);

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
});

afterEach(() => {
  jest.useRealTimers();
});

function setUp() {
  const phone = fakePlaylist();
  const player = createPlayer((id) => ({ uri: `file:///music/${id}` }), phone);
  const heard: PlayerStatus[] = [];
  player.subscribe((status) => heard.push(status));
  return {
    phone,
    player,
    last: () => heard[heard.length - 1],
    heard,
    playing: () => phone.state().playing,
  };
}

/** A song plays, and the timer is set to run out in a quarter of an hour. */
function playing() {
  const things = setUp();
  things.player.play(1, queue, 0, at());
  things.player.setSleep(NOW + 15 * MINUTE);
  return things;
}

describe('when the time has come', () => {
  test('the music pauses at the next status, and not before', () => {
    const { phone, player, last, playing: sounds } = playing();
    pass(15 * MINUTE - 1);
    phone.tick(0.5);
    expect(sounds()).toBe(true);
    expect(last()).toMatchObject({ playing: true });

    pass(1);
    expect(sounds()).toBe(true); // Nothing is looked at between two statuses.
    phone.tick(0.5);
    expect(sounds()).toBe(false);
    expect(last()).toMatchObject({ seq: 1, index: 0, playing: false, ended: false });
    expect(player.now()?.status.playing).toBe(false);
  });

  test('no JavaScript timer is used, as those stop in the background', () => {
    playing();
    expect(jest.getTimerCount()).toBe(0);
  });

  test('a song that is still loading is paused too', () => {
    const { phone, last } = playing();
    phone.loading = true;
    pass(15 * MINUTE);
    phone.report();
    expect(last()).toMatchObject({ playing: false });
    phone.loading = false;
    phone.report();
    expect(phone.state().playing).toBe(false);
  });

  test('the next song is not heard when the phone has gone on by itself', () => {
    const { phone, last, playing: sounds } = playing();
    pass(15 * MINUTE);
    phone.finish();
    expect(sounds()).toBe(false);
    expect(last()).toMatchObject({ index: 1, playing: false });
  });

  test('its time stays known for a page that starts again, until the page goes on', () => {
    const { phone, player } = playing();
    pass(15 * MINUTE);
    phone.tick(0.5);
    pass(60 * MINUTE);
    phone.report();
    expect(player.now()).toMatchObject({
      status: { playing: false },
      sleepAt: NOW + 15 * MINUTE,
    });
  });
});

describe('after the music was stopped by the timer', () => {
  function stopped() {
    const things = playing();
    pass(15 * MINUTE);
    things.phone.tick(0.5);
    return things;
  }

  test('a choice on the page plays, and the timer is over', () => {
    const { phone, player, last, playing: sounds } = stopped();
    player.move(2, 0, song(0), at(20));
    phone.tick(0.5);
    expect(sounds()).toBe(true);
    expect(last()).toMatchObject({ seq: 2, playing: true });
    expect(player.now()?.sleepAt).toBeNull();
  });

  test('a new queue plays, and the timer is over', () => {
    const { phone, player, playing: sounds } = stopped();
    player.play(2, queue, 2, at());
    phone.tick(0.5);
    expect(sounds()).toBe(true);
    expect(player.now()?.sleepAt).toBeNull();
  });

  test('music that the lock screen starts again plays on, and the timer is over', () => {
    const { phone, player, last, playing: sounds } = stopped();
    phone.systemPlay();
    phone.tick(0.5);
    expect(sounds()).toBe(true);
    expect(last()).toMatchObject({ playing: true });
    expect(player.now()?.sleepAt).toBeNull();
  });

  test('a new timer stops the music again', () => {
    const { phone, player, playing: sounds } = stopped();
    player.move(2, 0, song(0), at());
    player.setSleep(Date.now() + 30 * MINUTE);
    pass(30 * MINUTE);
    phone.tick(0.5);
    expect(sounds()).toBe(false);
  });
});

describe('setSleep', () => {
  test('null cancels the timer', () => {
    const { phone, player, playing: sounds } = playing();
    player.setSleep(null);
    expect(player.now()?.sleepAt).toBeNull();
    pass(60 * MINUTE);
    phone.tick(0.5);
    expect(sounds()).toBe(true);
  });

  test.each([
    ['over', NOW - MINUTE],
    ['just now', NOW],
  ])('with a time that is %s pauses at once, and says so', (_name, time) => {
    const { player, last, playing: sounds } = playing();
    player.setSleep(time);
    expect(sounds()).toBe(false);
    expect(last()).toMatchObject({ seq: 1, playing: false });
    expect(player.now()?.sleepAt).toBe(time);
  });

  test('with no queue says nothing, and does not stop the song that is chosen later', () => {
    const { phone, player, heard, playing: sounds } = setUp();
    player.setSleep(NOW - MINUTE);
    expect(heard).toEqual([]);
    player.play(1, queue, 0, at());
    phone.tick(0.5);
    expect(sounds()).toBe(true);
  });
});

describe('a time that runs out while the music is paused', () => {
  test('pauses music that goes on by itself, as after a call', () => {
    const { phone, last, playing: sounds } = playing();
    phone.systemPause();
    pass(60 * MINUTE);
    phone.systemPlay();
    expect(sounds()).toBe(false);
    expect(last()).toMatchObject({ playing: false });
  });

  test('does not stop what the listener then chooses on the page', () => {
    const { phone, player, playing: sounds } = playing();
    player.move(2, 0, song(0), at(20, false));
    pass(60 * MINUTE);
    player.move(3, 0, song(0), at(20));
    phone.tick(0.5);
    expect(sounds()).toBe(true);
    expect(player.now()?.sleepAt).toBeNull();
  });

  test('does not stop a queue that is chosen after the last one was taken away', () => {
    const { phone, player, playing: sounds } = playing();
    player.stop(2);
    pass(60 * MINUTE);
    player.play(3, queue, 0, at());
    phone.tick(0.5);
    expect(sounds()).toBe(true);
  });
});

test('a song that is chosen as the time runs out, before a status, is stopped all the same', () => {
  const { phone, player, playing: sounds } = playing();
  pass(15 * MINUTE);
  player.move(2, 1, song(1), at());
  phone.tick(0.5);
  expect(sounds()).toBe(false);
});
