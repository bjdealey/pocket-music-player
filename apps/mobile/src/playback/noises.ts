// The noises of the case (spec/SPEC.md, R2): ready AudioPlayers of expo-audio with the sounds of the
// model shown. Only this file plays noises, so that another package could take its place. It never
// sets the audio mode: the one of the music's player holds for these too (playlist.ts), so in
// iPhone's silent mode both are heard, and Android gives them the sound the music already has.
import { NOISES, type NoiseName } from '@pocket-music-player/shared';
import { type AudioPlayer, createAudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { reportProblem } from '../report';

export type Noises = {
  /** Takes the sounds of a model, as base64 WAV files. A noise it has none for is silent. */
  load(model: string, wavs: Partial<Record<NoiseName, string>>): Promise<void>;
  make(name: NoiseName): void;
};

/** Clicks come quicker than one ends, so they have several players to take in turn. */
const CLICK_PLAYERS = 4;

type Voice = { players: AudioPlayer[]; next: number };

const failed = () => reportProblem({ code: 'sound-failed', format: 'wav' });

function isWav(base64: string): boolean {
  // atob throws on what is not base64.
  const bytes = atob(base64);
  return bytes.startsWith('RIFF') && bytes.slice(8, 12) === 'WAVE';
}

function createVoice(name: NoiseName, source: { uri: string }): Voice {
  // On iPhone a player that ends closes the audio session if nothing sounds at that moment, as
  // between two songs, so it is told to keep it (expo-audio's AudioModule.swift). On Android that
  // would keep the audio focus from other apps for good.
  const options = { keepAudioSessionActive: Platform.OS === 'ios' };
  const length = name === 'click' ? CLICK_PLAYERS : 1;
  return { players: Array.from({ length }, () => createAudioPlayer(source, options)), next: 0 };
}

export function createNoises(): Noises {
  // Players are never removed: on iPhone that too can close the audio session.
  const voices = new Map<NoiseName, Voice>();
  /** The noises of the model last asked for that are ready. */
  const ready = new Set<NoiseName>();
  let last: Promise<void> = Promise.resolve();

  async function prepare(name: NoiseName, wav: string): Promise<void> {
    if (!isWav(wav)) throw new Error('Not a WAV file');
    const file = new File(Paths.cache, `${name}.wav`);
    await file.write(wav, { encoding: 'base64' });
    const source = { uri: file.uri };
    const voice = voices.get(name);
    if (!voice) {
      voices.set(name, createVoice(name, source));
      return;
    }
    for (const player of voice.players) {
      // On Android a player that has ended still means to play, so a new source would sound at once
      // (expo-audio's AudioModule.kt: `replace` leaves `playWhenReady` as it was).
      player.pause();
      player.replace(source);
    }
  }

  async function fill(wavs: Partial<Record<NoiseName, string>>): Promise<void> {
    ready.clear();
    let complete = true;
    // Only these names, so that no other becomes a file.
    for (const name of NOISES) {
      const wav = wavs[name];
      if (wav === undefined) continue;
      try {
        await prepare(name, wav);
        ready.add(name);
      } catch {
        // Reported below, once for all of the model's sounds.
        complete = false;
      }
    }
    if (!complete) failed();
  }

  return {
    // One after the other, since every model's sounds go to the same files.
    load(_model, wavs) {
      // Never rejects: `fill` reports what fails.
      last = last.then(() => fill(wavs));
      return last;
    },
    make(name) {
      const voice = ready.has(name) ? voices.get(name) : undefined;
      if (!voice) return;
      const player = voice.players[voice.next] as AudioPlayer;
      voice.next = (voice.next + 1) % voice.players.length;
      // A player that has played stays at its end. On iPhone `play` would not wait for the seek by
      // itself (expo-audio's AudioModule.swift: only `seekTo` is asynchronous).
      void player
        .seekTo(0)
        .then(() => player.play())
        .catch(failed);
    },
  };
}
