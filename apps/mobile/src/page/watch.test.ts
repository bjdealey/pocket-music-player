// When the player's page is loaded again (spec/SPEC.md, R1.9), with Jest's clock and an app that is
// sent to the background and brought back.
import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { AppState, type AppStateStatus } from 'react-native';
import { reportPageFailed } from '../report';
import { createWatch, FIRST_PAGE, type Watched } from './watch';

jest.mock('../report', () => ({ reportPageFailed: jest.fn() }));

const remove = jest.fn();
let listener: (state: AppStateStatus) => void;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  AppState.currentState = 'active';
  jest.mocked(AppState.addEventListener).mockImplementation(((
    _: string,
    hear: (state: AppStateStatus) => void,
  ) => {
    listener = hear;
    return { remove };
  }) as never);
});

afterEach(() => {
  jest.useRealTimers();
});

function start() {
  const tell = jest.fn<(next: Watched) => void>();
  const watch = createWatch(tell);
  const told = () => tell.mock.calls.map(([next]) => next);
  return { watch, told };
}

const pass = (seconds: number) => jest.advanceTimersByTime(seconds * 1000);
const leave = () => listener('background');
const comeBack = () => listener('active');

describe('a page that ends or fails', () => {
  test('is loaded once more, under the next number', () => {
    const { watch, told } = start();
    watch.loading(FIRST_PAGE);
    watch.lost(FIRST_PAGE);
    expect(told()).toEqual([2]);
  });

  test('after a second failure, the player can’t start', () => {
    const { watch, told } = start();
    watch.lost(1);
    watch.lost(2);
    expect(told()).toEqual([2, 'failed']);
    watch.lost(2);
    pass(60);
    leave();
    comeBack();
    expect(told()).toEqual([2, 'failed']);
  });

  test('a page that starts sets the count back', () => {
    const { watch, told } = start();
    watch.lost(1);
    watch.loading(2);
    watch.ready(2);
    watch.lost(2);
    watch.loading(3);
    watch.ready(3);
    watch.lost(3);
    expect(told()).toEqual([2, 3, 4]);
  });
});

describe('a page that doesn’t start', () => {
  test('has 20 seconds, and so has the one after it', () => {
    const { watch, told } = start();
    watch.loading(1);
    jest.advanceTimersByTime(19_999);
    expect(told()).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(told()).toEqual([2]);
    watch.loading(2);
    jest.advanceTimersByTime(19_999);
    expect(told()).toEqual([2]);
    jest.advanceTimersByTime(1);
    expect(told()).toEqual([2, 'failed']);
  });

  test('is not waited for before it is read or in the web view', () => {
    const { told } = start();
    pass(120);
    expect(told()).toEqual([]);
  });

  // The app reads the library, which can take long, and there is no page yet.
  test('has 60 seconds to be read, and so has the one after it', () => {
    const { watch, told } = start();
    watch.reading(1);
    jest.advanceTimersByTime(59_999);
    expect(told()).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(told()).toEqual([2]);
    watch.reading(2);
    pass(60);
    expect(told()).toEqual([2, 'failed']);
  });

  test('has its 20 seconds from when it is in the web view, however long its reading took', () => {
    const { watch, told } = start();
    watch.reading(1);
    pass(59);
    watch.loading(1);
    jest.advanceTimersByTime(19_999);
    expect(told()).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(told()).toEqual([2]);
  });

  test('time in the background doesn’t count for its reading either', () => {
    const { watch, told } = start();
    watch.reading(1);
    pass(5);
    leave();
    pass(600);
    comeBack();
    jest.advanceTimersByTime(54_999);
    expect(told()).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(told()).toEqual([2]);
  });

  test('one that has started is not waited for any more', () => {
    const { watch, told } = start();
    watch.loading(1);
    pass(19);
    watch.ready(1);
    pass(120);
    leave();
    comeBack();
    pass(120);
    expect(told()).toEqual([]);
  });

  test('time in the background doesn’t count', () => {
    const { watch, told } = start();
    watch.loading(1);
    pass(5);
    leave();
    pass(600);
    comeBack();
    pass(10);
    listener('inactive');
    pass(600);
    comeBack();
    jest.advanceTimersByTime(4999);
    expect(told()).toEqual([]);
    jest.advanceTimersByTime(1);
    expect(told()).toEqual([2]);
  });

  test('its time starts in front, if it was loaded in the background', () => {
    AppState.currentState = 'background';
    const { watch, told } = start();
    watch.loading(1);
    pass(600);
    expect(told()).toEqual([]);
    comeBack();
    pass(20);
    expect(told()).toEqual([2]);
  });

  test('a change from one kind of background to another counts nothing', () => {
    const { watch, told } = start();
    watch.loading(1);
    listener('inactive');
    pass(600);
    leave();
    pass(600);
    comeBack();
    pass(19);
    expect(told()).toEqual([]);
  });
});

