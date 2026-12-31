// A song that the phone can't play (spec/SPEC.md, R4.7): it is passed over and marked, and the queue
// goes on.
import type { Repeat, SongId } from '@pocket-music-player/shared';
import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { createAudioPlaylist } from 'expo-audio';
import { reportProblem } from '../report';
import { fakePlaylist } from './fakePlaylist';
import { createPlayer, type Marks, type PlayerStatus } from './player';
import { createPlaylist } from './playlist';

jest.mock('../report', () => ({ reportProblem: jest.fn() }));
jest.mock('expo-audio', () => ({
  createAudioPlaylist: jest.fn(),
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
}));

const song = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;
const songs = (length: number) => Array.from({ length }, (_, i) => song(i));
const uri = (n: number) => `file:///music/${song(n)}.mp3`;
const lookup = (id: SongId) => ({ uri: `file:///music/${id}.mp3` });
const at = (seconds = 0, playing = true, repeat: Repeat = 'off') => ({ seconds, playing, repeat });

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(reportProblem).mockClear();
});
afterEach(() => {
  jest.useRealTimers();
});

/** The player on a phone where the songs of these numbers never get ready. */
function setUp(length = 5, never: number[] = []) {
  const phone = fakePlaylist();
  for (const n of never) phone.never.add(uri(n));
  const marks = {
    markUnplayable: jest.fn<Marks['markUnplayable']>().mockResolvedValue(),
    markPlayable: jest.fn<Marks['markPlayable']>().mockResolvedValue(),
    correctSeconds: jest.fn<Marks['correctSeconds']>().mockResolvedValue(),
  };
  const player = createPlayer(lookup, phone, undefined, undefined, marks);
  const heard: PlayerStatus[] = [];
  player.subscribe((status) => heard.push(status));
  const list = songs(length);
  return {
    phone,
    player,
    marks,
    heard,
    queue: { source: list, list },
    last: () => heard[heard.length - 1],
    current: () => phone.sources[phone.state().index]?.uri,
    marked: () => marks.markUnplayable.mock.calls.map(([id]) => id),
  };
}

const wait = (seconds: number) => jest.advanceTimersByTime(seconds * 1000);

