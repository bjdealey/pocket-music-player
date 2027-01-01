import type { Repeat, SongId } from '@pocket-music-player/shared';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { createAudioPlaylist, setAudioModeAsync } from 'expo-audio';
import { reportProblem } from '../report';
import { fakePlaylist } from './fakePlaylist';
import { createPlayer, type PlayerStatus } from './player';
import { createPlaylist } from './playlist';

jest.mock('../report', () => ({ reportProblem: jest.fn() }));
jest.mock('expo-audio', () => ({
  createAudioPlaylist: jest.fn(),
  setAudioModeAsync: jest.fn(),
}));

/** A song of one's own, by number. */
const song = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;
const songs = (length: number) => Array.from({ length }, (_, i) => song(i));
/** The sources of the songs from one number to another, both included. */
const sources = (from: number, to: number) =>
  songs(to + 1)
    .slice(from)
    .map((id) => ({ uri: `file:///music/${id}` }));
const lookup = (id: SongId) => ({ uri: `file:///music/${id}` });

const at = (seconds = 0, playing = true, repeat: Repeat = 'off') => ({ seconds, playing, repeat });

function setUp(length = 200) {
  const phone = fakePlaylist();
  const player = createPlayer(lookup, phone);
  const heard: PlayerStatus[] = [];
  player.subscribe((status) => heard.push(status));
  const list = songs(length);
  return {
    phone,
    player,
    heard,
    list,
    queue: { source: list, list },
    last: () => heard[heard.length - 1],
    /** The song the phone is on. */
    current: () => phone.sources[phone.state().index]?.uri,
  };
}

const count = (calls: string[], name: string) => calls.filter((call) => call === name).length;

describe('play', () => {
  test('gives the phone the window around the song and plays from the place asked for', () => {
    const { phone, player, queue, heard } = setUp();
    player.play(1, queue, 100, at(12));
    expect(phone.sources).toEqual(sources(90, 140));
    expect(phone.calls).toEqual(['clear', 'skipTo 10', 'seekTo 12', 'play']);
    expect(heard).toEqual([
      {
        seq: 1,
        index: 100,
        id: song(100),
        seconds: 12,
        duration: 0,
        playing: true,
        ended: false,
      },
    ]);
  });

  test('holds a paused queue without starting it', () => {
    const { phone, player, queue, last } = setUp();
    player.play(1, queue, 0, at(30, false));
    expect(phone.calls).not.toContain('play');
    expect(phone.state().seconds).toBe(30);
    expect(last()).toMatchObject({ seconds: 30, playing: false });
  });

  test('lets the first songs follow the last from the start with Repeat All', () => {
    const { phone, player, queue } = setUp(12);
    player.play(1, queue, 11, at(0, true, 'all'));
    // Songs 1 to 11, then 40 ahead of song 11.
    expect(phone.sources.slice(0, 11)).toEqual(sources(1, 11));
    expect(phone.sources).toHaveLength(51);
    expect(phone.sources.slice(11, 23)).toEqual(sources(0, 11));
  });

  test('keeps the places when a song has no source', () => {
    const phone = fakePlaylist();
    const player = createPlayer((id) => (id === song(1) ? undefined : lookup(id)), phone);
    const list = songs(3);
    player.play(1, { source: list, list }, 2, at());
    expect(phone.sources).toEqual([lookup(song(0)), { uri: 'file:///missing' }, lookup(song(2))]);
  });

  test('is dropped for an index the queue does not have', () => {
    const { phone, player, queue, heard } = setUp(3);
    for (const index of [-1, 3, 1.5]) player.play(1, queue, index, at());
    expect(phone.calls).toEqual([]);
    expect(heard).toEqual([]);
    expect(player.now()).toBeNull();
  });
});

