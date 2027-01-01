// The lock screen, the notification and headphones: with the real Player, and a fake playlist in the
// phone's place. The playlist of expo-audio is tried with a fake of the package.
import type { Repeat, SongId } from '@pocket-music-player/shared';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { createAudioPlaylist, setAudioModeAsync } from 'expo-audio';
import { fakePlaylist } from './fakePlaylist';
import { createPlayer, type PlayerStatus } from './player';
import { createPlaylist, type Details } from './playlist';

jest.mock('../report', () => ({ reportProblem: jest.fn() }));
jest.mock('expo-audio', () => ({
  createAudioPlaylist: jest.fn(),
  setAudioModeAsync: jest.fn(),
}));

const song = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;
const songs = (length: number) => Array.from({ length }, (_, i) => song(i));
const numberOf = (id: SongId) => Number(id.slice(-12));
const lookup = (id: SongId) => ({ uri: `file:///music/${id}` });
const at = (seconds = 0, playing = true, repeat: Repeat = 'off') => ({ seconds, playing, repeat });

/** Each song has a cover of its own. */
const detailed = (id: SongId): Details => ({
  title: `Title ${numberOf(id)}`,
  artist: `Artist ${numberOf(id)}`,
  album: `Album ${numberOf(id)}`,
  cover: `file:///covers/${numberOf(id)}.jpg`,
});

function setUp({
  length = 200,
  details = detailed as (id: SongId) => Details | undefined,
  list = songs(length),
} = {}) {
  const phone = fakePlaylist();
  const player = createPlayer(lookup, phone, () => {}, details);
  const heard: PlayerStatus[] = [];
  player.subscribe((status) => heard.push(status));
  return {
    phone,
    player,
    heard,
    list,
    queue: { source: list, list },
    last: () => heard[heard.length - 1],
    /** What the lock screen shows now. */
    shown: () => phone.lockScreen.at(-1),
    /** The song the phone is on. */
    current: () => phone.sources[phone.state().index]?.uri,
  };
}

const count = (calls: string[], name: string) => calls.filter((call) => call === name).length;

describe('the details on the lock screen', () => {
  test('are those of the first song from the start', () => {
    const { phone, player, queue } = setUp();
    player.play(1, queue, 3, at());
    expect(phone.lockScreen).toEqual([detailed(song(3))]);
  });

  test('are there for a queue that is only held', () => {
    const { player, queue, shown } = setUp();
    player.play(1, queue, 3, at(20, false));
    expect(shown()).toEqual(detailed(song(3)));
  });

  test('are those of the new song each time the phone goes on by itself', () => {
    const { phone, player, queue, shown } = setUp();
    player.play(1, queue, 0, at());
    for (let place = 0; place < 60; place++) {
      expect(shown()).toEqual(detailed(song(place)));
      phone.finish();
    }
  });

  test('are those of the song that the player’s own page chooses', () => {
    const { player, queue, shown } = setUp();
    player.play(1, queue, 0, at());
    player.move(2, 7, song(7), at());
    expect(shown()).toEqual(detailed(song(7)));
    player.move(3, 150, song(150), at());
    expect(shown()).toEqual(detailed(song(150)));
  });

  test('are not given again while the same song plays', () => {
    const { phone, player, queue } = setUp();
    player.play(1, queue, 0, at());
    phone.tick(0.5);
    phone.tick(0.5);
    phone.systemPause();
    player.move(2, 0, song(0), at(30));
    expect(phone.lockScreen).toHaveLength(1);
  });

  test('have no cover for a song without one, and never the one before', () => {
    const bare = (id: SongId): Details => {
      const { title, artist, album, cover } = detailed(id);
      return numberOf(id) % 2 ? { title, artist, album } : { title, artist, album, cover };
    };
    const { phone, player, queue, shown } = setUp({ details: bare });
    player.play(1, queue, 0, at());
    phone.finish();
    expect(shown()).toEqual({ title: 'Title 1', artist: 'Artist 1', album: 'Album 1' });
    phone.finish();
    expect(shown()).toEqual(detailed(song(2)));
  });

  // Android keeps the picture it has until the next one is read.
  test('lose the cover before they get another', () => {
    const { phone, player, queue } = setUp();
    player.play(1, queue, 0, at());
    phone.finish();
    const bare = { title: 'Title 1', artist: 'Artist 1', album: 'Album 1' };
    expect(phone.lockScreen.slice(1)).toEqual([bare, detailed(song(1))]);
  });

  test('keep the cover of an album from song to song', () => {
    const album = (id: SongId) => ({ ...detailed(id), cover: 'file:///covers/one.jpg' });
    const { phone, player, queue } = setUp({ details: album });
    player.play(1, queue, 0, at());
    phone.finish();
    expect(phone.lockScreen).toEqual([album(song(0)), album(song(1))]);
  });

  test('take a cover that was not ready when the song started', () => {
    const song0 = { title: 'T', artist: 'A', album: 'B' };
    const written = new Map<SongId, string>();
    const late = (id: SongId) => {
      const cover = written.get(id);
      return cover ? { ...song0, cover } : song0;
    };
    const { phone, player, queue, shown } = setUp({ details: late });
    player.play(1, queue, 0, at());
    written.set(song(0), 'file:///covers/late.jpg');
    phone.tick(0.5);
    expect(shown()).toEqual({ ...song0, cover: 'file:///covers/late.jpg' });
  });

  test('are empty for a song of which nothing is known', () => {
    const { phone, player, queue, shown } = setUp({
      details: (id) => (id === song(1) ? undefined : detailed(id)),
    });
    player.play(1, queue, 0, at());
    phone.finish();
    expect(shown()).toEqual({ title: '', artist: '', album: '' });
  });
});

