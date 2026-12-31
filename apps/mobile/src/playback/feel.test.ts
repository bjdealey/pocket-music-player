import type { NoiseName } from '@pocket-music-player/shared';
import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import {
  AndroidHaptics,
  ImpactFeedbackStyle,
  impactAsync,
  performAndroidHapticsAsync,
} from 'expo-haptics';
import { Platform } from 'react-native';
import { reportProblem } from '../report';
import { createFeel } from './feel';

jest.mock('expo-haptics', () => ({
  ...(jest.requireActual('expo-haptics') as object),
  impactAsync: jest.fn(),
  performAndroidHapticsAsync: jest.fn(),
}));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));

/** When each tap was given, and which. */
let taps: { at: number; kind: string }[] = [];

beforeEach(() => {
  jest.useFakeTimers({ now: 0 });
  taps = [];
  jest.mocked(reportProblem).mockClear();
  const note = async (kind: string) => {
    taps.push({ at: Date.now(), kind });
  };
  jest.mocked(impactAsync).mockReset();
  jest.mocked(impactAsync).mockImplementation((style) => note(String(style)));
  jest.mocked(performAndroidHapticsAsync).mockReset();
  jest.mocked(performAndroidHapticsAsync).mockImplementation((type) => note(type));
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const setUp = () => createFeel(() => Date.now());
const due = (name: NoiseName, { heard = true, felt = true } = {}) => ({ name, heard, felt });
const kinds = () => taps.map(({ kind }) => kind);

/** The most taps that any one second holds. */
const mostInASecond = () =>
  Math.max(...taps.map(({ at }) => taps.filter((t) => t.at >= at && t.at < at + 1000).length));

describe.each([
  ['ios', ImpactFeedbackStyle.Light, ImpactFeedbackStyle.Medium],
  ['android', AndroidHaptics.Clock_Tick, AndroidHaptics.Virtual_Key],
] as const)('on %s', (os, light, stronger) => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', os);
  });

  test('a click gives a light tap', () => {
    setUp().tap(due('click'));
    expect(kinds()).toEqual([light]);
  });

  test.each(['menuDown', 'selectDown', 'hold', 'cableIn'] as const)(
    '%s gives a stronger tap',
    (name) => {
      setUp().tap(due(name));
      expect(kinds()).toEqual([stronger]);
    },
  );
});

describe('tap', () => {
  test('is given when the noise is not heard', () => {
    setUp().tap(due('click', { heard: false }));
    expect(taps).toHaveLength(1);
  });

  test('is not given when the noise is not to be felt', () => {
    setUp().tap(due('selectUp', { felt: false }));
    jest.runAllTimers();
    expect(taps).toEqual([]);
  });

  test('keeps every click up to 20 a second', () => {
    const feel = setUp();
    for (let i = 0; i < 40; i += 1) {
      feel.tap(due('click'));
      jest.advanceTimersByTime(50);
    }
    expect(taps).toHaveLength(40);
  });

  test.each([true, false])('is given at most 20 times a second, heard: %s', (heard) => {
    const feel = setUp();
    for (let i = 0; i < 300; i += 1) {
      feel.tap(due('click', { heard }));
      jest.advanceTimersByTime(10);
    }
    expect(mostInASecond()).toBe(20);
  });

  test('for a button right after a click comes a moment later, and is not lost', () => {
    const feel = setUp();
    feel.tap(due('click'));
    jest.advanceTimersByTime(10);
    feel.tap(due('selectDown'));
    jest.runAllTimers();
    expect(taps).toEqual([
      { at: 0, kind: 'light' },
      { at: 50, kind: 'medium' },
    ]);
  });

  test('stays at 20 a second with buttons pressed while the wheel turns', () => {
    const feel = setUp();
    for (let i = 0; i < 300; i += 1) {
      feel.tap(due(i % 25 === 3 ? 'nextDown' : 'click'));
      jest.advanceTimersByTime(10);
    }
    jest.runAllTimers();
    expect(mostInASecond()).toBeLessThanOrEqual(20);
    expect(kinds().filter((kind) => kind === 'medium')).toHaveLength(12);
  });

  test('can be switched off and on again', () => {
    const feel = setUp();
    feel.setOn(false);
    feel.tap(due('click'));
    feel.tap(due('selectDown'));
    jest.runAllTimers();
    expect(taps).toEqual([]);
    feel.setOn(true);
    feel.tap(due('click'));
    expect(taps).toHaveLength(1);
  });

  test('that was waiting is not given once feeling is switched off', () => {
    const feel = setUp();
    feel.tap(due('click'));
    feel.tap(due('selectDown'));
    feel.setOn(false);
    jest.runAllTimers();
    expect(kinds()).toEqual(['light']);
  });

  test('causes no error on a phone that has none, which is not asked again', async () => {
    jest.mocked(impactAsync).mockRejectedValue(new Error('UnavailabilityError'));
    const feel = setUp();
    feel.tap(due('click'));
    await jest.advanceTimersByTimeAsync(100);
    feel.tap(due('click'));
    await jest.advanceTimersByTimeAsync(100);
    expect(impactAsync).toHaveBeenCalledTimes(1);
  });

  test('that fails is reported, with a code and no text of the error', async () => {
    jest.mocked(impactAsync).mockRejectedValue(new Error('UnavailabilityError'));
    setUp().tap(due('click'));
    await jest.advanceTimersByTimeAsync(0);
    expect(jest.mocked(reportProblem).mock.calls).toEqual([
      [{ code: 'haptics-failed', format: 'other' }],
    ]);
  });

  test('that fails after another one did is not reported again', async () => {
    const fail: (() => void)[] = [];
    jest.mocked(impactAsync).mockImplementation(
      () =>
        new Promise((_, reject) => {
          fail.push(() => reject(new Error('UnavailabilityError')));
        }),
    );
    const feel = setUp();
    feel.tap(due('click'));
    jest.advanceTimersByTime(50);
    feel.tap(due('click'));
    fail.forEach((reject) => reject());
    await jest.advanceTimersByTimeAsync(0);
    expect(impactAsync).toHaveBeenCalledTimes(2);
    expect(reportProblem).toHaveBeenCalledTimes(1);
  });

  test('that is given is not reported', async () => {
    setUp().tap(due('click'));
    await jest.advanceTimersByTimeAsync(0);
    expect(reportProblem).not.toHaveBeenCalled();
  });
});
