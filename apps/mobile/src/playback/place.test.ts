import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { readPlace, type Repeat, type SongId } from '@pocket-music-player/shared';
import { createDocuments } from '../library/documents';
import { disk } from '../library/fakeFiles';
import { reportProblem } from '../report';
import { fakePlaylist } from './fakePlaylist';
import { createPlaceKeeper, keptPlace } from './place';
import { createPlayer } from './player';

jest.mock('expo-file-system', () => jest.requireActual('../library/fakeFiles'));
jest.mock('expo-audio', () => ({ createAudioPlaylist: jest.fn(), setAudioModeAsync: jest.fn() }));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));

beforeEach(() => {
  disk.reset();
  jest.clearAllMocks();
});

/** A song of one's own, by number. */
const song = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;
const songs = (length: number) => Array.from({ length }, (_, i) => song(i));
const at = (seconds = 0, playing = true, repeat: Repeat = 'off') => ({ seconds, playing, repeat });

/** For the writes that were asked for to be done. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** What place.json holds, as the app reads it at its next start. */
function onDisk() {
  const text = disk.files.get('place.json');
  if (text === undefined) return null;
  const found = readPlace(text);
  return found.ok ? found.value : 'unreadable';
}

/** How often place.json was written. */
const writes = () => disk.steps.filter((step) => step === 'rename place.json.new').length;

function setUp(length = 200) {
  const phone = fakePlaylist();
  const player = createPlayer((id) => ({ uri: `file:///music/${id}` }), phone);
  const documents = createDocuments();
  player.subscribe(createPlaceKeeper(documents));
  const list = songs(length);
  /** Time goes by as the phone tells it: twice a second. */
  const playFor = async (seconds: number) => {
    for (let n = 0; n < seconds * 2; n += 1) {
      phone.tick(0.5);
      await settle();
    }
  };
  return { phone, player, documents, list, queue: { source: list, list, index: 0 }, playFor };
}

describe('place.json', () => {
  test('is written for a song that is chosen, at the place in the queue', async () => {
    const { phone, player, queue } = setUp();
    player.play(1, queue, 100, at(12));
    await settle();
    // The window starts at song 90, so the phone is at its index 10.
    expect(phone.state().index).toBe(10);
    expect(onDisk()).toEqual({ version: 1, index: 100, id: song(100), seconds: 12 });
  });

  test('is written at each new song that the phone goes on to', async () => {
    const { phone, player, queue } = setUp();
    player.play(1, queue, 100, at());
    phone.finish();
    await settle();
    expect(onDisk()).toEqual({ version: 1, index: 101, id: song(101), seconds: 0 });
    phone.finish();
    await settle();
    expect(onDisk()).toEqual({ version: 1, index: 102, id: song(102), seconds: 0 });
  });

  test('has the index in the queue when Repeat All goes round to its start', async () => {
    const { phone, player, queue } = setUp(12);
    player.play(1, queue, 11, at(0, true, 'all'));
    phone.finish();
    await settle();
    expect(onDisk()).toEqual({ version: 1, index: 0, id: song(0), seconds: 0 });
  });

  test('is written every 15 seconds while playing, and no more often', async () => {
    const { player, queue, playFor } = setUp();
    player.play(1, queue, 0, at());
    await settle();
    await playFor(14);
    expect(onDisk()).toMatchObject({ seconds: 0 });
    await playFor(1);
    expect(onDisk()).toMatchObject({ seconds: 14.5 });
    await playFor(45);
    expect(writes()).toBe(5);
  });

  test('is never more than 15 seconds behind, however long the song plays', async () => {
    const { phone, player, queue, playFor } = setUp();
    player.play(1, queue, 0, at());
    await settle();
    for (let step = 0; step < 200; step += 1) {
      await playFor(0.5);
      const place = onDisk() as { seconds: number };
      expect(phone.state().seconds - place.seconds).toBeLessThan(15);
    }
  });

  test('is written at once when the listener goes far from the place kept', async () => {
    const { player, list, queue } = setUp();
    player.play(1, queue, 0, at());
    player.move(2, 0, list[0] as SongId, at(120));
    await settle();
    expect(onDisk()).toMatchObject({ seconds: 120 });
    player.move(3, 0, list[0] as SongId, at(10));
    await settle();
    expect(onDisk()).toMatchObject({ seconds: 10 });
  });

  test('is written at a pause by the listener', async () => {
    const { player, list, queue, playFor } = setUp();
    player.play(1, queue, 0, at());
    await playFor(5);
    player.move(2, 0, list[0] as SongId, at(5, false));
    await settle();
    expect(onDisk()).toMatchObject({ seconds: 5 });
  });

  test('is written at each pause by the system', async () => {
    const { phone, player, queue, playFor } = setUp();
    player.play(1, queue, 0, at());
    await playFor(3);
    phone.systemPause();
    await settle();
    expect(onDisk()).toMatchObject({ seconds: 3 });
    phone.systemPlay();
    await playFor(4);
    phone.systemPause();
    await settle();
    expect(onDisk()).toMatchObject({ seconds: 7 });
  });

  test('follows the listener who goes a little way while paused', async () => {
    const { player, list, queue } = setUp();
    player.play(1, queue, 0, at(30, false));
    player.move(2, 0, list[0] as SongId, at(34, false));
    await settle();
    expect(onDisk()).toMatchObject({ seconds: 34 });
  });

  test('is not written again while paused at the same place', async () => {
    const { phone, player, queue } = setUp();
    player.play(1, queue, 0, at(30, false));
    await settle();
    phone.report();
    phone.report();
    await settle();
    expect(writes()).toBe(1);
  });
});