describe('a song that isn’t loaded 10 seconds after its turn came', () => {
  test('is skipped and marked, and the next one plays', () => {
    const { phone, player, queue, last, current, marked } = setUp(5, [1]);
    player.play(1, queue, 1, at());

    wait(9.9);
    expect(marked()).toEqual([]);
    expect(last()).toMatchObject({ index: 1 });

    wait(0.1);
    expect(marked()).toEqual([song(1)]);
    expect(current()).toBe(uri(2));
    expect(phone.state()).toMatchObject({ playing: true });
    expect(last()).toMatchObject({ seq: 1, index: 2, id: song(2), playing: true, ended: false });
  });

  test('is found also when its turn comes by itself', () => {
    const { phone, player, queue, current, marked } = setUp(5, [1]);
    player.play(1, queue, 0, at());
    wait(60);
    expect(marked()).toEqual([]);

    phone.finish();
    wait(10);

    expect(marked()).toEqual([song(1)]);
    expect(current()).toBe(uri(2));
  });

  test('is given a new player of the phone’s, which may be able to play nothing more', () => {
    const { phone, player, queue } = setUp(5, [0]);
    player.play(1, queue, 0, at(0, true, 'one'));
    phone.calls.length = 0;

    wait(10);

    expect(phone.calls).toEqual(['reset', 'clear', 'skipTo 1', 'play']);
    expect(phone.repeatOne).toBe(true);
  });

  test('is not one that gets ready in time', () => {
    const { phone, player, queue, marked, current } = setUp();
    phone.loading = true;
    player.play(1, queue, 0, at());
    wait(9);
    phone.loading = false;
    phone.report();
    wait(60);

    expect(marked()).toEqual([]);
    expect(current()).toBe(uri(0));
  });

  test('counts from when the music is wanted: a paused queue waits', () => {
    const { player, queue, marked } = setUp(5, [0]);
    player.play(1, queue, 0, at(0, false));
    wait(60);
    expect(marked()).toEqual([]);

    player.move(2, 0, song(0), at());
    wait(9);
    expect(marked()).toEqual([]);
    wait(1);
    expect(marked()).toEqual([song(0)]);
  });

  test('does not count the time of an interruption that paused the music', () => {
    const { phone, player, queue, marked } = setUp();
    player.play(1, queue, 0, at());
    phone.report();
    phone.systemPause();
    // The phone lets go of what it had loaded.
    phone.loading = true;
    phone.report();

    wait(60);

    expect(marked()).toEqual([]);
  });

  test('does not count the time for which the app was held up, as by a call', () => {
    const { player, queue, marked } = setUp(5, [0]);
    player.play(1, queue, 0, at());
    wait(4);

    // Ten minutes go by in which nothing of the app runs.
    jest.setSystemTime(Date.now() + 600_000);
    wait(1);
    expect(marked()).toEqual([]);

    wait(5);
    expect(marked()).toEqual([song(0)]);
  });

  test('is looked for at each report of the phone too, as in the background', () => {
    const { phone, player, queue, marked } = setUp(5, [0]);
    player.play(1, queue, 0, at());
    // Timers don't run there.
    for (let second = 1; second <= 10; second++) {
      jest.setSystemTime(Date.now() + 1000);
      phone.report();
    }
    expect(marked()).toEqual([song(0)]);
  });

  test('is not one that the listener left before that', () => {
    const { player, queue, marked } = setUp(5, [0]);
    player.play(1, queue, 0, at());
    wait(8);
    player.move(2, 1, song(1), at());
    wait(60);
    expect(marked()).toEqual([]);
  });

  test('leaves nothing behind to run after a stop', () => {
    const { player, queue, marked } = setUp(5, [0]);
    player.play(1, queue, 0, at());
    player.stop(2);
    wait(60);
    expect(marked()).toEqual([]);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('stays paused behind a Sleep Timer that ran out meanwhile', () => {
    const { phone, player, queue, last } = setUp(5, [0]);
    player.play(1, queue, 0, at());
    player.setSleep(Date.now() + 9_500);

    wait(10);

    expect(phone.state().playing).toBe(false);
    expect(last()).toMatchObject({ playing: false });
  });
});

describe('songs that are removed while others can’t be played', () => {
  const gone = (...numbers: number[]) => new Set(numbers.map(song));

  test('leave a round that ends once every song left has been tried', () => {
    const { phone, player, queue, last, marked } = setUp(6, [0, 1, 2, 3, 4, 5]);
    player.play(1, queue, 0, at(0, true, 'all'));
    wait(40);
    expect(marked()).toEqual([0, 1, 2, 3].map(song));

    // Fewer are left than have failed.
    player.forget(gone(0, 1, 2));
    wait(120);

    expect(marked()).toEqual([0, 1, 2, 3, 4, 5].map(song));
    expect(last()).toMatchObject({ playing: false, ended: true });
    expect(phone.state().playing).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('leave the music going on until every song left has been tried', () => {
    const { phone, player, queue, last, current, marked } = setUp(6, [0, 1, 2, 3, 4]);
    player.play(1, queue, 0, at(0, true, 'all'));
    wait(30);

    // As many places have failed as are left after this, but not all of the songs left.
    player.forget(gone(0, 1, 3));
    wait(20);

    expect(current()).toBe(uri(5));
    expect(phone.state().playing).toBe(true);
    expect(marked()).toEqual([0, 1, 2, 4].map(song));
    expect(last()).toMatchObject({ playing: true, ended: false, id: song(5) });
  });
});

describe('a song that gives an error', () => {
  test('is skipped at once, and marked', () => {
    const { phone, player, queue, last, current, marked } = setUp();
    player.play(1, queue, 1, at());

    phone.fail();

    expect(marked()).toEqual([song(1)]);
    expect(current()).toBe(uri(2));
    expect(phone.state().playing).toBe(true);
    expect(last()).toMatchObject({ index: 2, playing: true, ended: false });
  });

  test('is skipped also while paused, and the music stays paused', () => {
    const { phone, player, queue, last, marked } = setUp();
    player.play(1, queue, 1, at(0, false));

    phone.fail();

    expect(marked()).toEqual([song(1)]);
    expect(phone.state().playing).toBe(false);
    expect(last()).toMatchObject({ index: 2, playing: false, ended: false });
  });

  test('that the listener has already left does not mark the song chosen', () => {
    const { phone, player, queue, current, marked } = setUp();
    player.play(1, queue, 0, at());
    player.move(2, 3, song(3), at());
    phone.calls.length = 0;

    phone.report({ failed: 0 });

    expect(marked()).toEqual([]);
    expect(current()).toBe(uri(3));
    expect(phone.calls[0]).toBe('reset');
    expect(phone.state().playing).toBe(true);
  });

  test('after the queue’s end leaves a phone that can play again', () => {
    const { phone, player, queue, current, marked } = setUp(2);
    player.play(1, queue, 1, at());
    phone.finish();

    phone.fail();
    player.move(2, 0, song(0), at());

    expect(marked()).toEqual([]);
    expect(current()).toBe(uri(0));
    expect(phone.state().playing).toBe(true);
  });
});

describe('a marked song', () => {
  test('is tried again each time its turn comes', () => {
    const { phone, player, queue, marked, current } = setUp(3, [1]);
    player.play(1, queue, 0, at(0, true, 'all'));

    for (let round = 0; round < 3; round++) {
      phone.finish();
      expect(current()).toBe(uri(1));
      wait(10);
      phone.report();
      phone.finish();
    }

    expect(marked()).toEqual([song(1), song(1), song(1)]);
  });

  test('loses its mark once it plays', () => {
    const { phone, player, queue, marks } = setUp();
    phone.loading = true;
    player.play(1, queue, 0, at());
    phone.report();
    expect(marks.markPlayable).not.toHaveBeenCalled();

    phone.loading = false;
    phone.tick(0.5);
    phone.tick(0.5);

    expect(marks.markPlayable.mock.calls).toEqual([[song(0)]]);
  });

  test('keeps its mark while it is only held paused', () => {
    const { phone, player, queue, marks } = setUp();
    player.play(1, queue, 0, at(0, false));
    phone.report();
    expect(marks.markPlayable).not.toHaveBeenCalled();
  });
});

describe('when no song of the queue can be played', () => {
  test.each(['off', 'all', 'one'] as const)(
    'the music stops after one round, with Repeat %s',
    (repeat) => {
      const { phone, player, queue, last, marked, heard } = setUp(3, [0, 1, 2]);
      player.play(1, queue, 0, at(0, true, repeat));

      wait(30);

      expect(marked()).toEqual([song(0), song(1), song(2)]);
      expect(last()).toMatchObject({ index: 2, playing: false, ended: true });
      expect(player.now()).toBeNull();
      expect(phone.sources).toEqual([]);
      expect(phone.lockScreen.at(-1)).toBeNull();

      const said = heard.length;
      phone.report();
      wait(60);
      expect(heard).toHaveLength(said);
      expect(marked()).toHaveLength(3);
      expect(jest.getTimerCount()).toBe(0);
    },
  );

  test.each(['all', 'one'] as const)(
    'it is one round from any place in it, with Repeat %s',
    (repeat) => {
      const { phone, player, queue, last, marked } = setUp(3);
      player.play(1, queue, 2, at(0, true, repeat));

      for (let tries = 0; tries < 10; tries++) phone.fail();

      expect(marked().slice(0, 3)).toEqual([song(2), song(0), song(1)]);
      expect(last()).toMatchObject({ ended: true, playing: false });
      expect(marked()).toHaveLength(3);
    },
  );

  test('a round is counted anew after a song has played', () => {
    const { phone, player, queue, last, current, marked } = setUp(3, [1, 2]);
    player.play(1, queue, 0, at(0, true, 'all'));
    phone.report();

    for (let round = 0; round < 3; round++) {
      phone.finish();
      wait(20);
      phone.report();
    }

    expect(marked()).toHaveLength(6);
    expect(last()).toMatchObject({ index: 0, playing: true, ended: false });

    // Now it is song 0 that can't be played, and song 1 can: the earlier rounds don't count.
    phone.never.delete(uri(1));
    phone.fail();
    phone.report();

    expect(marked()).toHaveLength(7);
    expect(current()).toBe(uri(1));
    expect(last()).toMatchObject({ index: 1, playing: true, ended: false });
  });

  test('a queue of one song stops', () => {
    const { player, queue, last } = setUp(1, [0]);
    player.play(1, queue, 0, at(0, true, 'all'));
    wait(10);
    expect(last()).toMatchObject({ index: 0, ended: true });
  });

  test('a new choice of the listener’s is tried, and plays if it can', () => {
    const { phone, player, queue, current, last } = setUp(3, [0, 1, 2]);
    player.play(1, queue, 0, at());
    wait(30);
    phone.never.clear();

    player.move(2, 1, song(1), at());
    phone.report();

    expect(current()).toBe(uri(1));
    expect(phone.state().playing).toBe(true);
    expect(last()).toMatchObject({ index: 1, playing: true, ended: false });
  });
});

describe('Sentry', () => {
  test('gets one event for each session, with the kind of file and how many', () => {
    const { phone, player, queue } = setUp(6, [0, 1, 3]);
    player.play(1, queue, 0, at());
    wait(20);
    phone.report(); // Song 2 plays.

    expect(jest.mocked(reportProblem).mock.calls).toEqual([
      [{ code: 'song-unplayable', format: 'mp3' }, 2],
    ]);

    phone.finish();
    wait(10);
    phone.report();
    expect(reportProblem).toHaveBeenCalledTimes(1);
  });

  test('gets it when the music stops for want of a song that plays', () => {
    const { player, queue } = setUp(2, [0, 1]);
    player.play(1, queue, 0, at());
    wait(20);
    expect(jest.mocked(reportProblem).mock.calls).toEqual([
      [{ code: 'song-unplayable', format: 'mp3' }, 2],
    ]);
  });

  test('gets it when the listener stops instead', () => {
    const { player, queue } = setUp(5, [0]);
    player.play(1, queue, 0, at());
    wait(10);
    player.stop(2);
    expect(jest.mocked(reportProblem).mock.calls).toEqual([
      [{ code: 'song-unplayable', format: 'mp3' }, 1],
    ]);
  });

  test('gets none when all songs play', () => {
    const { phone, player, queue } = setUp(2);
    player.play(1, queue, 0, at());
    phone.finish();
    phone.finish();
    player.stop(2);
    expect(reportProblem).not.toHaveBeenCalled();
  });
});

describe('the length of a song', () => {
  test('is told to the library as the phone has it, once', () => {
    const { phone, player, queue, marks } = setUp();
    phone.duration = 200;
    player.play(1, queue, 0, at());
    phone.tick(0.5);
    phone.tick(0.5);
    expect(marks.correctSeconds.mock.calls).toEqual([[song(0), 200]]);

    phone.finish();
    expect(marks.correctSeconds.mock.calls.at(-1)).toEqual([song(1), 200]);
  });

  test('is not told while it isn’t known', () => {
    const { phone, player, queue, marks } = setUp();
    phone.loading = true;
    player.play(1, queue, 0, at());
    phone.report();
    expect(marks.correctSeconds).not.toHaveBeenCalled();
  });
});

describe('the playlist of expo-audio', () => {
  type Listener = (status: object) => void;
  function native() {
    const listeners = new Map<string, Listener>();
    return {
      volume: 1,
      loop: 'none',
      add: jest.fn(),
      clear: jest.fn(),
      destroy: jest.fn(),
      release: jest.fn(),
      setActiveForLockScreen: jest.fn(),
      updateLockScreenMetadata: jest.fn(),
      clearLockScreenControls: jest.fn(),
      addListener: jest.fn((event: string, listener: Listener) => {
        listeners.set(event, listener);
        return { remove: () => listeners.delete(event) };
      }),
      emit: (status: object) => listeners.get('playlistStatusUpdate')?.(status),
    };
  }

  function made() {
    const all: ReturnType<typeof native>[] = [];
    jest.mocked(createAudioPlaylist).mockImplementation(() => {
      const one = native();
      all.push(one);
      return one as unknown as ReturnType<typeof createAudioPlaylist>;
    });
    const playlist = createPlaylist();
    const heard = jest.fn();
    playlist.subscribe(heard);
    return { all, playlist, heard };
  }

  const READY = { isLoaded: true, trackCount: 1, currentIndex: 0, didJustFinish: false };
  const details = { title: 'A', artist: 'B', album: 'C' };

  test('tells which song gave an error, where the phone says so', () => {
    const { all, heard } = made();
    all[0]?.emit({ ...READY, currentIndex: 2, error: { message: 'file:///x', code: 3003 } });
    expect(heard.mock.calls).toEqual([[{ ended: false, failed: 2 }]]);
  });

  test('is made anew with the volume and the lock screen as they were', () => {
    const { all, playlist, heard } = made();
    playlist.setVolume(0.3);
    playlist.showOnLockScreen(details);

    playlist.reset();
    playlist.add({ uri: 'file:///a.mp3' });

    const [old, next] = all;
    expect(old?.clear).toHaveBeenCalled();
    expect(next?.add).toHaveBeenCalledWith({ uri: 'file:///a.mp3' });
    expect(next?.volume).toBe(0.3);
    expect(next?.setActiveForLockScreen).toHaveBeenCalledWith(
      true,
      { title: 'A', artist: 'B', albumTitle: 'C' },
      expect.anything(),
    );
    old?.emit(READY);
    expect(heard).not.toHaveBeenCalled();
    next?.emit(READY);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  // Android takes the controls down with the player that has them.
  test('keeps the old one until the new one has a song ready', () => {
    const { all, playlist } = made();
    playlist.reset();
    const [old, next] = all;
    next?.emit({ ...READY, trackCount: 0 });
    next?.emit({ ...READY, isLoaded: false });
    expect(old?.destroy).not.toHaveBeenCalled();

    next?.emit(READY);
    next?.emit(READY);

    expect(old?.destroy).toHaveBeenCalledTimes(1);
    expect(old?.release).toHaveBeenCalledTimes(1);
  });

  // A new player has the controls only once it has reached Android's service, which takes a moment.
  test('keeps the one that got the lock screen last until a later one has a song ready', () => {
    const { all, playlist } = made();
    playlist.showOnLockScreen(details);
    playlist.reset();

    // The next song can't be played either.
    playlist.reset();

    const [first, second, third] = all;
    expect(second?.setActiveForLockScreen).toHaveBeenCalled();
    expect(second?.destroy).not.toHaveBeenCalled();
    // The second may have failed before it could take the controls over from the first.
    expect(first?.destroy).not.toHaveBeenCalled();

    third?.emit(READY);

    expect(first?.destroy).toHaveBeenCalledTimes(1);
    expect(second?.destroy).toHaveBeenCalledTimes(1);
    expect(third?.destroy).not.toHaveBeenCalled();
  });

  test('keeps only two old ones, however many songs in a row can’t be played', () => {
    const { all, playlist } = made();
    for (let tries = 0; tries < 4; tries++) playlist.reset();
    expect(all).toHaveLength(5);
    expect(all.map((one) => one.release.mock.calls.length)).toEqual([1, 1, 0, 0, 0]);

    all[4]?.emit(READY);

    expect(all.map((one) => one.release.mock.calls.length)).toEqual([1, 1, 1, 1, 0]);
  });

  test('lets the old one go with the lock screen’s controls', () => {
    const { all, playlist } = made();
    playlist.showOnLockScreen(details);
    playlist.reset();

    playlist.hideFromLockScreen();

    const [old, next] = all;
    expect(next?.clearLockScreenControls).toHaveBeenCalled();
    expect(old?.release).toHaveBeenCalledTimes(1);
  });
});
