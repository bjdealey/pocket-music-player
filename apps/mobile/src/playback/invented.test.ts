import { type InventedSong, renderTune, type SongId, wavOf } from '@pocket-music-player/shared';
import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { disk, File, Paths } from '../library/fakeFiles';
import { reportProblem } from '../report';
import { fakePlaylist } from './fakePlaylist';
import { createInvented } from './invented';
import { createPlayer, type PlayerStatus } from './player';

jest.mock('expo-file-system', () => jest.requireActual('../library/fakeFiles'));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));

beforeEach(() => {
  disk.reset();
  jest.mocked(reportProblem).mockClear();
});
afterEach(() => {
  jest.restoreAllMocks();
});

const RATE = 22_050;
const demo = (n: number) => `demo:${n}` as SongId;

/** A short song with a quick tune, which sounds different for each number. */
const inventedSong = (n: number, seconds = 0.5): InventedSong => ({
  id: demo(n),
  title: `Title ${n}`,
  artist: 'Artist',
  album: `Album ${n % 3}`,
  seconds,
  tune: {
    stepSeconds: 0.01,
    steps: 16,
    notes: [{ step: n % 16, hz: 220 + n, steps: 2, level: 0.5, wave: 'sine' }],
  },
});

const songs = (length: number) => Array.from({ length }, (_, n) => inventedSong(n));

async function taken(length: number) {
  const invented = createInvented();
  await invented.take(songs(length), {});
  return invented;
}

const bytesAt = (uri: string) => Buffer.from(disk.files.get(uri) ?? '', 'latin1');
const wavs = () => [...disk.files.keys()].filter((name) => name.endsWith('.wav'));

describe('the source of an invented song', () => {
  test('is a WAV file in the cache folder, as long as the song, of the round again and again', async () => {
    const invented = createInvented();
    const song = inventedSong(4, 1);
    await invented.take([song], {});
    const source = invented.source(demo(4));
    expect(source?.uri.startsWith(`${Paths.cache}/`)).toBe(true);
    expect(source?.uri.endsWith('.wav')).toBe(true);

    const file = bytesAt(source!.uri);
    expect(file).toHaveLength(44 + RATE * 2);
    expect(file.subarray(0, 44)).toEqual(Buffer.from(wavOf(RATE)));
    const round = Buffer.from(renderTune(song.tune, RATE).buffer);
    // The song holds several rounds, and ends within one.
    expect(round.length * 6).toBeLessThan(RATE * 2);
    expect(RATE * 2).not.toBe(round.length * Math.floor((RATE * 2) / round.length));
    for (let start = 0; start < RATE * 2; start += round.length) {
      const part = file.subarray(44 + start, 44 + start + round.length);
      expect(part.equals(round.subarray(0, part.length))).toBe(true);
    }
  });

  test('is written in parts no longer than the round, and not as text', async () => {
    const invented = createInvented();
    await invented.take([inventedSong(0, 1)], {});
    const writes = jest.spyOn(File.prototype, 'writeSync');
    invented.source(demo(0));
    const round = renderTune(inventedSong(0).tune, RATE).byteLength;
    expect(writes.mock.calls.length).toBeGreaterThan(6);
    for (const [part] of writes.mock.calls) {
      expect(part).toBeInstanceOf(Uint8Array);
      expect(part.length).toBeLessThanOrEqual(round);
    }
  });

  test('is written once, and again when the system has emptied the cache folder', async () => {
    const invented = await taken(2);
    const first = invented.source(demo(1));
    const steps = disk.steps.length;
    expect(invented.source(demo(1))).toEqual(first);
    expect(disk.steps).toHaveLength(steps);

    disk.files.clear();
    expect(invented.source(demo(1))).toEqual(first);
    expect(wavs()).toEqual([first!.uri]);
  });

  test('is none for a song that isn’t known, which makes no file', async () => {
    const invented = createInvented();
    expect(invented.source(demo(0))).toBeUndefined();
    await invented.take(songs(2), {});
    expect(invented.source(demo(2))).toBeUndefined();
    expect(invented.source('00000000-0000-4000-8000-000000000000' as SongId)).toBeUndefined();
    expect(wavs()).toEqual([]);
    expect(reportProblem).not.toHaveBeenCalled();
  });

  test('is none when the file can’t be written, and no half of it stays', async () => {
    const invented = await taken(2);
    disk.room = 1000;
    expect(invented.source(demo(0))).toBeUndefined();
    expect(wavs()).toEqual([]);
    expect(reportProblem).toHaveBeenCalledWith({ code: 'write-failed', format: 'wav' });
    disk.room = Infinity;
    expect(invented.source(demo(0))).toBeDefined();
  });

  test('is of the songs that were given last', async () => {
    const invented = await taken(3);
    await invented.take([inventedSong(1)], {});
    expect(invented.source(demo(2))).toBeUndefined();
    expect(invented.source(demo(1))).toBeDefined();
  });
});

