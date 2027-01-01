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
  type WindowSize,
  without,
} from '@pocket-music-player/shared';
import { reportProblem } from '../report';
import { createLockScreen } from './lockScreen';
import type { Details, Playlist, PlaylistState, Source } from './playlist';

export type Start = { seconds: number; playing: boolean; repeat: Repeat };
/** `playing` is what is wanted: true too while a song loads. */
export type PlayerStatus = Status & { ended: boolean };
type Queue = { source: readonly SongId[]; list: readonly SongId[] };

/** What the Player tells the library of the songs it has tried. */
export type Marks = {
  markUnplayable(id: SongId): Promise<void>;
  markPlayable(id: SongId): Promise<void>;
  /** The length that the phone's player has. */
  correctSeconds(id: SongId, seconds: number): Promise<void>;
};

const NO_MARKS: Marks = {
  markUnplayable: async () => {},
  markPlayable: async () => {},
  correctSeconds: async () => {},
};

export type Player = {
  play(seq: number, queue: Queue, index: number, at: Start): void;
  move(seq: number, index: number, id: SongId, at: Start): void;
  stop(seq: number): void;
  /** Gives up the queue, whatever its `seq`: its songs are gone (spec R3.9). */
  drop(): void;
  /** For a page that starts while something plays: `FromApp['now']`. */
  now(): { status: Status; list: SongId[]; source: SongId[]; sleepAt: number | null } | null;
  setLoudness(value: number): void;
  /**
   * When the Sleep Timer runs out, or no timer. From then on the music is paused. The time is kept
   * for a page that starts again, until the page or the system goes on with the music.
   */
  setSleep(at: number | null): void;
  /**
   * These songs were removed: they leave the queue. If the current one goes, the next that is left
   * takes its place, playing or paused as before. With none left from there on, the first is held
   * paused, or with Repeat All it goes on.
   */
  forget(ids: ReadonlySet<SongId>): void;
  subscribe(hear: (status: PlayerStatus) => void): () => void;
};

/** How long a song may keep the music waiting before it is skipped, in ms (spec R4.7). */
const PATIENCE = 10_000;
/**
 * The most that one look adds to that time. While the app is held up, as by a call, nothing looks,
 * and that time doesn't count.
 */
const LOOK = 1000;

const KINDS = ['mp3', 'm4a', 'flac', 'wav'] as const;
/** For Sentry: the kind of file alone, never its name. */
const kindOf = (uri: string) => KINDS.find((kind) => uri.endsWith(`.${kind}`)) ?? 'other';

/** What the phone gets for a song without a source, so that the songs after it keep their places. */
const MISSING: Source = { uri: 'file:///missing' };

/** Invented songs' files are made when needed, and few are kept, so the phone is given few. */
const INVENTED: WindowSize = { before: 1, after: 3, low: 2 };
/** The steps from the current song to those of that window, the most needed first. */
const NEAR = [0, 1, -1, 2, 3];
/** None for songs of one's own, whose window is the usual one. A queue holds only one kind. */
const sizeOf = (list: readonly SongId[]) => (list[0]?.startsWith('demo:') ? INVENTED : undefined);

type Held = { source: SongId[]; list: SongId[]; window: QueueWindow };

/**
 * At the front of the phone's list with songs of the queue before it: "previous" on the lock screen or
 * on headphones would stop there, so the window is made anew.
 */
const atFront = ({ window }: Held, index: number) => index === 0 && window.start > 0;

/**
 * `lookup` gives a song's source. An invented song's file is made by it, and `hold` is told which
 * songs' files must stay, before it is asked for others. `detailsOf` gives what the lock screen shows.
 * `marks` hears which songs can and can't be played.
 */
