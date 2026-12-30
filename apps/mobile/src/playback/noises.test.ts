import type { NoiseName, SongId } from '@pocket-music-player/shared';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { createAudioPlayer, createAudioPlaylist, setAudioModeAsync } from 'expo-audio';
import { Platform } from 'react-native';
import { disk } from '../library/fakeFiles';
import { reportProblem } from '../report';
import { fakePlaylist } from './fakePlaylist';
import { createNoises } from './noises';
import { createPlayer } from './player';

jest.mock('expo-file-system', () => jest.requireActual('../library/fakeFiles'));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));
jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(),
  createAudioPlaylist: jest.fn(),
  setAudioModeAsync: jest.fn(),
}));

/** What the phone's players did, in order. */
let calls: string[] = [];
let players: ReturnType<typeof fakePlayer>[] = [];

/** A player that says what it sounds: the content of its file when it was given it. */
function fakePlayer(first: { uri: string }) {
  const read = ({ uri }: { uri: string }) => disk.files.get(uri);
  let uri = first.uri;
  let sound = read(first);
  const number = players.length;
  // As on Android, where a player that has ended still means to play until it is paused: a source
  // it is given then sounds at once.
  let playWhenReady = false;
  const sounded = () => calls.push(`${number} play ${sound?.slice(12)}`);
  return {
    get uri() {
      return uri;
    },
    replace(source: { uri: string }) {
      uri = source.uri;
      sound = read(source);
      if (playWhenReady) sounded();
    },
    pause: jest.fn(() => {
      playWhenReady = false;
    }),
    seekTo: jest.fn(async (seconds: number) => {
      calls.push(`${number} seekTo ${seconds}`);
    }),
    play: jest.fn(() => {
      playWhenReady = true;
      sounded();
    }),
    remove: jest.fn(),
  };
}

beforeEach(() => {
  disk.reset();
  calls = [];
  players = [];
  jest.mocked(reportProblem).mockClear();
  jest.mocked(createAudioPlayer).mockReset();
  jest.mocked(createAudioPlayer).mockImplementation((source) => {
    const player = fakePlayer(source as { uri: string });
    players.push(player);
    return player as unknown as ReturnType<typeof createAudioPlayer>;
  });
});