describe('invented songs, whose files are made when they are needed', () => {
  const invented = (from: number, to: number) =>
    Array.from({ length: to + 1 - from }, (_, i) => `demo:${from + i}` as SongId);
  const files = (from: number, to: number) => invented(from, to).map(lookup);
  const list = invented(0, 22);
  const queue = { source: list, list };

  test('come to the phone 1 before the current one and 3 after it', () => {
    const { phone, player } = setUp();
    player.play(1, queue, 10, at());
    expect(phone.sources).toEqual(files(9, 13));
    expect(phone.calls).toEqual(['clear', 'skipTo 1', 'seekTo 0', 'play']);
  });

  test('are topped up when fewer than 2 are left ahead, and none is taken out in front', () => {
    const { phone, player } = setUp();
    player.play(1, queue, 0, at());
    expect(phone.sources).toEqual(files(0, 3));
    phone.finish(); // 2 are left ahead.
    expect(phone.sources).toEqual(files(0, 3));
    phone.finish(); // 1 is left.
    expect(phone.sources).toEqual(files(0, 5));
    expect(count(phone.calls, 'clear')).toBe(1);
  });

  test('are taken out at the end when the phone has gone back, so that 3 are left ahead', () => {
    const { phone, player } = setUp();
    player.play(1, queue, 0, at());
    for (let played = 0; played < 4; played++) phone.finish(); // Song 4 of 0 to 7.
    phone.skipTo(3); // As from the lock screen.
    phone.report();
    expect(phone.sources).toEqual(files(0, 6));
    phone.skipTo(2);
    phone.report();
    expect(phone.sources).toEqual(files(0, 5));
  });

  test('are given anew for a song further back than the one before', () => {
    const { phone, player, last: status } = setUp();
    player.play(1, queue, 0, at());
    for (let played = 0; played < 6; played++) phone.finish();
    phone.calls.length = 0;
    player.move(2, 2, `demo:2` as SongId, at());
    expect(phone.calls).toEqual(['clear', 'skipTo 1', 'seekTo 0', 'play']);
    expect(phone.sources).toEqual(files(1, 5));
    expect(status()).toMatchObject({ index: 2, ended: false });
  });

  test('are sought out without a new list from the one before to the third after', () => {
    const { phone, player } = setUp();
    player.play(1, queue, 10, at());
    phone.calls.length = 0;
    player.move(2, 13, `demo:13` as SongId, at());
    player.move(3, 12, `demo:12` as SongId, at());
    // Back at song 12, the fourth song after it is taken out.
    expect(phone.calls).toEqual([
      ...['skipTo 4', 'seekTo 0', 'play'],
      ...['skipTo 3', 'seekTo 0', 'play', 'remove 7'],
    ]);
  });

  test('start the chosen one before the files of those after it are made', () => {
    const phone = fakePlaylist();
    const held: (readonly SongId[])[] = [];
    const player = createPlayer(
      // Each song asked for is listed among the phone's calls.
      (id) => {
        phone.calls.push(id);
        return lookup(id);
      },
      phone,
      (ids) => held.push(ids),
    );
    player.play(1, queue, 10, at());
    const started = phone.calls.indexOf('play');
    expect(
      new Set(phone.calls.slice(0, started).filter((call) => call.startsWith('demo:'))),
    ).toEqual(new Set(['demo:9', 'demo:10']));
    // Then the next one first.
    const after = phone.calls.slice(started + 1);
    expect(after.indexOf('demo:11')).toBeLessThan(after.indexOf('demo:12'));
    expect(phone.sources).toEqual(files(9, 13));
    expect(held.at(-1)).toEqual(['demo:10', 'demo:11', 'demo:9', 'demo:12', 'demo:13']);
    phone.finish();
    // Also the one before, which may have made room for others and is then made again.
    expect(held.at(-1)).toEqual(['demo:11', 'demo:12', 'demo:10', 'demo:13']);
  });
});

describe('a queue that plays', () => {
  test('plays 200 songs to the end, adding at the window’s end and taking none out in front', () => {
    const { phone, player, queue, heard, last, current } = setUp(200);
    player.play(1, queue, 0, at());
    for (let place = 0; place < 200; place++) {
      expect(current()).toBe(`file:///music/${song(place)}`);
      expect(last()).toMatchObject({ index: place, id: song(place), playing: true, ended: false });
      phone.finish();
    }
    expect(phone.sources).toEqual(sources(0, 199));
    expect(count(phone.calls, 'clear')).toBe(1);
    expect(phone.calls.filter((call) => call.startsWith('remove'))).toEqual([]);
    expect(count(phone.calls, 'play')).toBe(1);
    expect(heard.filter((status) => status.ended)).toEqual([
      {
        seq: 1,
        index: 199,
        id: song(199),
        seconds: 180,
        duration: 180,
        playing: false,
        ended: true,
      },
    ]);
    expect(player.now()).toBeNull();
  });

  test('says the end once, and leaves the phone paused', () => {
    const { phone, player, queue, heard } = setUp(1);
    player.play(1, queue, 0, at());
    phone.report();
    phone.finish();
    const after = heard.length;
    expect(heard.at(-1)).toMatchObject({ ended: true, playing: false });
    expect(phone.calls.at(-1)).toBe('pause');
    phone.report();
    phone.report({ ended: true });
    expect(heard).toHaveLength(after);
  });

  test('takes an end that comes while the last song is well short of it as old news', () => {
    const { phone, player, queue, last: status } = setUp(3);
    player.play(1, queue, 2, at(10));
    phone.report({ ended: true });
    expect(status()).toMatchObject({ ended: false, playing: true, seconds: 10 });
  });

  test('takes an end that comes while an earlier song is current as old news', () => {
    const { phone, player, queue, last: status } = setUp(3);
    player.play(1, queue, 0, at(0, false));
    phone.report({ ended: true });
    expect(status()).toMatchObject({ ended: false, index: 0 });
  });

  test('goes round and round with Repeat All, without an end', () => {
    const { phone, player, queue, heard, current } = setUp(12);
    player.play(1, queue, 0, at(0, true, 'all'));
    for (let played = 0; played < 100; played++) {
      expect(current()).toBe(`file:///music/${song(played % 12)}`);
      phone.finish();
    }
    expect(heard.some((status) => status.ended)).toBe(false);
    expect(count(phone.calls, 'clear')).toBe(1);
    expect(phone.calls.filter((call) => call.startsWith('remove'))).toEqual([]);
    expect(phone.repeatOne).toBe(false);
  });

  test('stays on one song with Repeat One, which is the playlist’s own loop', async () => {
    const { phone, player, queue, last: status } = setUp(12);
    player.play(1, queue, 3, at(100, true, 'one'));
    await phone.seeked();
    expect(phone.repeatOne).toBe(true);
    phone.finish();
    expect(status()).toMatchObject({ index: 3, seconds: 0, playing: true, ended: false });
  });
});