describe('a write of place.json that fails', () => {
  const full = (operation: string, name: string) => {
    if (operation === 'write' && name === 'place.json.new') throw new Error('No space left');
  };

  test("doesn't disturb the music, and is reported once by its code", async () => {
    const { phone, player, queue, playFor } = setUp();
    disk.before = full;
    player.play(1, queue, 0, at());
    await playFor(40);
    phone.systemPause();
    await settle();

    expect(phone.state().seconds).toBe(40);
    expect(phone.calls).toEqual(['clear', 'skipTo 0', 'seekTo 0', 'play']);
    expect(reportProblem).toHaveBeenCalledTimes(1);
    expect(reportProblem).toHaveBeenCalledWith({ code: 'write-failed', format: 'json' });
  });

  test('is tried again, and the place is kept once there is room', async () => {
    const { player, queue, playFor } = setUp();
    disk.before = full;
    player.play(1, queue, 0, at());
    await playFor(20);
    expect(onDisk()).toBeNull();
    disk.before = () => {};
    await playFor(15);
    expect(onDisk()).toMatchObject({ seconds: 29 });
  });
});

describe('keptPlace, which the page gets as `place`', () => {
  async function kept(queue: { source: SongId[]; list: SongId[]; index: number } | null) {
    return keptPlace(createDocuments(), queue);
  }
  const list = songs(3);
  const queue = { source: list, list, index: 0 };
  const keep = (index: number, id: SongId, seconds: number) =>
    disk.files.set('place.json', JSON.stringify({ version: 1, index, id, seconds }));

  test('is what was written before the app ended', async () => {
    const { player, queue: played, playFor } = setUp();
    player.play(1, played, 7, at());
    await playFor(20);
    disk.endAfter(0);
    disk.restart();
    expect(await kept(played)).toEqual({ index: 7, id: song(7), seconds: 14.5 });
  });

  test("is there when the queue has the place's ID at its index", async () => {
    keep(2, song(2), 41.5);
    expect(await kept(queue)).toEqual({ index: 2, id: song(2), seconds: 41.5 });
  });

  test("is left out when the queue's ID at that index is another", async () => {
    keep(1, song(2), 41.5);
    expect(await kept(queue)).toBeNull();
  });

  test('is left out when the queue is shorter than that', async () => {
    keep(3, song(2), 41.5);
    expect(await kept(queue)).toBeNull();
  });

  test('is left out without a queue', async () => {
    keep(0, song(0), 41.5);
    expect(await kept(null)).toBeNull();
  });

  test('is left out when there is no place.json', async () => {
    expect(await kept(queue)).toBeNull();
  });
});