describe('the files that are kept', () => {
  test('are at most 6, and the one used longest ago makes room', async () => {
    const invented = await taken(10);
    const uris = Array.from({ length: 6 }, (_, n) => invented.source(demo(n))!.uri);
    invented.source(demo(0)); // Used again, so song 1 is now the longest unused.
    const seventh = invented.source(demo(6))!.uri;
    expect(wavs().sort()).toEqual([...uris.filter((uri) => uri !== uris[1]), seventh].sort());
  });

  test('never lose the one that plays or the next', async () => {
    const invented = await taken(23);
    const playing = invented.source(demo(0))!.uri;
    const next = invented.source(demo(1))!.uri;
    invented.hold([demo(0), demo(1)]);
    for (let n = 2; n < 23; n++) {
      invented.source(demo(n));
      expect(wavs().length).toBeLessThanOrEqual(6);
      expect(wavs()).toEqual(expect.arrayContaining([playing, next]));
    }
  });

  test('are still at most 6 when more are asked to be held: the first ones are', async () => {
    const invented = await taken(10);
    const all = Array.from({ length: 10 }, (_, n) => demo(n));
    invented.hold(all);
    const uris = all.map((id) => invented.source(id)!.uri);
    expect(wavs()).toHaveLength(6);
    expect(wavs()).toEqual(expect.arrayContaining(uris.slice(0, 5)));
  });

  test('do not count what an earlier start of the app left, which is cleared away', async () => {
    const earlier = await taken(3);
    earlier.source(demo(0));
    earlier.source(demo(1));
    createInvented();
    expect(wavs()).toEqual([]);
  });

  test('start afresh also when what was left can’t be cleared away', async () => {
    const earlier = await taken(1);
    earlier.source(demo(0));
    disk.before = (operation) => {
      if (operation === 'remove') throw new Error('Busy');
    };
    expect(() => createInvented()).not.toThrow();
    expect(reportProblem).toHaveBeenCalledWith({ code: 'delete-failed', format: 'wav' });
  });
});

describe('the covers', () => {
  const jpeg = (word: string) => btoa(word);

  test('are written as files for the lock screen', async () => {
    const invented = createInvented();
    await invented.take(songs(4), { 'Album 0': jpeg('zero'), 'Album 1': jpeg('one') });
    const first = invented.cover(demo(0))!;
    expect(first.startsWith(`${Paths.cache}/`)).toBe(true);
    expect(first.endsWith('.jpg')).toBe(true);
    expect(disk.files.get(first)).toBe('zero');
    // Songs of one album share its file.
    expect(invented.cover(demo(3))).toBe(first);
    expect(disk.files.get(invented.cover(demo(1))!)).toBe('one');
    // No cover was sent for this album, and there is no such song.
    expect(invented.cover(demo(2))).toBeUndefined();
    expect(invented.cover(demo(9))).toBeUndefined();
  });

  test('are in a song’s details, with its title, artist and album', async () => {
    const invented = createInvented();
    await invented.take([inventedSong(0), inventedSong(2)], { 'Album 0': btoa('one') });
    expect(invented.details(demo(0))).toEqual({
      title: 'Title 0',
      artist: 'Artist',
      album: 'Album 0',
      cover: invented.cover(demo(0)),
    });
    expect(invented.details(demo(2))).toEqual({
      title: 'Title 2',
      artist: 'Artist',
      album: 'Album 2',
    });
    expect(invented.details(demo(9))).toBeUndefined();
    expect(wavs()).toEqual([]);
  });

  test('are left out when they can’t be written, and the songs still play', async () => {
    const invented = createInvented();
    disk.room = 2;
    await invented.take(songs(1), { 'Album 0': jpeg('zero') });
    expect(invented.cover(demo(0))).toBeUndefined();
    expect(reportProblem).toHaveBeenCalledWith({ code: 'cover-failed', format: 'jpg' });
    expect([...disk.files.keys()]).toEqual([]);
    disk.room = Infinity;
    expect(invented.source(demo(0))).toBeDefined();
  });
});