describe('next and previous at the edges of the window', () => {
  test('next finds more songs before the last one is reached, up to the queue’s end', () => {
    const { phone, player, queue, last, current, shown } = setUp();
    player.play(1, queue, 0, at());
    for (let place = 1; place < 200; place++) {
      phone.systemNext();
      expect(current()).toBe(`file:///music/${song(place)}`);
      expect(last()).toMatchObject({ seq: 1, index: place, id: song(place), playing: true });
      expect(shown()).toEqual(detailed(song(place)));
      const ahead = phone.sources.length - 1 - phone.state().index;
      expect(ahead).toBeGreaterThanOrEqual(Math.min(10, 199 - place));
    }
    expect(count(phone.calls, 'clear')).toBe(1);
  });

  test('previous at the front makes the window anew, back to the queue’s first song', () => {
    const { phone, player, queue, last, current, shown } = setUp();
    player.play(1, queue, 100, at());
    for (let place = 99; place >= 0; place--) {
      phone.systemPrevious();
      expect(current()).toBe(`file:///music/${song(place)}`);
      expect(last()).toMatchObject({ seq: 1, index: place, id: song(place), playing: true });
      expect(shown()).toEqual(detailed(song(place)));
      expect(phone.state().playing).toBe(true);
      if (place > 0) expect(phone.state().index).toBeGreaterThan(0);
    }
    // One start, and a new window each time its front was reached, but not at the queue's.
    expect(count(phone.calls, 'clear')).toBe(10);
  });

  test('a window made anew by previous stays paused if the music was', () => {
    const { phone, player, queue, last } = setUp();
    player.play(1, queue, 100, at());
    phone.systemPause();
    phone.calls.length = 0;
    for (let pressed = 0; pressed < 10; pressed++) phone.systemPrevious();
    expect(phone.calls).toContain('clear');
    expect(phone.calls).not.toContain('play');
    expect(phone.state().playing).toBe(false);
    expect(last()).toMatchObject({ index: 90, playing: false });
    phone.systemPrevious();
    expect(last()).toMatchObject({ index: 89 });
  });

  test('a window made anew by previous plays on though the song still loads', () => {
    const { phone, player, queue, last } = setUp();
    player.play(1, queue, 100, at());
    phone.loading = true;
    for (let pressed = 0; pressed < 10; pressed++) phone.systemPrevious();
    expect(count(phone.calls, 'clear')).toBe(2);
    expect(phone.calls.at(-1)).toBe('play');
    expect(last()).toMatchObject({ index: 90, playing: true });
  });

  test('the page’s own step to the front makes it anew too, so that previous goes on', () => {
    const { phone, player, queue, last } = setUp();
    player.play(1, queue, 100, at());
    player.move(2, 90, song(90), at());
    expect(phone.state().index).toBeGreaterThan(0);
    phone.systemPrevious();
    expect(last()).toMatchObject({ seq: 2, index: 89, id: song(89) });
  });

  test('previous goes back through the invented songs, of which the phone holds few', () => {
    const list = Array.from({ length: 23 }, (_, i) => `demo:${i}` as SongId);
    const { phone, player, queue, last } = setUp({ list, details: () => undefined });
    player.play(1, queue, 10, at());
    for (let place = 9; place >= 0; place--) {
      phone.systemPrevious();
      expect(last()).toMatchObject({ seq: 1, index: place, id: `demo:${place}`, playing: true });
    }
  });

  test('previous on the queue’s first song goes nowhere', () => {
    const { phone, player, queue, last } = setUp();
    player.play(1, queue, 0, at(0, true, 'all'));
    phone.systemPrevious();
    expect(last()).toMatchObject({ index: 0 });
    expect(count(phone.calls, 'clear')).toBe(1);
  });

  // Only the page, or music that plays again, ends a timer that has paused the music.
  test('a window made anew by previous leaves a Sleep Timer that has run out', () => {
    const { phone, player, queue, last } = setUp();
    player.play(1, queue, 100, at());
    const over = Date.now() - 1;
    player.setSleep(over);
    for (let pressed = 0; pressed < 10; pressed++) phone.systemPrevious();
    expect(count(phone.calls, 'clear')).toBe(2);
    expect(last()).toMatchObject({ index: 90, playing: false });
    expect(phone.state().playing).toBe(false);
    expect(player.now()?.sleepAt).toBe(over);
  });
});

