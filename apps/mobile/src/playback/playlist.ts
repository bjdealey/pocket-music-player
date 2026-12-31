// The phone's player: one AudioPlaylist of expo-audio. Only this file touches it, so that another
// package could take its place.
import { createAudioPlaylist, setAudioModeAsync } from 'expo-audio';
import { reportProblem } from '../report';

/** What plays. Only `uri` is needed to play; the rest tells of the song, as far as it is known. */
export type Source = {
  uri: string;
  title?: string;
  artist?: string;
  album?: string;
  /** The file of the cover. */
  cover?: string;
};

export type PlaylistState = {
  /** The list's index of the current song. */
  index: number;
  seconds: number;
  /** 0 while it isn't known. */
  duration: number;
  playing: boolean;
  /** The current song isn't ready, so `playing` says nothing of what is wanted. */
  loading: boolean;
};

/** `ended`: the list's last song has just played to its end. */
export type PlaylistChange = { ended: boolean };

/** A list of songs that plays from one to the next by itself. */
export type Playlist = {
  /** At the end of the list. */
  add(source: Source): void;
  remove(index: number): void;
  /** Empties the list, and pauses. */
  clear(): void;
  skipTo(index: number): void;
  /** In the current song. Never rejects. */
  seekTo(seconds: number): Promise<void>;
  play(): void;
  pause(): void;
  /** The current song again and again. */
  setRepeatOne(on: boolean): void;
  /** 0 to 1. */
  setVolume(value: number): void;
  state(): PlaylistState;
  /** Told at each change, and twice a second while playing, also in the background. */
  subscribe(hear: (change: PlaylistChange) => void): () => void;
};

const failed = () => reportProblem({ code: 'sound-failed', format: 'other' });
const finite = (value: number) => (Number.isFinite(value) ? value : 0);

export function createPlaylist(): Playlist {
  // Music goes on with the ringer off and in the background. It takes the sound for itself, so that
  // a call pauses it. Nothing is ever recorded.
  setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode: 'doNotMix',
    allowsRecording: false,
    allowsBackgroundRecording: false,
  }).catch(failed);
  const native = createAudioPlaylist({ sources: [], updateInterval: 500, loop: 'none' });

  return {
    add: (source) => native.add(source),
    remove: (index) => native.remove(index),
    clear: () => native.clear(),
    skipTo: (index) => native.skipTo(index),
    seekTo: (seconds) => native.seekTo(seconds).catch(failed),
    play: () => native.play(),
    pause: () => native.pause(),
    setRepeatOne: (on) => {
      native.loop = on ? 'single' : 'none';
    },
    setVolume: (value) => {
      native.volume = value;
    },
    state: () => {
      const status = native.currentStatus;
      return {
        index: status.currentIndex,
        seconds: finite(status.currentTime),
        duration: finite(status.duration),
        playing: status.playing,
        loading: status.isBuffering || !status.isLoaded,
      };
    },
    subscribe: (hear) => {
      // Android also says "just finished" when the list is emptied: there was no song to end.
      const listening = native.addListener('playlistStatusUpdate', (status) =>
        hear({ ended: status.didJustFinish && status.trackCount > 0 }),
      );
      return () => listening.remove();
    },
  };
}