describe('a page lost in the background', () => {
  test('is loaded when the app comes back', () => {
    const { watch, told } = start();
    watch.loading(1);
    watch.ready(1);
    leave();
    watch.lost(1);
    pass(600);
    expect(told()).toEqual(['away']);
    comeBack();
    expect(told()).toEqual(['away', 2]);
    leave();
    comeBack();
    expect(told()).toEqual(['away', 2]);
  });

  test('counts as any other: after a second failure nothing is left to wait for', () => {
    const { watch, told } = start();
    watch.lost(1);
    leave();
    watch.lost(2);
    expect(told()).toEqual([2, 'failed']);
    comeBack();
    expect(told()).toEqual([2, 'failed']);
  });
});

describe('a restart', () => {
  test('loads a new page after the player couldn’t start, with the count set back', () => {
    const { watch, told } = start();
    watch.lost(1);
    watch.lost(2);
    watch.restart();
    expect(told()).toEqual([2, 'failed', 3]);
    watch.lost(3);
    watch.lost(4);
    expect(told()).toEqual([2, 'failed', 3, 4, 'failed']);
  });

  test('replaces a page that runs, and gives the new one its 20 seconds', () => {
    const { watch, told } = start();
    watch.loading(1);
    watch.ready(1);
    watch.restart();
    expect(told()).toEqual([2]);
    expect([watch.has(1), watch.has(2)]).toEqual([false, true]);
    watch.loading(2);
    pass(20);
    expect(told()).toEqual([2, 3]);
  });

  test('leaves no page to be loaded when the app comes back', () => {
    const { watch, told } = start();
    leave();
    watch.lost(1);
    watch.restart();
    comeBack();
    expect(told()).toEqual(['away', 2]);
  });
});

describe('a page before', () => {
  test('is not the one that is watched, and what it does changes nothing', () => {
    const { watch, told } = start();
    expect(watch.has(1)).toBe(true);
    watch.lost(1);
    expect([watch.has(1), watch.has(2)]).toEqual([false, true]);
    watch.ready(1); // it doesn't set the count back
    watch.lost(1);
    watch.loading(2);
    watch.loading(1); // nor give the new one more time
    watch.reading(1);
    pass(20);
    expect(told()).toEqual([2, 'failed']);
    expect(watch.has(2)).toBe(false);
  });

  test('is not watched either while the new one waits for the app', () => {
    const { watch } = start();
    leave();
    watch.lost(1);
    expect(watch.has(1)).toBe(false);
    expect(watch.has(2)).toBe(false);
  });
});

describe('what is reported', () => {
  const reported = () => jest.mocked(reportPageFailed).mock.calls.map(([reason]) => reason);

  test('the first loss, and then that the watch gives up', () => {
    const { watch } = start();
    watch.lost(1);
    expect(reported()).toEqual(['lost']);
    watch.lost(2);
    expect(reported()).toEqual(['lost', 'gave-up']);
  });

  test('a page that doesn’t start in time, as one that ends', () => {
    const { watch } = start();
    watch.loading(1);
    pass(20);
    watch.loading(2);
    pass(20);
    expect(reported()).toEqual(['lost', 'gave-up']);
  });

  test('a loss in the background once, when it happens', () => {
    const { watch } = start();
    leave();
    watch.lost(1);
    expect(reported()).toEqual(['lost']);
    comeBack();
    expect(reported()).toEqual(['lost']);
  });

  test('a loss as the first again, once a page has started or after a restart', () => {
    const { watch } = start();
    watch.lost(1);
    watch.ready(2);
    watch.lost(2);
    watch.lost(3);
    watch.restart();
    watch.lost(4);
    expect(reported()).toEqual(['lost', 'lost', 'gave-up', 'lost']);
  });

  test('nothing of a page before, or once stopped', () => {
    const { watch } = start();
    watch.lost(1);
    watch.lost(1);
    watch.stop();
    watch.lost(2);
    expect(reported()).toEqual(['lost']);
  });
});

test('a watch that is stopped tells nothing more', () => {
  const { watch, told } = start();
  watch.loading(1);
  watch.stop();
  watch.loading(1); // the page was still being read
  pass(120);
  expect(remove).toHaveBeenCalledTimes(1);
  expect(told()).toEqual([]);
});
