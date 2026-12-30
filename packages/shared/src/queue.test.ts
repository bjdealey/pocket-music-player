import { describe, expect, it } from 'vitest';
import type { Repeat } from './bridge.ts';
import { placeInQueue, topUp, windowOf, without } from './queue.ts';
import type { QueueWindow, WindowSize } from './queue.ts';
import type { SongId } from './songs.ts';

const song = (n: number) => `demo:${n}` as SongId;
/** A queue of different songs: demo:0, demo:1, ... */
const queue = (length: number) => Array.from({ length }, (_, i) => song(i));
/** The songs from one place in the queue to another, both included. */
const span = (from: number, to: number) => queue(to + 1).slice(from);

const INVENTED: WindowSize = { before: 1, after: 3, low: 2 };
const BAD_INDEXES = [-1, 10, 11, 1.5, Number.NaN, Number.POSITIVE_INFINITY];

describe('windowOf', () => {
  it('holds nothing of an empty queue', () => {
    expect(windowOf([], 0)).toEqual({ start: 0, songs: [] });
  });

  it('holds a queue of one song', () => {
    expect(windowOf(queue(1), 0)).toEqual({ start: 0, songs: queue(1) });
  });

  it('holds all of a queue of 10, wherever it is in it', () => {
    expect(windowOf(queue(10), 0)).toEqual({ start: 0, songs: queue(10) });
    expect(windowOf(queue(10), 9)).toEqual({ start: 0, songs: queue(10) });
  });

  it('holds 10 songs before the current one and 40 after it', () => {
    expect(windowOf(queue(5000), 2500)).toEqual({ start: 2490, songs: span(2490, 2540) });
  });

  it('holds less at the two ends of a queue', () => {
    expect(windowOf(queue(5000), 0)).toEqual({ start: 0, songs: span(0, 40) });
    expect(windowOf(queue(5000), 4999)).toEqual({ start: 4989, songs: span(4989, 4999) });
  });

  it('holds the sizes that are asked for', () => {
    expect(windowOf(queue(10), 5, INVENTED)).toEqual({ start: 4, songs: span(4, 8) });
  });

  it('keeps a song that is in the queue twice in both places', () => {
    const list = [song(0), song(1), song(0)];
    expect(windowOf(list, 2)).toEqual({ start: 0, songs: list });
  });

  it('holds nothing for an index out of range', () => {
    for (const index of BAD_INDEXES) {
      expect(windowOf(queue(10), index)).toEqual({ start: 0, songs: [] });
    }
  });

  it('leaves the queue as it was', () => {
    const list = queue(10);
    windowOf(list, 5).songs.push(song(99));
    expect(list).toEqual(queue(10));
  });
});

describe('topUp', () => {
  it('adds nothing to an empty queue', () => {
    expect(topUp([], windowOf([], 0), 0, 'all')).toEqual([]);
  });

  it('repeats a queue of one song with Repeat All', () => {
    const list = queue(1);
    expect(topUp(list, windowOf(list, 0), 0, 'all')).toEqual(Array(40).fill(song(0)));
  });

  it('adds nothing to a queue of one song without Repeat All', () => {
    const list = queue(1);
    expect(topUp(list, windowOf(list, 0), 0, 'off')).toEqual([]);
    expect(topUp(list, windowOf(list, 0), 0, 'one')).toEqual([]);
  });

  it('lets the first songs follow the last in a queue shorter than the window', () => {
    const list = queue(10);
    const added = topUp(list, windowOf(list, 0), 0, 'all');
    // 9 songs were ahead, so 31 more make 40.
    expect(added).toEqual([...list, ...list, ...list, song(0)]);
  });

  it('adds nothing while 10 songs are left ahead', () => {
    const list = queue(5000);
    const window = windowOf(list, 100);
    expect(topUp(list, window, window.songs.length - 11, 'off')).toEqual([]);
  });

  it('fills up to 40 ahead when fewer than 10 are left', () => {
    const list = queue(5000);
    const window = windowOf(list, 100); // 90 to 140
    // At place 131 there are 9 ahead.
    expect(topUp(list, window, 41, 'off')).toEqual(span(141, 171));
  });

  it('stops at the end of the queue without Repeat All', () => {
    const list = queue(5000);
    const window = { start: 4940, songs: span(4940, 4980) };
    expect(topUp(list, window, 40, 'off')).toEqual(span(4981, 4999));
    expect(topUp(list, windowOf(list, 4999), 10, 'off')).toEqual([]);
  });

  it('goes on with the first songs after the last with Repeat All', () => {
    const list = queue(5000);
    expect(topUp(list, windowOf(list, 4999), 10, 'all')).toEqual(span(0, 39));
  });

  it('adds nothing past the queue when Repeat All was switched off after wrapping', () => {
    const list = queue(10);
    const window = { start: 0, songs: [...list, song(0), song(1)] };
    // The current song is the last of the queue, and the window already goes past it.
    expect(topUp(list, window, 9, 'off')).toEqual([]);
    // The current song is the first of the second round: the rest of that round.
    expect(topUp(list, window, 10, 'off')).toEqual(span(2, 9));
  });

  it('uses the sizes that are asked for', () => {
    const list = queue(10);
    const window = windowOf(list, 0, INVENTED); // 0 to 3
    expect(topUp(list, window, 1, 'off', INVENTED)).toEqual([]);
    expect(topUp(list, window, 2, 'off', INVENTED)).toEqual(span(4, 5));
    expect(topUp(list, window, 3, 'off', INVENTED)).toEqual(span(4, 6));
  });

  it('keeps the order around a song that is in the queue twice', () => {
    const list = [song(0), song(1), song(0), song(2)];
    const added = topUp(list, windowOf(list, 0, INVENTED), 2, 'all', INVENTED);
    expect(added).toEqual([song(0), song(1)]);
  });

  it('adds nothing for an index out of range', () => {
    const list = queue(10);
    const window = windowOf(list, 0);
    for (const index of BAD_INDEXES) {
      expect(topUp(list, window, index, 'all')).toEqual([]);
    }
  });
});

