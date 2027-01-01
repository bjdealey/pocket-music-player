// Watches over the player's page (spec/SPEC.md, R1.9): one whose process ends, that doesn't start
// or that can't be read, is loaded once more, and after that only when asked to. It says which page
// to load, and reports each one that is lost. The music is the app's, and goes on whatever becomes
// of the page (controller.ts).
import { AppState } from 'react-native';
import { reportPageFailed } from '../report';

/**
 * The number of the page to load, each with its own, or `away` while one that was lost in the
 * background waits for the app, or `failed` when the player can't start.
 */
export type Watched = number | 'away' | 'failed';

export const FIRST_PAGE = 1;

/** How long a page has to say `ready`, counted while the app is in front. */
const PATIENCE = 20_000;

/**
 * How long the app has to read what a page starts with, counted the same way. It is longer: a
 * library whose files are all to be read anew takes long, and a reading that is given up too soon
 * would show a player that can't start where one was only slow.
 */
const READING = 60_000;

export type Watch = {
  /** Whether page `page` is the one watched. What one before it says is to be dropped. */
  has(page: number): boolean;
  /** What page `page` starts with is being read: the time for that begins. */
  reading(page: number): void;
  /** Page `page` is in the web view: its time to start begins. */
  loading(page: number): void;
  /** It has started, so a later one is loaded once more again. */
  ready(page: number): void;
  /** Its process has ended, it has said that it can't start, or its reading has failed. */
  lost(page: number): void;
  /** A new page in any case, with the count set back: for "Try again". */
  restart(): void;
  /** For a screen that goes. */
  stop(): void;
};

/** `tell` hears of each change to what is to be loaded. The first is `FIRST_PAGE`. */
export function createWatch(tell: (next: Watched) => void): Watch {
  let inFront = AppState.currentState !== 'background';
  let number = FIRST_PAGE;
  /** The page that is watched, or none after one was lost and before the next. */
  let page: number | null = number;
  /** Whether a page has been loaded again since the last one that started. */
  let again = false;
  /** Whether the next page waits for the app to come back. */
  let owed = false;
  /** The time the page has left to be read or to start, or null while none is waited for. */
  let left: number | null = null;
  /** When the clock was started, and its timer. No timer while the clock stands. */
  let since = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function hold(): void {
    if (timer === undefined || left === null) return;
    clearTimeout(timer);
    timer = undefined;
    left -= Date.now() - since;
  }

  function count(): void {
    const waitedFor = page;
    if (timer !== undefined || left === null || waitedFor === null || !inFront) return;
    since = Date.now();
    timer = setTimeout(() => lost(waitedFor), left);
  }

  function end(): void {
    hold();
    left = null;
  }

  /** Page `which` has this long from now, if it is the one watched. */
  function wait(which: number, time: number): void {
    if (which !== page) return;
    end();
    left = time;
    count();
  }

  function next(): void {
    page = ++number;
    tell(page);
  }

  function lost(which: number): void {
    if (which !== page) return;
    end();
    page = null;
    if (again) {
      reportPageFailed('gave-up');
      return tell('failed');
    }
    reportPageFailed('lost');
    again = true;
    if (inFront) return next();
    owed = true;
    tell('away');
  }

  function restart(): void {
    end();
    again = false;
    owed = false;
    next();
  }

  const app = AppState.addEventListener('change', (state) => {
    const front = state === 'active';
    if (front === inFront) return;
    inFront = front;
    if (!front) return hold();
    if (!owed) return count();
    owed = false;
    next();
  });

  return {
    has: (which) => which === page,
    reading: (which) => wait(which, READING),
    loading: (which) => wait(which, PATIENCE),
    ready(which) {
      if (which !== page) return;
      end();
      again = false;
    },
    lost,
    restart,
    stop() {
      end();
      page = null;
      app.remove();
    },
  };
}
