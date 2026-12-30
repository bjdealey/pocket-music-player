// The app's music: a queue of songs on the phone's own player, which goes from song to song without
// JavaScript or the page (spec/interfaces.md, "Playback in the app"). The app's audio is the clock.
import {
  placeInQueue,
  type QueueWindow,
  type Repeat,
  type SongId,
  type Status,
  topUp,
  windowOf,
} from '@pocket-music-player/shared';
import type { Playlist, Source } from './playlist';

export type Start = { seconds: number; playing: boolean; repeat: Repeat };
/** `playing` is what is wanted: true too while a song loads. */
export type PlayerStatus = Status & { ended: boolean };
type Queue = { source: readonly SongId[]; list: readonly SongId[] };

export type Player = {
  play(seq: number, queue: Queue, index: number, at: Start): void;
  move(seq: number, index: number, id: SongId, at: Start): void;
  stop(seq: number): void;
  /** For a page that starts while something plays: `FromApp['now']`. */
  now(): { status: Status; list: SongId[]; source: SongId[]; sleepAt: number | null } | null;
  setLoudness(value: number): void;
  subscribe(hear: (status: PlayerStatus) => void): () => void;
};

/** What the phone gets for a song without a source, so that the songs after it keep their places. */
const MISSING: Source = { uri: 'file:///missing' };

type Held = { source: SongId[]; list: SongId[]; window: QueueWindow };

export function createPlayer(
  lookup: (id: SongId) => Source | undefined,
  playlist: Playlist,
): Player {
  const listeners = new Set<(status: PlayerStatus) => void>();
  let held: Held | null = null;
  /** The window's index of the current song. */
  let current = 0;
  let seq = 0;
  let repeat: Repeat = 'off';
  let wanted = false;
  let ended = false;
  let seconds = 0;
  let duration = 0;
  /** The number of the last seek, while the phone hasn't finished it. */
  let seeking: number | null = null;
  let seeks = 0;

  // Once nothing is held, `now` gives a new page no seq to start above, so any one is taken.
  const isNewer = (next: number) => !held || ended || next > seq;
  const sourceOf = (id: SongId) => lookup(id) ?? MISSING;
  const placeOf = ({ list, window }: Held) => placeInQueue(list, window, current) as number;

  function statusOf(queue: Held): Status {
    const index = placeOf(queue);
    const id = queue.list[index] as SongId;
    return { seq, index, id, seconds, duration, playing: wanted };
  }

  function tell(queue: Held): void {
    const status = { ...statusOf(queue), ended };
    for (const hear of listeners) hear(status);
  }

  /** Makes the window's index `index` current, with nothing known yet of its song. */
  function begin(index: number): void {
    current = index;
    seeking = null;
    seconds = 0;
    duration = 0;
  }

  /** Within one window, the same index is the same song. */
  function select(index: number): void {
    if (index !== current) begin(index);
  }

  /** Makes what the window holds after the current song follow the queue and Repeat. */
  function fit({ list, window }: Held): void {
    if (repeat !== 'all') {
      const place = placeInQueue(list, window, current) as number;
      const length = current + list.length - place;
      while (window.songs.length > length) {
        window.songs.pop();
        playlist.remove(window.songs.length);
      }
    }
    for (const id of topUp(list, window, current, repeat)) {
      window.songs.push(id);
      playlist.add(sourceOf(id));
    }
  }

  function makeAnew(queue: Held, index: number): void {
    queue.window = windowOf(queue.list, index);
    playlist.clear();
    for (const id of queue.window.songs) playlist.add(sourceOf(id));
    // The list is new, so what was known is of another song, even at the same index.
    begin(index - queue.window.start);
    fit(queue);
    playlist.skipTo(current);
  }

  /** The window's index nearest to the current one that has this place of the queue. */
  function inWindow({ list, window }: Held, index: number): number | undefined {
    let nearest: number | undefined;
    window.songs.forEach((_, i) => {
      if (placeInQueue(list, window, i) !== index) return;
      if (nearest === undefined || Math.abs(i - current) <= Math.abs(nearest - current)) {
        nearest = i;
      }
    });
    return nearest;
  }

  function seek(to: number): void {
    const mine = ++seeks;
    seeking = mine;
    seconds = to;
    void playlist.seekTo(to).then(() => {
      if (seeking === mine) seeking = null;
    });
  }

  /** Takes the phone to the place `index` of the queue: within the window, or with a new one. */
  function go(queue: Held, next: number, index: number, at: Start, target?: number): void {
    const hadEnded = ended;
    seq = next;
    repeat = at.repeat;
    wanted = at.playing;
    ended = false;
    // Before going elsewhere, so that nothing of it is heard.
    if (!at.playing) playlist.pause();
    playlist.setRepeatOne(repeat === 'one');
    if (target === undefined) {
      makeAnew(queue, index);
    } else {
      // The phone may have gone on before it could say so, so it is asked where it is. A list that has
      // played to its end needs the skip to start again.
      if (target !== playlist.state().index || hadEnded) playlist.skipTo(target);
      select(target);
      fit(queue);
    }
    seek(at.seconds);
    if (at.playing) playlist.play();
    tell(queue);
  }

  // The phone went on by itself: to the next song, to a pause or to the end.
  playlist.subscribe((change) => {
    if (!held) return;
    const state = playlist.state();
    if (state.index >= 0 && state.index < held.window.songs.length && state.index !== current) {
      select(state.index);
      fit(held);
    }
    // After the end only the system can start it again.
    if (ended && !state.playing) return;
    const over =
      change.ended &&
      current === held.window.songs.length - 1 &&
      // An "end" from before the last command can arrive when another song already plays.
      !(state.playing && state.duration - state.seconds > 1);
    ended = over;
    if (over) {
      wanted = false;
      seconds = duration;
      playlist.pause();
    } else if (!state.loading) {
      // A pause by the system, or going on: the app never starts it again itself.
      wanted = state.playing;
      duration = state.duration;
      if (seeking === null) seconds = state.seconds;
    }
    tell(held);
  });

  return {
    play(next, { source, list }, index, at) {
      if (!isNewer(next) || list[index] === undefined) return;
      held = { source: [...source], list: [...list], window: { start: 0, songs: [] } };
      go(held, next, index, at);
    },
    move(next, index, id, at) {
      if (!held || !isNewer(next) || held.list[index] !== id) return;
      go(held, next, index, at, inWindow(held, index));
    },
    stop(next) {
      if (!held || !isNewer(next)) return;
      held = null;
      seeking = null;
      ended = false;
      playlist.clear();
    },
    now() {
      if (!held || ended) return null;
      return {
        status: statusOf(held),
        list: [...held.list],
        source: [...held.source],
        sleepAt: null,
      };
    },
    setLoudness(value) {
      if (!Number.isNaN(value)) playlist.setVolume(Math.min(1, Math.max(0, value)));
    },
    subscribe(hear) {
      listeners.add(hear);
      return () => {
        listeners.delete(hear);
      };
    },
  };
}