export function createPlayer(
  lookup: (id: SongId) => Source | undefined,
  playlist: Playlist,
  hold: (ids: readonly SongId[]) => void = () => {},
  detailsOf: (id: SongId) => Details | undefined = () => undefined,
  marks: Marks = NO_MARKS,
): Player {
  const lockScreen = createLockScreen(detailsOf, playlist);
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
  let sleepAt: number | null = null;
  /** The Sleep Timer's time has come, and the music was paused for it. */
  let slept = false;
  /** The phone's player was made anew and is empty, so the window has to be made anew too. */
  let empty = false;
  /** How long the current song has been waited for, in ms, and when that was last looked at. */
  let waited = 0;
  let lookedAt: number | null = null;
  let nextLook: ReturnType<typeof setTimeout> | undefined;
  /** The queue's places that couldn't be played since a song did or the listener chose one. */
  const tried = new Set<number>();
  /** The first songs that couldn't be played, for the one report of them. */
  let failures: { format: ReturnType<typeof kindOf>; count: number } | undefined;
  let reported = false;
  /** The current song has played in this turn of it, and this length of it was told. */
  let played = false;
  let told = 0;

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
    // Before the listeners, and also in the background: the lock screen is what shows then.
    if (ended) lockScreen.hide();
    else lockScreen.show(status.id);
    for (const hear of listeners) hear(status);
    watch();
  }

  /**
   * Sees how long the current song has kept the music waiting, and skips it after 10 seconds. It looks
   * again by itself, and at each status: in the background there may be no timers.
   */
  function watch(): void {
    clearTimeout(nextLook);
    const now = Date.now();
    if (lookedAt !== null) waited += Math.min(now - lookedAt, LOOK);
    lookedAt = null;
    // Paused, also by an interruption, the song is not waited for, and its time starts anew.
    const state = held && wanted && !empty ? playlist.state() : null;
    if (!held || !state?.loading) {
      waited = 0;
      return;
    }
    const left = PATIENCE - waited;
    // Not while the phone is on a song that it has yet to tell of.
    if (left <= 0 && state.index === current) return skip(held);
    lookedAt = now;
    nextLook = setTimeout(watch, left > 0 ? Math.min(left, LOOK) : LOOK);
  }

  /** Once a session, so that a library of broken files makes one event. */
  function report(): void {
    if (!failures || reported) return;
    reported = true;
    reportProblem({ code: 'song-unplayable', format: failures.format }, failures.count);
  }

  function setTimer(at: number | null): void {
    sleepAt = at;
    slept = false;
  }

  const isDue = () => sleepAt !== null && Date.now() >= sleepAt;

  /** Pauses the music when the Sleep Timer's time has come, once. Whether it has just done so. */
  function sleep(): boolean {
    if (slept || !isDue()) return false;
    slept = true;
    wanted = false;
    playlist.pause();
    return true;
  }

  /** Makes the window's index `index` current, with nothing known yet of its song. */
  function begin(index: number): void {
    current = index;
    seeking = null;
    seconds = 0;
    duration = 0;
    waited = 0;
    lookedAt = null;
    played = false;
    told = 0;
  }

  /** Within one window, the same index is the same song. */
  function select(index: number): void {
    if (index !== current) begin(index);
  }

  /**
   * Sees that the invented songs around the current one have their files: those the phone can go to,
   * also back, where a file may have made room for others.
   */
  function ready({ list, window }: Held): void {
    if (!sizeOf(list)) return;
    const near = NEAR.flatMap((step) => window.songs[current + step] ?? []);
    hold(near);
    for (const id of near) lookup(id);
  }

  /** Makes what the window holds after the current song follow the queue and Repeat. */
  function fit(queue: Held): void {
    const { list, window } = queue;
    const size = sizeOf(list);
    // After the phone has gone back, more invented songs are ahead than are sure to have files.
    let length = size ? current + size.after + 1 : Infinity;
    if (repeat !== 'all') {
      const place = placeInQueue(list, window, current) as number;
      length = Math.min(length, current + list.length - place);
    }
    while (window.songs.length > length) {
      window.songs.pop();
      playlist.remove(window.songs.length);
    }
    const added = topUp(list, window, current, repeat, size);
    window.songs.push(...added);
    ready(queue);
    for (const id of added) playlist.add(sourceOf(id));
  }

  function makeAnew(queue: Held, index: number): void {
    const size = sizeOf(queue.list);
    // Invented songs only up to the current one: `fit` adds those after it, once it plays.
    queue.window = windowOf(queue.list, index, size && { ...size, after: 0 });
    playlist.clear();
    empty = false;
    // The list is new, so what was known is of another song, even at the same index.
    begin(index - queue.window.start);
    ready(queue);
    for (const id of queue.window.songs) playlist.add(sourceOf(id));
    playlist.skipTo(current);
  }

  /** The window's index nearest to the current one that has this place of the queue. */
  function inWindow({ list, window }: Held, index: number): number | undefined {
    const size = sizeOf(list);
    let nearest: number | undefined;
    window.songs.forEach((_, i) => {
      // An invented song further off may have no file, so the window is made anew for it.
      if (size && (i < current - size.before || i > current + size.after)) return;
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
    // Never rejects: the playlist reports a seek that fails.
    void playlist.seekTo(to).then(() => {
      if (seeking === mine) seeking = null;
    });
  }

  /** Takes the phone to the place `index` of the queue: within the window, or with a new one. */
  function go(queue: Held, next: number, index: number, at: Start, target?: number): void {
    const hadEnded = ended;
    // A timer that ran out while nothing was to play is over once the listener goes on.
    if (!wanted && isDue()) setTimer(null);
    seq = next;
    repeat = at.repeat;
    wanted = at.playing;
    ended = false;
    // What the listener chooses is tried, whatever couldn't be played before.
    tried.clear();
    // Before going elsewhere, so that nothing of it is heard.
    if (!at.playing) playlist.pause();
    playlist.setRepeatOne(repeat === 'one');
    if (target === undefined || empty || atFront(queue, target)) {
      makeAnew(queue, index);
    } else {
      // The phone may have gone on before it could say so, so it is asked where it is. A list that has
      // played to its end needs the skip to start again.
      if (target !== playlist.state().index || hadEnded) playlist.skipTo(target);
      select(target);
    }
    seek(at.seconds);
    if (at.playing) playlist.play();
    // After `play`: writing the files of invented songs takes a while, and the song sounds meanwhile.
    fit(queue);
    tell(queue);
  }

  function drop(): void {
    held = null;
    seeking = null;
    ended = false;
    wanted = false;
    lockScreen.hide();
    playlist.clear();
    report();
    watch();
  }

  /**
   * A new window around the place `index` of the queue, at `at` seconds of its song, playing or not.
   * It is no act of the page's or the listener's on the music, so it changes nothing else.
   */
  function renew(queue: Held, index: number, at: number, playing: boolean): void {
    makeAnew(queue, index);
    seek(at);
    if (playing) playlist.play();
    fit(queue);
  }

  /** Takes the songs after the current one out of the phone's list, which plays on as it is. */
  function cut({ list, window }: Held, ids: ReadonlySet<SongId>, index: number): void {
    for (let i = window.songs.length - 1; i > current; i--) {
      if (!ids.has(window.songs[i] as SongId)) continue;
      window.songs.splice(i, 1);
      playlist.remove(i);
    }
    // The current song keeps its index in the window, and its place in the queue may be a new one.
    window.start = (((index - current) % list.length) + list.length) % list.length;
  }

  /** The places of `tried` in the queue as it is without these songs, before it is replaced. */
  function moveTried(list: readonly SongId[], ids: ReadonlySet<SongId>): void {
    const left = [...tried].filter((place) => !ids.has(list[place] as SongId));
    tried.clear();
    for (const place of left) tried.add(without(list, place, ids).index as number);
  }

  function leaveOut(queue: Held, ids: ReadonlySet<SongId>): void {
    queue.source = queue.source.filter((id) => !ids.has(id));
    if (!queue.list.some((id) => ids.has(id))) return;
    // The page has given up a queue that has ended, so there is nothing to keep it for.
    if (ended) return drop();

    // The phone may have gone on before it could say so.
    const state = playlist.state();
    if (state.index >= 0 && state.index < queue.window.songs.length) {
      select(state.index);
      if (seeking === null && !state.loading) {
        seconds = state.seconds;
        duration = state.duration;
      }
    }

    const place = placeOf(queue);
    const rest = without(queue.list, place, ids);
    if (rest.list.length === 0) return drop();
    const went = ids.has(queue.list[place] as SongId);
    const goneBefore = queue.window.songs.slice(0, current).some((id) => ids.has(id));
    const wasAtFront = atFront(queue, current);
    // With none left from here on it is the first, where the music stops but for Repeat All.
    if (rest.index === undefined && repeat !== 'all') wanted = false;
    const index = rest.index ?? 0;
    moveTried(queue.list, ids);
    queue.list = rest.list;

    // Songs can't be taken out in front of the one that plays: on iPhone that starts it again from
    // its beginning. So the list is made anew, at the same place in the song.
    if (went || goneBefore || wasAtFront) {
      renew(queue, index, went ? 0 : seconds, wanted);
    } else {
      cut(queue, ids, index);
      fit(queue);
    }
    tell(queue);
  }

  /** The phone's player may play nothing more, so another takes its place. */
  function replace(): void {
    playlist.reset();
    playlist.setRepeatOne(repeat === 'one');
    empty = true;
  }

  /**
   * The current song can't be played: it is marked, and the queue goes on. After one round in which
   * no song could, or at the queue's end, the music stops.
   */
  function skip(queue: Held): void {
    const index = placeOf(queue);
    const id = queue.list[index] as SongId;
    // No mark rejects: the library reports what it can't write.
    void marks.markUnplayable(id);
    if (!reported) {
      failures ??= { format: kindOf(sourceOf(id).uri), count: 0 };
      failures.count++;
    }
    tried.add(index);
    replace();
    // Repeat One too goes on to the next song, and round.
    const after = index + 1;
    const next = after === queue.list.length && repeat !== 'off' ? 0 : after;
    if (next === queue.list.length || tried.size === queue.list.length) {
      wanted = false;
      ended = true;
      seconds = 0;
      report();
    } else {
      // A Sleep Timer that ran out meanwhile still holds.
      sleep();
      makeAnew(queue, next);
      if (wanted) playlist.play();
      fit(queue);
    }
    tell(queue);
  }

  /** The current song is loaded: the library learns its length, and once it sounds, that it plays. */
  function learn(queue: Held, state: PlaylistState): void {
    const id = queue.list[placeOf(queue)] as SongId;
    if (state.duration > 0 && state.duration !== told) {
      told = state.duration;
      // Never rejects, as above.
      void marks.correctSeconds(id, told);
    }
    if (!state.playing || played) return;
    played = true;
    tried.clear();
    report();
    // Never rejects, as above.
    void marks.markPlayable(id);
  }

  // The phone went on by itself: to the next song, to a pause or to the end.
  playlist.subscribe((change) => {
    if (!held || empty) return;
    const state = playlist.state();
    const inList = state.index >= 0 && state.index < held.window.songs.length;
    if (change.failed !== undefined) {
      // After the end, a new list is made for whatever comes next.
      if (ended) return replace();
      if (inList) select(state.index);
      if (change.failed === current) return skip(held);
      // The song that failed has been left already. The present one goes on, on a new player.
      replace();
      renew(held, placeOf(held), seconds, wanted);
      return tell(held);
    }
    if (inList && state.index !== current) {
      select(state.index);
      // "Previous" has brought the phone to the list's front.
      if (!ended && atFront(held, current)) {
        renew(held, placeOf(held), state.seconds, state.loading ? wanted : state.playing);
      } else {
        fit(held);
      }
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
      if (state.index === current) learn(held, state);
    }
    // Music that plays after the timer paused it was started again since: that timer is over.
    if (slept && wanted) setTimer(null);
    // Looked at here, as a JavaScript timer would stop in the background.
    sleep();
    tell(held);
  });

  return {
    play(next, { source, list }, index, at) {
      // A page that was given nothing of the music numbers from the start, with a queue as its
      // first message: the page before it may have left a higher seq behind.
      if (!(isNewer(next) || next === 1) || list[index] === undefined) return;
      held = { source: [...source], list: [...list], window: { start: 0, songs: [] } };
      go(held, next, index, at);
    },
    move(next, index, id, at) {
      if (!held || !isNewer(next) || held.list[index] !== id) return;
      go(held, next, index, at, inWindow(held, index));
    },
    stop(next) {
      if (held && isNewer(next)) drop();
    },
    drop() {
      if (held) drop();
    },
    now() {
      if (!held || ended) return null;
      return {
        status: statusOf(held),
        list: [...held.list],
        source: [...held.source],
        sleepAt,
      };
    },
    setLoudness(value) {
      if (!Number.isNaN(value)) playlist.setVolume(Math.min(1, Math.max(0, value)));
    },
    setSleep(at) {
      setTimer(at);
      // With no queue there is nothing to pause.
      if (held && sleep()) tell(held);
    },
    forget(ids) {
      if (held) leaveOut(held, ids);
    },
    subscribe(hear) {
      listeners.add(hear);
      return () => {
        listeners.delete(hear);
      };
    },
  };
}