describe('move', () => {
  test('goes to a song of the window with skipTo and seekTo', () => {
    const { phone, player, queue, last: status } = setUp();
    player.play(1, queue, 100, at());
    phone.calls.length = 0;
    player.move(2, 120, song(120), at(7));
    expect(phone.calls).toEqual(['skipTo 30', 'seekTo 7', 'play']);
    expect(status()).toMatchObject({ seq: 2, index: 120, id: song(120), seconds: 7 });
  });

  test('only seeks within the song that plays', () => {
    const { phone, player, queue } = setUp();
    player.play(1, queue, 0, at());
    phone.calls.length = 0;
    player.move(2, 0, song(0), at(95));
    expect(phone.calls).toEqual(['seekTo 95', 'play']);
  });

  test('pauses before it goes elsewhere paused, so that nothing is heard', () => {
    const { phone, player, queue, last: status } = setUp();
    player.play(1, queue, 0, at());
    phone.calls.length = 0;
    player.move(2, 1, song(1), at(0, false));
    expect(phone.calls).toEqual(['pause', 'skipTo 1', 'seekTo 0']);
    expect(status()).toMatchObject({ playing: false });
  });

  test('makes the window anew for a song outside it', () => {
    const { phone, player, queue, last: status } = setUp();
    player.play(1, queue, 100, at());
    phone.calls.length = 0;
    player.move(2, 5, song(5), at(3));
    expect(phone.calls).toEqual(['clear', 'skipTo 5', 'seekTo 3', 'play']);
    expect(phone.sources).toEqual(sources(0, 45));
    expect(status()).toMatchObject({ seq: 2, index: 5 });
  });

  test('takes the nearest of the places a song has in a window that goes round', () => {
    const { phone, player, queue } = setUp(12);
    player.play(1, queue, 0, at(0, true, 'all'));
    for (let played = 0; played < 26; played++) phone.finish(); // Song 2, third time round.
    phone.calls.length = 0;
    player.move(2, 1, song(1), at(0, true, 'all'));
    expect(phone.calls[0]).toBe('skipTo 25');
  });

  test('takes out what goes past the queue’s end when Repeat All is switched off', () => {
    const { phone, player, queue, last: status, current } = setUp(12);
    player.play(1, queue, 0, at(0, true, 'all'));
    for (let played = 0; played < 15; played++) phone.finish(); // Song 3, second time round.
    phone.calls.length = 0;
    player.move(2, 3, song(3), at(0, true, 'off'));
    // Only after the current song, and nothing is made anew.
    expect(phone.calls.filter((call) => call.startsWith('remove')).length).toBeGreaterThan(0);
    expect(phone.calls).not.toContain('clear');
    expect(current()).toBe(`file:///music/${song(3)}`);
    expect(phone.sources).toHaveLength(24);
    for (let place = 3; place < 12; place++) {
      expect(status()).toMatchObject({ index: place, ended: false });
      phone.finish();
    }
    expect(status()).toMatchObject({ index: 11, ended: true });
  });

  test('goes on to the first song again when Repeat All is switched on at the end', () => {
    const { phone, player, queue, last: status } = setUp(3);
    player.play(1, queue, 2, at());
    player.move(2, 2, song(2), at(0, true, 'all'));
    phone.finish();
    expect(status()).toMatchObject({ index: 0, ended: false, playing: true });
  });

  test('keeps the queue’s end when it goes back to an earlier round with Repeat Off', () => {
    const { phone, player, queue, last: status } = setUp(12);
    player.play(1, queue, 0, at(0, true, 'all'));
    for (let played = 0; played < 14; played++) phone.finish(); // Song 2, second time round.
    player.move(2, 9, song(9), at(0, true, 'off'));
    for (let place = 9; place < 12; place++) {
      expect(status()).toMatchObject({ index: place });
      phone.finish();
    }
    expect(status()).toMatchObject({ index: 11, ended: true });
  });

  test('goes back to the song asked for when the phone has just gone on by itself', () => {
    const { phone, player, queue, current, last: status } = setUp();
    player.play(1, queue, 0, at());
    phone.finish({ unheard: true });
    player.move(2, 0, song(0), at(170, false));
    expect(current()).toBe(`file:///music/${song(0)}`);
    expect(status()).toMatchObject({ index: 0, seconds: 170 });
  });

  test('plays a queue again that had ended', () => {
    const { phone, player, queue, last: status } = setUp(2);
    player.play(1, queue, 1, at());
    phone.finish();
    phone.calls.length = 0;
    player.move(2, 1, song(1), at());
    expect(phone.calls).toEqual(['skipTo 1', 'seekTo 0', 'play']);
    expect(status()).toMatchObject({ index: 1, playing: true, ended: false });
  });
});

