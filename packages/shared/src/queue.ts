// Which songs of the queue the phone's player holds (spec/interfaces.md, "Playback in the app").
import type { Repeat } from './bridge.ts';
import type { SongId } from './songs.ts';

/** How many songs the phone's player holds on each side of the current one. */
export type WindowSize = { before: number; after: number };

/**
 * What the phone's player holds: `songs[0]` is at the place `start` of the queue, and the others
 * follow it, going round to the first of the queue after the last.
 */
export type QueueWindow = { start: number; songs: SongId[] };

const SIZE: WindowSize = { before: 10, after: 40 };
/** Songs are added when fewer than this are left ahead, or fewer than `after` if that is less. */
const LOW = 10;

const isIndex = (index: number, length: number) =>
  Number.isInteger(index) && index >= 0 && index < length;

/**
 * The window around the place `index` of the queue, where the current song is at `index - start`.
 * It is empty for an index out of range.
 */
export function windowOf(
  list: readonly SongId[],
  index: number,
  size: WindowSize = SIZE,
): QueueWindow {
  if (!isIndex(index, list.length)) return { start: 0, songs: [] };
  const start = Math.max(0, index - size.before);
  return { start, songs: list.slice(start, index + size.after + 1) };
}

/** The queue's place of the window's `index`, or none if the window doesn't hold it. */
export function placeInQueue(
  list: readonly SongId[],
  window: QueueWindow,
  index: number,
): number | undefined {
  if (list.length === 0 || !isIndex(index, window.songs.length)) return undefined;
  return (window.start + index) % list.length;
}

/**
 * The songs to add at the window's end while its `index` plays: none until few are left ahead.
 * Only Repeat All goes past the end of the queue.
 */
export function topUp(
  list: readonly SongId[],
  window: QueueWindow,
  index: number,
  repeat: Repeat,
  size: WindowSize = SIZE,
): SongId[] {
  const current = placeInQueue(list, window, index);
  const ahead = window.songs.length - 1 - index;
  if (current === undefined || ahead >= Math.min(LOW, size.after)) return [];
  const last =
    repeat === 'all' ? current + size.after : Math.min(current + size.after, list.length - 1);
  const added: SongId[] = [];
  for (let place = current + ahead + 1; place <= last; place++) {
    added.push(list[place % list.length] as SongId);
  }
  return added;
}

/**
 * The queue without the removed songs. `index` is where the current song is now, or the next one
 * that is left if it went. There is none if nothing is left from there on.
 */
export function without(
  list: readonly SongId[],
  index: number,
  ids: ReadonlySet<SongId>,
): { list: SongId[]; index: number | undefined } {
  const left = list.filter((id) => !ids.has(id));
  if (!isIndex(index, list.length)) return { list: left, index: undefined };
  const before = list.slice(0, index).filter((id) => !ids.has(id)).length;
  return { list: left, index: before < left.length ? before : undefined };
}