describe('placeInQueue', () => {
  it('has no place in an empty queue', () => {
    expect(placeInQueue([], windowOf([], 0), 0)).toBeUndefined();
    expect(placeInQueue([], { start: 0, songs: queue(1) }, 0)).toBeUndefined();
  });

  it('finds the only song of a queue of one, however often the window repeats it', () => {
    const list = queue(1);
    const window = { start: 0, songs: Array<SongId>(41).fill(song(0)) };
    expect(placeInQueue(list, window, 0)).toBe(0);
    expect(placeInQueue(list, window, 40)).toBe(0);
  });

  it('counts on from the start past the end of a queue of 10', () => {
    const list = queue(10);
    const window = windowOf(list, 0);
    window.songs.push(...topUp(list, window, 0, 'all'));
    expect(placeInQueue(list, window, 9)).toBe(9);
    expect(placeInQueue(list, window, 10)).toBe(0);
    expect(placeInQueue(list, window, 40)).toBe(0);
  });

  it('adds where the window starts in a queue of 5,000', () => {
    const list = queue(5000);
    expect(placeInQueue(list, windowOf(list, 2500), 0)).toBe(2490);
    expect(placeInQueue(list, windowOf(list, 2500), 10)).toBe(2500);
  });

  it('tells the two places of a song that is in the queue twice apart', () => {
    const list = [song(0), song(1), song(0)];
    const window = windowOf(list, 0);
    expect(placeInQueue(list, window, 0)).toBe(0);
    expect(placeInQueue(list, window, 2)).toBe(2);
  });

  it('has no place for an index the window does not hold', () => {
    const list = queue(10);
    for (const index of BAD_INDEXES) {
      expect(placeInQueue(list, windowOf(list, 0), index)).toBeUndefined();
    }
  });
});

describe('a window that is topped up as the queue plays', () => {
  /** Plays on song by song, and checks every place and song on the way. */
  function play(length: number, repeat: Repeat, songs: number, size?: WindowSize) {
    const list = queue(length);
    const window: QueueWindow = windowOf(list, 0, size);
    let index = 0;
    for (let played = 0; played < songs; played++) {
      window.songs.push(...topUp(list, window, index, repeat, size));
      expect(placeInQueue(list, window, index)).toBe(played % length);
      expect(window.songs[index]).toBe(list[played % length]);
      if (index + 1 === window.songs.length) return played + 1;
      index++;
    }
    return songs;
  }

  it('reaches the end of 5,000 songs and stops there', () => {
    expect(play(5000, 'off', 6000)).toBe(5000);
  });

  it.each([1, 10, 5000])('goes round a queue of %i with Repeat All', (length) => {
    expect(play(length, 'all', 2 * length + 100)).toBe(2 * length + 100);
  });

  it.each([1, 10])('goes round a queue of %i in the invented songs’ sizes', (length) => {
    expect(play(length, 'all', 50, INVENTED)).toBe(50);
  });
});

describe('without', () => {
  const ids = (...numbers: number[]) => new Set(numbers.map(song));

  it('has nothing to leave out of an empty queue', () => {
    expect(without([], 0, ids(0))).toEqual({ list: [], index: undefined });
  });

  it('keeps or empties a queue of one', () => {
    expect(without(queue(1), 0, ids(1))).toEqual({ list: queue(1), index: 0 });
    expect(without(queue(1), 0, ids(0))).toEqual({ list: [], index: undefined });
  });

  it('keeps the current song when others go', () => {
    expect(without(queue(10), 5, ids(0, 2, 7))).toEqual({
      list: [1, 3, 4, 5, 6, 8, 9].map(song),
      index: 3,
    });
  });

  it('gives the next song that is left when the current one goes', () => {
    const { list, index } = without(queue(10), 5, ids(5, 6));
    expect(index).toBe(5);
    expect(list[5]).toBe(song(7));
  });

  it('gives none when nothing is left after the current one', () => {
    expect(without(queue(10), 8, ids(8, 9))).toEqual({ list: span(0, 7), index: undefined });
  });

  it('leaves out many songs of 5,000', () => {
    const odd = new Set(queue(5000).filter((_, i) => i % 2 === 1));
    const { list, index } = without(queue(5000), 2501, odd);
    expect(list).toHaveLength(2500);
    expect(index).toBe(1251);
    expect(list[1251]).toBe(song(2502));
  });

  it('keeps the current one of the two places of a song that is in the queue twice', () => {
    const list = [song(0), song(1), song(0), song(2)];
    expect(without(list, 2, ids(1))).toEqual({ list: [song(0), song(0), song(2)], index: 1 });
  });

  it('leaves out both places of a removed song', () => {
    const list = [song(0), song(1), song(0), song(2)];
    expect(without(list, 0, ids(0))).toEqual({ list: [song(1), song(2)], index: 0 });
  });

  it('gives no place for an index out of range, and still leaves the songs out', () => {
    for (const index of BAD_INDEXES) {
      expect(without(queue(10), index, ids(0))).toEqual({ list: span(1, 9), index: undefined });
    }
  });

  it('leaves the queue as it was', () => {
    const list = queue(10);
    without(list, 0, ids(0));
    expect(list).toEqual(queue(10));
  });
});