/** The head of a WAV file, and a word to know it by. */
const wav = (word: string) => btoa(`RIFF\0\0\0\0WAVE${word}`);
/** The words of the noises that were played. */
const played = () => calls.filter((call) => call.includes(' play ')).map((c) => c.split(' ')[2]);
/** The players that were played, by number. */
const voices = () => calls.filter((call) => call.includes(' play ')).map((c) => c.split(' ')[0]);
/** Lets what waits for a seek run. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('load', () => {
  test('writes each noise to the cache folder, in a file named after it', async () => {
    await createNoises().load('5', { click: wav('tick'), menuDown: wav('menu') });
    expect([...disk.files.keys()].sort()).toEqual([
      'file:///cache/click.wav',
      'file:///cache/menuDown.wav',
    ]);
    expect(disk.files.get('file:///cache/click.wav')).toBe('RIFF\0\0\0\0WAVEtick');
    expect(players.map(({ uri }) => uri)).toContain('file:///cache/click.wav');
    expect(players.every(({ uri }) => uri.startsWith('file:///cache/'))).toBe(true);
  });

  test('writes no file for a name that is not a noise', async () => {
    const wavs = { '../documents/library': wav('x'), song: wav('y'), hold: wav('hold') };
    await createNoises().load('5', wavs as Partial<Record<NoiseName, string>>);
    expect([...disk.files.keys()]).toEqual(['file:///cache/hold.wav']);
    expect(players).toHaveLength(1);
  });

  test('makes the players before the first noise, several of them for the click', async () => {
    const noises = createNoises();
    await noises.load('5', { click: wav('tick'), hold: wav('hold') });
    expect(players.filter(({ uri }) => uri.endsWith('/click.wav'))).toHaveLength(4);
    expect(players.filter(({ uri }) => uri.endsWith('/hold.wav'))).toHaveLength(1);
    noises.make('click');
    noises.make('hold');
    await settle();
    expect(played()).toEqual(['tick', 'hold']);
    expect(players).toHaveLength(5);
  });

  test.each([
    ['text that is not base64', 'not base64!'],
    ['base64 that is not a WAV file', btoa('ID3 and then something else')],
  ])('leaves out %s, and keeps the others', async (_what, bad) => {
    const noises = createNoises();
    await noises.load('5', { click: bad, selectDown: bad, hold: wav('hold') });
    noises.make('click');
    noises.make('selectDown');
    noises.make('hold');
    await settle();
    expect([...disk.files.keys()]).toEqual(['file:///cache/hold.wav']);
    expect(played()).toEqual(['hold']);
    expect(reportProblem).toHaveBeenCalledTimes(1);
    expect(reportProblem).toHaveBeenCalledWith({ code: 'sound-failed', format: 'wav' });
  });

  test('leaves out a noise whose file cannot be written', async () => {
    disk.before = (_operation, name) => {
      if (name === 'file:///cache/click.wav') throw new Error('No space left');
    };
    const noises = createNoises();
    await noises.load('5', { click: wav('tick'), hold: wav('hold') });
    noises.make('click');
    noises.make('hold');
    await settle();
    expect(played()).toEqual(['hold']);
  });

  test('gives the same players the sounds of another model, and drops none', async () => {
    const noises = createNoises();
    await noises.load('5', { click: wav('five'), selectDown: wav('select5') });
    const before = players.length;
    await noises.load('3', { click: wav('three') });
    noises.make('click');
    // The third generation's buttons have no noise: the fifth's must not be heard.
    noises.make('selectDown');
    await settle();
    expect(played()).toEqual(['three']);
    expect(players).toHaveLength(before);
    for (const player of players) expect(player.remove).not.toHaveBeenCalled();
  });

  test('sounds nothing when another model is loaded after noises have played', async () => {
    const noises = createNoises();
    await noises.load('5', { click: wav('five'), selectDown: wav('select5') });
    noises.make('click');
    noises.make('selectDown');
    await settle();
    calls = [];
    await noises.load('3', { click: wav('three'), selectDown: wav('select3') });
    await settle();
    expect(played()).toEqual([]);
  });

  test('ends with the model asked for last, when one is asked for while another loads', async () => {
    const noises = createNoises();
    const first = noises.load('5', { click: wav('five'), selectDown: wav('select5') });
    const second = noises.load('3', { click: wav('three') });
    await Promise.all([first, second]);
    noises.make('click');
    noises.make('selectDown');
    await settle();
    expect(played()).toEqual(['three']);
  });
});

describe('make', () => {
  test('does nothing before the noises have arrived', () => {
    createNoises().make('click');
    expect(calls).toEqual([]);
  });

  // A player that has played stays at its end, and on iPhone a seek is not done when it is asked.
  test('plays once the player is back at its start', async () => {
    const noises = createNoises();
    await noises.load('5', { hold: wav('hold') });
    let rewound = () => {};
    players[0]?.seekTo.mockImplementationOnce((seconds) => {
      calls.push(`0 seekTo ${seconds}`);
      return new Promise<void>((resolve) => {
        rewound = resolve;
      });
    });
    noises.make('hold');
    await settle();
    expect(calls).toEqual(['0 seekTo 0']);
    rewound();
    await settle();
    expect(calls).toEqual(['0 seekTo 0', '0 play hold']);
  });

  test('takes the click players in turn, so that quick clicks overlap', async () => {
    const noises = createNoises();
    await noises.load('5', { click: wav('tick') });
    for (let i = 0; i < 6; i += 1) noises.make('click');
    await settle();
    expect(voices()).toEqual(['0', '1', '2', '3', '0', '1']);
  });

  test.each(['seekTo', 'play'] as const)('does not fail when %s does', async (step) => {
    const noises = createNoises();
    await noises.load('5', { hold: wav('hold') });
    if (step === 'seekTo') players[0]?.seekTo.mockRejectedValueOnce(new Error('gone'));
    else {
      players[0]?.play.mockImplementationOnce(() => {
        throw new Error('gone');
      });
    }
    expect(() => noises.make('hold')).not.toThrow();
    await settle();
    expect(reportProblem).toHaveBeenCalledWith({ code: 'sound-failed', format: 'wav' });
  });
});

describe('the music', () => {
  test('goes on as it was through 100 noises', async () => {
    const phone = fakePlaylist();
    const player = createPlayer((id) => ({ uri: `file:///music/${id}` }), phone);
    const list = ['demo:0', 'demo:1'] as SongId[];
    player.play(1, { source: list, list }, 0, { seconds: 12, playing: true, repeat: 'off' });
    const noises = createNoises();
    await noises.load('5', { click: wav('tick'), selectDown: wav('down') });
    const before = player.now();
    const asked = [...phone.calls];

    for (let i = 0; i < 100; i += 1) noises.make(i % 2 ? 'click' : 'selectDown');
    await settle();

    expect(played()).toHaveLength(100);
    expect(player.now()).toEqual(before);
    expect(player.now()?.status).toMatchObject({ id: 'demo:0', seconds: 12, playing: true });
    expect(phone.calls).toEqual(asked);
    expect(setAudioModeAsync).not.toHaveBeenCalled();
    expect(createAudioPlaylist).not.toHaveBeenCalled();
  });

  // On iPhone a player that ends otherwise closes the audio session when nothing sounds at that
  // moment, as between two songs. On Android it would keep the sound from other apps for good.
  test.each([
    ['ios', true],
    ['android', false],
  ] as const)('on %s a noise keeps the audio session: %s', async (os, keeps) => {
    const replaced = jest.replaceProperty(Platform, 'OS', os);
    await createNoises().load('5', { hold: wav('hold') });
    expect(createAudioPlayer).toHaveBeenCalledWith(
      { uri: 'file:///cache/hold.wav' },
      { keepAudioSessionActive: keeps },
    );
    replaced.restore();
  });
});