describe('what is dropped', () => {
  test('is a play, move or stop whose seq is not newer', () => {
    const { phone, player, queue, heard } = setUp();
    player.play(5, queue, 0, at());
    phone.calls.length = 0;
    for (const seq of [5, 4]) {
      player.play(seq, queue, 50, at());
      player.move(seq, 1, song(1), at());
      player.stop(seq);
    }
    expect(phone.calls).toEqual([]);
    expect(heard).toHaveLength(1);
    expect(player.now()?.status).toMatchObject({ seq: 5, index: 0 });
  });

  test('is a move whose index and id disagree, which leaves its seq unused', () => {
    const { phone, player, queue } = setUp();
    player.play(1, queue, 0, at());
    phone.calls.length = 0;
    player.move(2, 1, song(2), at());
    player.move(2, 200, song(200), at());
    expect(phone.calls).toEqual([]);
    player.move(2, 1, song(1), at());
    expect(player.now()?.status).toMatchObject({ seq: 2, index: 1 });
  });

  test('is a move without a queue', () => {
    const { phone, player } = setUp();
    player.move(1, 0, song(0), at());
    expect(phone.calls).toEqual([]);
  });

  test('is no seq once nothing is held: a new page may count from the start', () => {
    const { player, queue } = setUp(3);
    player.play(9, queue, 0, at());
    player.stop(10);
    player.play(1, queue, 1, at(0, false));
    expect(player.now()?.status).toMatchObject({ seq: 1, index: 1 });
  });

  // A page that was made again, and given nothing of the music, numbers from the start.
  test('is not a new page’s first queue, which has seq 1', () => {
    const { player, queue } = setUp(3);
    player.play(9, queue, 0, at());
    player.play(1, queue, 1, at());
    expect(player.now()?.status).toMatchObject({ seq: 1, index: 1 });
    player.move(2, 2, song(2), at());
    expect(player.now()?.status).toMatchObject({ seq: 2, index: 2 });
  });
});

describe('the Sleep Timer’s time', () => {
  test('is kept for a page that starts again, until there is none', () => {
    const { player, queue } = setUp(3);
    player.setSleep(1_900_000_000_000);
    player.play(1, queue, 0, at());
    expect(player.now()?.sleepAt).toBe(1_900_000_000_000);
    player.setSleep(null);
    expect(player.now()?.sleepAt).toBeNull();
  });
});

describe('stop', () => {
  test('empties the phone, and nothing is said after it', () => {
    const { phone, player, queue, heard } = setUp();
    player.play(1, queue, 0, at());
    player.stop(2);
    expect(phone.sources).toEqual([]);
    expect(player.now()).toBeNull();
    phone.report();
    phone.report({ ended: true });
    expect(heard).toHaveLength(1);
  });
});

