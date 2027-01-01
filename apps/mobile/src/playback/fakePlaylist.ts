// A playlist for tests: it keeps what the player tells it, and does what a phone would do on request.
import type { Details, Playlist, PlaylistChange, Source } from './playlist';

export type FakePlaylist = Playlist & {
  readonly sources: readonly Source[];
  /** The player's calls, such as 'clear' or 'skipTo 3'. Adding songs and the volume aren't listed. */
  readonly calls: string[];
  readonly volume: number;
  readonly repeatOne: boolean;
  /** What the lock screen was given, in order. Null: the controls went. */
  readonly lockScreen: readonly (Details | null)[];
  /** While true the song isn't ready: nothing sounds, whatever was asked. */
  loading: boolean;
  /** The addresses of songs that never get ready, and say nothing of it. */
  readonly never: Set<string>;
  /**
   * The current song gives an error, as Android tells it. From then on the phone's player plays
   * nothing, until it is made anew.
   */
  fail(): void;
  /** The length the phone has of each song. */
  duration: number;
  /** Seeks finish at once, unless this is true. Then `seeked` finishes the oldest, or all. */
  slowSeeks: boolean;
  seeked(count?: number): Promise<void>;
  /** Tells the player that something changed. */
  report(change?: Partial<PlaylistChange>): void;
  /** Time goes by. */
  tick(seconds: number): void;
  /** The current song plays to its end. `unheard`: the player hasn't been told yet. */
  finish(options?: { unheard?: boolean }): void;
  /** A call, or the lock screen: not the player's doing. */
  systemPause(): void;
  systemPlay(): void;
  /**
   * The lock screen's and headphones' other buttons, and the place in the song that is dragged there.
   * As the phone's list: at its first and last song there is nowhere to go, and nothing is told.
   */
  systemNext(): void;
  systemPrevious(): void;
  systemSeek(seconds: number): void;
};

const DURATION = 180;

export function fakePlaylist(): FakePlaylist {
  const sources: Source[] = [];
  const calls: string[] = [];
  const listeners = new Set<(change: PlaylistChange) => void>();
  const seeks: (() => void)[] = [];
  const lockScreen: (Details | null)[] = [];
  let index = 0;
  let seconds = 0;
  let asked = false;
  let volume = 1;
  let repeatOne = false;
  let dead = false;

  const report = ({ ended = false, failed }: Partial<PlaylistChange> = {}) => {
    for (const hear of listeners) hear({ ended, ...(failed !== undefined && { failed }) });
  };
  const notReady = () => fake.loading || dead || fake.never.has(sources[index]?.uri ?? '');

  const goTo = (at: number) => {
    if (at < 0 || at >= sources.length) return;
    index = at;
    seconds = 0;
    report();
  };

  const fake: FakePlaylist = {
    sources,
    calls,
    lockScreen,
    loading: false,
    slowSeeks: false,
    never: new Set<string>(),
    duration: DURATION,
    fail() {
      dead = true;
      report({ failed: index });
    },
    reset() {
      calls.push('reset');
      sources.length = 0;
      index = 0;
      seconds = 0;
      asked = false;
      dead = false;
      repeatOne = false;
    },
    get volume() {
      return volume;
    },
    get repeatOne() {
      return repeatOne;
    },
    add(source) {
      sources.push(source);
    },
    remove(at) {
      calls.push(`remove ${at}`);
      sources.splice(at, 1);
      if (at < index) index--;
    },
    clear() {
      calls.push('clear');
      sources.length = 0;
      index = 0;
      seconds = 0;
      asked = false;
    },
    skipTo(at) {
      calls.push(`skipTo ${at}`);
      index = at;
      seconds = 0;
    },
    seekTo(to) {
      calls.push(`seekTo ${to}`);
      const done = () => {
        seconds = to;
      };
      if (!fake.slowSeeks) {
        done();
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        seeks.push(() => {
          done();
          resolve();
        });
      });
    },
    async seeked(count = seeks.length) {
      for (const finishSeek of seeks.splice(0, count)) finishSeek();
      // For what waits on the seeks to run.
      await new Promise((resolve) => setImmediate(resolve));
    },
    play() {
      calls.push('play');
      asked = true;
    },
    pause() {
      calls.push('pause');
      asked = false;
    },
    setRepeatOne(on) {
      repeatOne = on;
    },
    setVolume(value) {
      volume = value;
    },
    showOnLockScreen(details) {
      lockScreen.push(details);
    },
    hideFromLockScreen() {
      lockScreen.push(null);
    },
    state() {
      return {
        index,
        seconds,
        duration: notReady() || sources.length === 0 ? 0 : fake.duration,
        playing: asked && !notReady(),
        loading: notReady(),
      };
    },
    subscribe(hear) {
      listeners.add(hear);
      return () => listeners.delete(hear);
    },
    report,
    tick(by) {
      seconds = Math.min(seconds + by, DURATION);
      report();
    },
    finish({ unheard = false } = {}) {
      const last = index + 1 >= sources.length;
      if (repeatOne) {
        seconds = 0;
      } else if (last) {
        seconds = DURATION;
        asked = false;
      } else {
        index++;
        seconds = 0;
      }
      if (!unheard) report({ ended: last && !repeatOne });
    },
    systemPause() {
      asked = false;
      report();
    },
    systemPlay() {
      asked = true;
      report();
    },
    systemNext: () => goTo(index + 1),
    systemPrevious: () => goTo(index - 1),
    systemSeek(to) {
      seconds = to;
      report();
    },
  };
  return fake;
}