describe('23 invented songs on the phone', () => {
  const list = Array.from({ length: 23 }, (_, n) => demo(n));

  /** The player with the real files, on a phone that says when it is given a song without one. */
  async function setUp() {
    const invented = await taken(23);
    const phone = fakePlaylist();
    const without: string[] = [];
    const add = phone.add;
    phone.add = (source) => {
      if (!disk.files.has(source.uri)) without.push(source.uri);
      add(source);
    };
    const player = createPlayer(invented.source, phone, invented.hold);
    const heard: PlayerStatus[] = [];
    player.subscribe((status) => heard.push(status));
    /** The file the phone has at this many songs from the current one. */
    const uriAt = (step: number) => phone.sources[phone.state().index + step]?.uri;
    /** A whole WAV file of the short songs. */
    const whole = 44 + Math.round(0.5 * RATE) * 2;
    const there = (step: number) => bytesAt(uriAt(step)!).length === whole;
    let most = 0;
    const lost: string[] = [];
    disk.before = (operation, name) => {
      if (operation === 'remove' && (name === uriAt(0) || name === uriAt(1))) lost.push(name);
      if (operation === 'write') most = Math.max(most, wavs().length);
    };
    return { player, phone, heard, without, lost, there, uriAt, most: () => most };
  }

  test('play for two rounds with Repeat All, and never without a file', async () => {
    const { player, phone, heard, without, lost, there, uriAt, most } = await setUp();
    player.play(1, { source: list, list }, 0, { seconds: 0, playing: true, repeat: 'all' });
    const played: string[] = [];
    for (let turn = 0; turn < 46; turn++) {
      expect(there(0)).toBe(true);
      expect(there(1)).toBe(true);
      expect(wavs().length).toBeLessThanOrEqual(6);
      played.push(uriAt(0)!);
      phone.finish();
    }
    expect(heard.map((status) => status.index)).toEqual(
      Array.from({ length: 47 }, (_, turn) => turn % 23),
    );
    expect(heard.some((status) => status.ended)).toBe(false);
    expect(new Set(played).size).toBe(23);
    expect(played.slice(23)).toEqual(played.slice(0, 23));
    expect(without).toEqual([]);
    expect(lost).toEqual([]);
    expect(most()).toBe(6);
  });

  test('still have their files when the phone goes back song by song', async () => {
    const { player, phone, without, lost, there } = await setUp();
    player.play(1, { source: list, list }, 0, { seconds: 0, playing: true, repeat: 'off' });
    for (let turn = 0; turn < 15; turn++) phone.finish();
    while (phone.state().index > 0) {
      expect(there(-1)).toBe(true);
      phone.skipTo(phone.state().index - 1);
      expect(there(0)).toBe(true);
      phone.report();
      expect(there(1)).toBe(true);
      expect(wavs().length).toBeLessThanOrEqual(6);
    }
    // And forward again from the start.
    for (let turn = 0; turn < 22; turn++) {
      expect(there(1)).toBe(true);
      phone.finish();
    }
    expect(without).toEqual([]);
    expect(lost).toEqual([]);
  });

  test('have their files when the listener chooses songs here and there', async () => {
    const { player, without, there } = await setUp();
    player.play(1, { source: list, list }, 0, { seconds: 0, playing: true, repeat: 'all' });
    let seq = 1;
    for (const index of [12, 11, 14, 3, 22, 0, 21, 5]) {
      player.move(++seq, index, demo(index), { seconds: 0, playing: true, repeat: 'all' });
      expect(there(0)).toBe(true);
      expect(there(1)).toBe(true);
      expect(wavs().length).toBeLessThanOrEqual(6);
    }
    expect(without).toEqual([]);
  });
});