describe('a status', () => {
  test('comes with each report of the phone, with its place and length', async () => {
    const { phone, player, queue, heard, last: status } = setUp();
    player.play(1, queue, 0, at());
    await phone.seeked();
    phone.tick(0.5);
    phone.tick(0.5);
    expect(heard).toHaveLength(3);
    expect(status()).toMatchObject({ seconds: 1, duration: 180, playing: true });
  });

  test('says playing while a song loads, and not playing for one that is held', () => {
    const { phone, player, queue, last: status } = setUp();
    phone.loading = true;
    player.play(1, queue, 0, at());
    phone.report();
    expect(status()).toMatchObject({ playing: true });
    player.move(2, 1, song(1), at(0, false));
    phone.report();
    expect(status()).toMatchObject({ playing: false });
  });

  test('keeps saying playing when the next song has to load', () => {
    const { phone, player, queue, last: status } = setUp();
    player.play(1, queue, 0, at());
    phone.tick(1);
    phone.loading = true;
    phone.finish();
    expect(status()).toMatchObject({ index: 1, seconds: 0, duration: 0, playing: true });
    phone.loading = false;
    phone.report();
    expect(status()).toMatchObject({ index: 1, duration: 180, playing: true });
  });

  test('has no length of the song before when the window is made anew', () => {
    const { phone, player, queue, last: status } = setUp();
    player.play(1, queue, 100, at());
    phone.tick(1);
    phone.loading = true;
    // Both places are the 11th of their window.
    player.move(2, 160, song(160), at());
    expect(status()).toMatchObject({ id: song(160), duration: 0 });
  });

  test('has no length of the song before when a queue is played after a stop', () => {
    const { phone, player, queue, last: status } = setUp();
    player.play(1, queue, 100, at());
    phone.tick(1);
    player.stop(2);
    phone.loading = true;
    player.play(3, queue, 50, at());
    expect(status()).toMatchObject({ id: song(50), duration: 0 });
    expect(player.now()?.status).toMatchObject({ duration: 0 });
  });

  test('has the place asked for until the phone has sought to it', async () => {
    const { phone, player, queue, last: status } = setUp();
    phone.slowSeeks = true;
    player.play(1, queue, 0, at(60));
    phone.report();
    expect(status()).toMatchObject({ seconds: 60 });
    await phone.seeked();
    phone.tick(1);
    expect(status()).toMatchObject({ seconds: 61 });
  });

  test('has the place of the last seek when an earlier one finishes late', async () => {
    const { phone, player, queue, last: status } = setUp();
    phone.slowSeeks = true;
    player.play(1, queue, 0, at(60));
    player.move(2, 0, song(0), at(90));
    await phone.seeked(1);
    phone.report();
    expect(status()).toMatchObject({ seq: 2, seconds: 90 });
  });

  test('shows a pause by the system, and going on, and never starts the music itself', async () => {
    const { phone, player, queue, last: status } = setUp();
    player.play(1, queue, 0, at());
    await phone.seeked();
    phone.tick(1);
    phone.systemPause();
    expect(status()).toMatchObject({ playing: false, seconds: 1 });
    phone.report();
    phone.tick(0);
    expect(count(phone.calls, 'play')).toBe(1);
    phone.systemPlay();
    expect(status()).toMatchObject({ playing: true });
    expect(count(phone.calls, 'play')).toBe(1);
  });

  test('shows a pause that came while a song loaded, once it has loaded', () => {
    const { phone, player, queue, last: status } = setUp();
    player.play(1, queue, 0, at());
    phone.loading = true;
    phone.systemPause();
    phone.loading = false;
    phone.report();
    expect(status()).toMatchObject({ playing: false });
  });

  test('no longer comes to one who has stopped listening', () => {
    const { phone, player, queue } = setUp();
    const heard = jest.fn();
    const stop = player.subscribe(heard);
    player.play(1, queue, 0, at());
    stop();
    phone.tick(1);
    expect(heard).toHaveBeenCalledTimes(1);
  });
});

describe('now', () => {
  test('is nothing before anything plays', () => {
    expect(setUp().player.now()).toBeNull();
  });

  test('is what plays or is held paused, with the queue', async () => {
    const { phone, player, list } = setUp(3);
    const source = [...list].reverse();
    player.play(4, { source, list }, 1, at());
    await phone.seeked();
    phone.tick(2);
    phone.systemPause();
    expect(player.now()).toEqual({
      status: { seq: 4, index: 1, id: song(1), seconds: 2, duration: 180, playing: false },
      list,
      source,
      sleepAt: null,
    });
  });

  test('is not changed by what is done to what it gave, or to what was given', () => {
    const { player } = setUp();
    const list = songs(3);
    player.play(1, { source: list, list }, 0, at());
    list.length = 0;
    player.now()?.list.pop();
    player.now()?.source.pop();
    expect(player.now()?.list).toEqual(songs(3));
    expect(player.now()?.source).toEqual(songs(3));
  });
});