describe('what is done on the lock screen', () => {
  test('comes as a status with the page’s last seq', async () => {
    const { phone, player, queue, last } = setUp();
    player.play(1, queue, 5, at());
    player.move(7, 5, song(5), at());
    await phone.seeked();

    phone.systemPause();
    expect(last()).toMatchObject({ seq: 7, index: 5, playing: false, ended: false });
    phone.systemSeek(42);
    expect(last()).toMatchObject({ seq: 7, index: 5, seconds: 42, playing: false });
    phone.systemPlay();
    expect(last()).toMatchObject({ seq: 7, index: 5, seconds: 42, playing: true });
    phone.systemNext();
    expect(last()).toMatchObject({ seq: 7, index: 6, id: song(6), seconds: 0 });
    phone.systemPrevious();
    expect(last()).toMatchObject({ seq: 7, index: 5, id: song(5), seconds: 0 });
    expect(player.now()?.status).toEqual(expect.objectContaining({ seq: 7, index: 5 }));
  });
});

describe('the controls', () => {
  test('go when the queue is over', () => {
    const { phone, player, queue, shown } = setUp({ length: 2 });
    player.play(1, queue, 1, at());
    phone.finish();
    expect(shown()).toBeNull();
    phone.report();
    expect(phone.lockScreen).toEqual([detailed(song(1)), null]);
  });

  test('come back when a queue that was over plays again', () => {
    const { phone, player, queue, shown } = setUp({ length: 2 });
    player.play(1, queue, 1, at());
    phone.finish();
    player.move(2, 1, song(1), at());
    expect(shown()).toEqual(detailed(song(1)));
  });

  test('go when the page stops the music, and come back with the next queue', () => {
    const { player, queue, shown } = setUp();
    player.play(1, queue, 0, at());
    player.stop(2);
    expect(shown()).toBeNull();
    player.play(3, queue, 0, at());
    expect(shown()).toEqual(detailed(song(0)));
  });

  test('are not taken away where there are none', () => {
    const { phone, player, queue } = setUp({ length: 1 });
    player.play(1, queue, 0, at());
    phone.finish();
    player.stop(2);
    expect(phone.lockScreen).toEqual([detailed(song(0)), null]);
  });
});

describe('the playlist of expo-audio', () => {
  const native = () => {
    const listeners = new Map<string, (event: object) => void>();
    const made = {
      setActiveForLockScreen: jest.fn(),
      updateLockScreenMetadata: jest.fn(),
      clearLockScreenControls: jest.fn(),
      addListener: jest.fn((event: string, listener: (value: object) => void) => {
        listeners.set(event, listener);
        return { remove: () => listeners.delete(event) };
      }),
      emit: (event: string, value: object) => listeners.get(event)?.(value),
    };
    jest.mocked(createAudioPlaylist).mockReturnValue(made as never);
    return made;
  };
  const details = { title: 'T', artist: 'A', album: 'B', cover: 'file:///c.jpg' };
  const metadata = { title: 'T', artist: 'A', albumTitle: 'B', artworkUrl: 'file:///c.jpg' };
  const controls = {
    showNextTrack: true,
    showPreviousTrack: true,
    showSeekForward: false,
    showSeekBackward: false,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(setAudioModeAsync).mockResolvedValue();
  });

  test('becomes the lock screen’s with next and previous, and the place in the song', () => {
    const made = native();
    createPlaylist().showOnLockScreen(details);
    // Not a live stream: that would hide the place.
    expect(made.setActiveForLockScreen.mock.calls).toEqual([[true, metadata, controls]]);
  });

  test('is made the lock screen’s once, and then only given the details', () => {
    const made = native();
    const playlist = createPlaylist();
    playlist.showOnLockScreen(details);
    playlist.showOnLockScreen({ title: 'U', artist: 'A', album: 'B' });
    expect(made.setActiveForLockScreen).toHaveBeenCalledTimes(1);
    expect(made.updateLockScreenMetadata.mock.calls).toEqual([
      [{ title: 'U', artist: 'A', albumTitle: 'B' }],
    ]);
  });

  test('takes its controls away, and brings them up again', () => {
    const made = native();
    const playlist = createPlaylist();
    playlist.hideFromLockScreen();
    expect(made.clearLockScreenControls).not.toHaveBeenCalled();
    playlist.showOnLockScreen(details);
    playlist.hideFromLockScreen();
    expect(made.clearLockScreenControls).toHaveBeenCalledTimes(1);
    playlist.showOnLockScreen(details);
    expect(made.setActiveForLockScreen).toHaveBeenCalledTimes(2);
  });

  test('tells of a new track as of a change, also with no status', () => {
    const made = native();
    const heard = jest.fn();
    const stop = createPlaylist().subscribe(heard);
    made.emit('trackChanged', { previousIndex: 0, currentIndex: 1 });
    expect(heard.mock.calls).toEqual([[{ ended: false }]]);
    stop();
    made.emit('trackChanged', { previousIndex: 1, currentIndex: 2 });
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
