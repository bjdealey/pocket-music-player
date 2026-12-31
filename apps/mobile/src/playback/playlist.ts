// The phone's player, and its controls on the lock screen: one AudioPlaylist of expo-audio. Only
// this file touches it, so that another package could take its place.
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

/** What the lock screen shows of a song. `cover` is the address of a picture's file. */
export type Details = { title: string; artist: string; album: string; cover?: string };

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
  /**
   * The lock screen and Android's notification show this. The first call brings up their controls:
   * play, pause, next, previous and the place in the song. They and headphones act on the list.
   */
  showOnLockScreen(details: Details): void;
  /** The controls go. */
  hideFromLockScreen(): void;
  /**
   * Told at each change, also of another song becoming current, and twice a second while playing,
   * also in the background.
   */
  subscribe(hear: (change: PlaylistChange) => void): () => void;
};

/** Next and previous take the places of the seek buttons. A file's length and place show. */
const CONTROLS = {
  showNextTrack: true,
  showPreviousTrack: true,
  showSeekForward: false,
  showSeekBackward: false,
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
  let onLockScreen = false;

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
    showOnLockScreen: ({ title, artist, album, cover }) => {
      const metadata = { title, artist, albumTitle: album, ...(cover && { artworkUrl: cover }) };
      if (onLockScreen) {
        native.updateLockScreenMetadata(metadata);
      } else {
        onLockScreen = true;
        native.setActiveForLockScreen(true, metadata, CONTROLS);
      }
    },
    hideFromLockScreen: () => {
      if (!onLockScreen) return;
      onLockScreen = false;
      native.clearLockScreenControls();
    },
    subscribe: (hear) => {
      // Android also says "just finished" when the list is emptied: there was no song to end.
      const status = native.addListener('playlistStatusUpdate', (now) =>
        hear({ ended: now.didJustFinish && now.trackCount > 0 }),
      );
      const track = native.addListener('trackChanged', () => hear({ ended: false }));
      return () => {
        status.remove();
        track.remove();
      };
    },
  };
}