describe('forget, for songs that were removed', () => {
  const gone = (...numbers: number[]) => new Set(numbers.map(song));
  const but = (length: number, ...numbers: number[]) =>
    songs(length).filter((id) => !gone(...numbers).has(id));
  const urisOf = (ids: readonly SongId[]) => ids.map(lookup);

  /** A queue that plays at `index`, 30 seconds into the song, and what happens from then on. */
  async function playing(length: number, index: number, start = at()) {
    const set = setUp(length);
    set.player.play(1, set.queue, index, start);
    await set.phone.seeked();
    set.phone.tick(30);
    set.phone.calls.length = 0;
    set.heard.length = 0;
    return set;
  }

  test('takes songs ahead out of the phone’s list, and the playing one goes on', async () => {
    const { phone, player, last, current } = await playing(12, 4);

    player.forget(gone(6, 8));

    // Nothing but these two is touched.
    expect(phone.calls).toEqual(['remove 8', 'remove 6']);
    expect(phone.sources).toEqual(urisOf(but(12, 6, 8)));
    expect(current()).toBe(`file:///music/${song(4)}`);
    expect(last()).toMatchObject({ seq: 1, index: 4, id: song(4), seconds: 30, playing: true });
    expect(player.now()?.list).toEqual(but(12, 6, 8));
    expect(player.now()?.source).toEqual(but(12, 6, 8));
  });

  test('adds what now comes into the window’s reach', async () => {
    const { phone, player } = await playing(200, 0);
    const ahead = Array.from({ length: 35 }, (_, n) => n + 1);

    player.forget(gone(...ahead));

    expect(phone.calls).not.toContain('clear');
    // Song 0, what was left of the window, and on to 40 ahead.
    expect(phone.sources).toEqual(urisOf(but(76, ...ahead)));
  });

  // In front of the playing song the phone's list can't be changed without a break on iPhone.
  test('makes the list anew at the same place for a song before the playing one', async () => {
    const { phone, player, last, current } = await playing(12, 4);

    player.forget(gone(1));

    expect(phone.calls).toEqual(['clear', 'skipTo 3', 'seekTo 30', 'play']);
    expect(phone.sources).toEqual(urisOf(but(12, 1)));
    expect(current()).toBe(`file:///music/${song(4)}`);
    expect(last()).toMatchObject({ index: 3, id: song(4), seconds: 30, playing: true });
  });

  test('keeps a paused song paused when it makes the list anew', async () => {
    const { phone, player, last } = await playing(12, 4);
    phone.systemPause();
    phone.calls.length = 0;

    player.forget(gone(1));

    expect(phone.calls).toEqual(['clear', 'skipTo 3', 'seekTo 30']);
    expect(last()).toMatchObject({ id: song(4), seconds: 30, playing: false });
  });

  test('only counts again for a song before the window', async () => {
    const { phone, player, last, current } = await playing(200, 100);

    player.forget(gone(2, 3));

    expect(phone.calls).toEqual([]);
    expect(current()).toBe(`file:///music/${song(100)}`);
    expect(last()).toMatchObject({ index: 98, id: song(100) });
    phone.finish();
    expect(last()).toMatchObject({ index: 99, id: song(101) });
  });

  test('plays the next one that is left when the playing one goes', async () => {
    const { phone, player, last, current } = await playing(12, 4);

    player.forget(gone(4, 5));

    expect(phone.calls).toEqual(['clear', 'skipTo 4', 'seekTo 0', 'play']);
    expect(phone.sources).toEqual(urisOf(but(12, 4, 5)));
    expect(current()).toBe(`file:///music/${song(6)}`);
    expect(last()).toMatchObject({ index: 4, id: song(6), seconds: 0, playing: true });
    expect(player.now()?.list).toEqual(but(12, 4, 5));
  });

  test('holds the next one paused when the paused one goes', async () => {
    const { phone, player, last, current } = await playing(12, 4);
    player.move(2, 4, song(4), at(30, false));
    phone.calls.length = 0;

    player.forget(gone(4));

    expect(phone.calls).not.toContain('play');
    expect(current()).toBe(`file:///music/${song(5)}`);
    expect(last()).toMatchObject({ seq: 2, index: 4, id: song(5), playing: false });
  });

  test('stops the music when the playing one goes and none is left after it', async () => {
    const { phone, player, last, current } = await playing(5, 3);

    player.forget(gone(3, 4));

    expect(phone.calls).not.toContain('play');
    expect(phone.state().playing).toBe(false);
    // Held at the first song, where the page shows the queue too.
    expect(current()).toBe(`file:///music/${song(0)}`);
    expect(last()).toMatchObject({ index: 0, id: song(0), seconds: 0, playing: false });
    // And the listener can go on from there.
    player.move(2, 1, song(1), at());
    expect(current()).toBe(`file:///music/${song(1)}`);
    expect(phone.state().playing).toBe(true);
  });

  test('goes on with the first song that is left with Repeat All', async () => {
    const { phone, player, last, current } = await playing(5, 4, at(0, true, 'all'));

    player.forget(gone(0, 4));

    expect(current()).toBe(`file:///music/${song(1)}`);
    expect(last()).toMatchObject({ index: 0, id: song(1), playing: true });
    expect(phone.state().playing).toBe(true);
  });

  test('takes out every round of a removed song with Repeat All', async () => {
    const { phone, player, current } = await playing(5, 0, at(0, true, 'all'));

    player.forget(gone(2));

    expect(phone.calls).not.toContain('clear');
    expect(phone.sources).not.toContainEqual(lookup(song(2)));
    for (const number of [0, 1, 3, 4, 0, 1, 3, 4, 0]) {
      expect(current()).toBe(`file:///music/${song(number)}`);
      phone.finish();
    }
  });

  test('stops all when every song of the queue goes, also the controls', async () => {
    const { phone, player, queue } = await playing(3, 1);

    player.forget(new Set(queue.list));

    expect(phone.sources).toEqual([]);
    expect(phone.state().playing).toBe(false);
    expect(phone.lockScreen.at(-1)).toBeNull();
    expect(player.now()).toBeNull();
  });

  test('asks the phone which song plays, should it have gone on unheard', async () => {
    const { phone, player, last, current } = await playing(12, 4);
    phone.finish({ unheard: true });

    player.forget(gone(4));

    expect(current()).toBe(`file:///music/${song(5)}`);
    expect(last()).toMatchObject({ index: 4, id: song(5), playing: true });
  });

  // "Previous" on the lock screen would stop there, though the queue has songs before it.
  test('makes the list anew if the phone has gone back to its front unheard', async () => {
    const { phone, player, current } = await playing(200, 100);
    phone.skipTo(0); // Song 90, with 10 to 89 before it in the queue.
    phone.calls.length = 0;

    player.forget(gone(150));

    expect(phone.calls).toContain('clear');
    expect(current()).toBe(`file:///music/${song(90)}`);
    expect(phone.state().index).toBe(10);
  });

  test('keeps the place that was asked for while the phone seeks', async () => {
    const { phone, player, last } = await playing(12, 4);
    phone.slowSeeks = true;
    player.move(2, 4, song(4), at(90));
    phone.calls.length = 0;

    player.forget(gone(1));

    expect(phone.calls).toContain('seekTo 90');
    expect(last()).toMatchObject({ id: song(4), seconds: 90 });
  });

  test('plays on to the end through the songs that are left, whichever one went', async () => {
    for (let removed = 0; removed < 6; removed++) {
      const { phone, player, last, current } = await playing(6, 2);

      player.forget(gone(removed));

      const left = but(6, removed);
      for (let place = left.indexOf(song(removed === 2 ? 3 : 2)); place < left.length; place++) {
        expect(current()).toBe(lookup(left[place]!).uri);
        expect(last()).toMatchObject({ index: place, id: left[place] });
        phone.finish();
      }
      expect(last()).toMatchObject({ index: left.length - 1, ended: true });
    }
  });

  test('gives up a queue that had ended and held a removed song', async () => {
    const { phone, player } = await playing(2, 1);
    phone.finish();

    player.forget(gone(0));

    expect(phone.sources).toEqual([]);
    phone.report();
    expect(player.now()).toBeNull();
  });

  test('leaves all as it is for songs that the queue doesn’t have, or with no queue', async () => {
    const { phone, player, heard } = await playing(5, 1);

    player.forget(gone(70));
    expect(phone.calls).toEqual([]);
    expect(heard).toEqual([]);

    player.stop(2);
    phone.calls.length = 0;
    player.forget(gone(1));
    expect(phone.calls).toEqual([]);
    expect(heard).toEqual([]);
  });

  test('takes them out of the source too, when the queue itself doesn’t have them', () => {
    const { player, list } = setUp(4);
    player.play(1, { source: list, list: list.slice(0, 2) }, 0, at());

    player.forget(gone(3));

    expect(player.now()?.source).toEqual(but(4, 3));
  });
});

describe('setLoudness', () => {
  test('sets the playlist’s volume, from 0 to 1', () => {
    const { phone, player } = setUp();
    for (const [value, volume] of [
      [0.25, 0.25],
      [0, 0],
      [2, 1],
      [-1, 0],
    ] as const) {
      player.setLoudness(value);
      expect(phone.volume).toBe(volume);
    }
    player.setLoudness(Number.NaN);
    expect(phone.volume).toBe(0);
  });
});

describe('the playlist of expo-audio', () => {
  const native = () => {
    const listeners = new Map<string, (status: object) => void>();
    const made = {
      currentStatus: {
        currentIndex: 2,
        currentTime: 5,
        duration: 200,
        playing: true,
        isBuffering: false,
        isLoaded: true,
      },
      loop: 'none',
      volume: 1,
      add: jest.fn(),
      remove: jest.fn(),
      clear: jest.fn(),
      skipTo: jest.fn(),
      seekTo: jest.fn<(seconds: number) => Promise<void>>().mockResolvedValue(),
      play: jest.fn(),
      pause: jest.fn(),
      addListener: jest.fn((event: string, listener: (status: object) => void) => {
        listeners.set(event, listener);
        return { remove: () => listeners.delete(event) };
      }),
      emit: (status: object) => listeners.get('playlistStatusUpdate')?.(status),
    };
    jest.mocked(createAudioPlaylist).mockReturnValue(made as never);
    return made;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(setAudioModeAsync).mockResolvedValue();
  });

  test('plays in silent mode and in the background, alone, and records nothing', () => {
    native();
    createPlaylist();
    expect(setAudioModeAsync).toHaveBeenCalledWith({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
      allowsRecording: false,
      allowsBackgroundRecording: false,
    });
  });

  test('is one, which tells of its place twice a second', () => {
    native();
    createPlaylist();
    expect(createAudioPlaylist).toHaveBeenCalledTimes(1);
    expect(createAudioPlaylist).toHaveBeenCalledWith({
      sources: [],
      updateInterval: 500,
      loop: 'none',
    });
  });

  test('passes on what it is told', async () => {
    const made = native();
    const playlist = createPlaylist();
    playlist.add({ uri: 'file:///a' });
    playlist.remove(3);
    playlist.clear();
    playlist.skipTo(4);
    await playlist.seekTo(5);
    playlist.play();
    playlist.pause();
    playlist.setVolume(0.5);
    playlist.setRepeatOne(true);
    expect(made.add).toHaveBeenCalledWith({ uri: 'file:///a' });
    expect(made.remove).toHaveBeenCalledWith(3);
    expect(made.clear).toHaveBeenCalled();
    expect(made.skipTo).toHaveBeenCalledWith(4);
    expect(made.seekTo).toHaveBeenCalledWith(5);
    expect(made.play).toHaveBeenCalled();
    expect(made.pause).toHaveBeenCalled();
    expect(made.volume).toBe(0.5);
    expect(made.loop).toBe('single');
    playlist.setRepeatOne(false);
    expect(made.loop).toBe('none');
  });

  test('gives its state, loading while the song isn’t ready, and 0 for what isn’t a number', () => {
    const made = native();
    const playlist = createPlaylist();
    const state = { index: 2, seconds: 5, duration: 200, playing: true, loading: false };
    expect(playlist.state()).toEqual(state);
    made.currentStatus.isBuffering = true;
    expect(playlist.state().loading).toBe(true);
    made.currentStatus.isBuffering = false;
    made.currentStatus.isLoaded = false;
    made.currentStatus.currentTime = Number.NaN;
    made.currentStatus.duration = Number.NaN;
    expect(playlist.state()).toEqual({ ...state, seconds: 0, duration: 0, loading: true });
  });

  test('tells of each change, and of the end only when there was a song to end', () => {
    const made = native();
    const heard = jest.fn();
    const stop = createPlaylist().subscribe(heard);
    expect(made.addListener).toHaveBeenCalledWith('playlistStatusUpdate', expect.any(Function));
    made.emit({ didJustFinish: false, trackCount: 3 });
    made.emit({ didJustFinish: true, trackCount: 3 });
    // Android says this when its list is emptied.
    made.emit({ didJustFinish: true, trackCount: 0 });
    expect(heard.mock.calls).toEqual([[{ ended: false }], [{ ended: true }], [{ ended: false }]]);
    stop();
    made.emit({ didJustFinish: false, trackCount: 3 });
    expect(heard).toHaveBeenCalledTimes(3);
  });

  test('reports a seek or an audio mode that fails, by its code alone', async () => {
    const made = native();
    made.seekTo.mockRejectedValue(new Error('file:///music/secret'));
    jest.mocked(setAudioModeAsync).mockRejectedValue(new Error('no'));
    const playlist = createPlaylist();
    await playlist.seekTo(1);
    expect(reportProblem).toHaveBeenCalledTimes(2);
    expect(reportProblem).toHaveBeenCalledWith({ code: 'sound-failed', format: 'other' });
  });
});
