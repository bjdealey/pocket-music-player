import { describe, expect, test } from 'vitest';
import type { Tune } from './bridge.ts';
import { renderTune, WAV_RATE, wavOf } from './tune.ts';

type Note = Tune['notes'][number];

/** A low rate, so that 15 ms is 15 samples and a step of 0.1 s is 100. */
const RATE = 1000;
const STEP = 100;

const note = (changes: Partial<Note> = {}): Note => ({
  step: 0,
  hz: RATE / 4, // a sine of 0, 1, 0, -1
  steps: 1,
  level: 0.5,
  wave: 'sine',
  ...changes,
});
const tune = (...notes: Note[]): Tune => ({ stepSeconds: 0.1, steps: 96, notes });
const render = (...notes: Note[]) => renderTune(tune(...notes), RATE);

/** How loud a note of this level and length is at a sample, as the site's gain has it. */
const gainAt = (at: number, level: number, length: number) =>
  at < 15 ? (level * at) / 15 : level * (0.001 / level) ** ((at - 15) / (length - 15));

/** A sample of full scale 1, as Int16. */
const scaled = (value: number) => value * 32_767;

describe('renderTune', () => {
  test('gives one round of the steps as Int16Array', () => {
    const round = render(note());
    expect(round).toBeInstanceOf(Int16Array);
    expect(round).toHaveLength(96 * STEP);
    // As long as the steps are, at a real rate and a real song's tempo.
    const real = renderTune({ stepSeconds: 60 / 107 / 2, steps: 96, notes: [] }, WAV_RATE);
    expect(real).toHaveLength(Math.round(96 * (60 / 107 / 2) * 22_050));
    expect(real.every((sample) => sample === 0)).toBe(true);
  });

  test('rises for 15 ms, then falls exponentially to 0.001 at the end of the note', () => {
    const round = render(note());
    // The sine is 1 at samples 1, 5, 9 ... and -1 at 3, 7, 11 ...
    for (const at of [1, 5, 9, 13, 17, 49, 81, 97]) {
      expect(Math.abs(round[at]! - scaled(gainAt(at, 0.5, STEP)))).toBeLessThanOrEqual(1);
    }
    for (const at of [3, 11, 19, 51, 99]) {
      expect(Math.abs(round[at]! + scaled(gainAt(at, 0.5, STEP)))).toBeLessThanOrEqual(1);
    }
    expect(gainAt(100, 0.5, STEP)).toBeCloseTo(0.001, 10);
    expect(Math.abs(round[99]!)).toBeLessThan(scaled(0.0012));
    expect(round.slice(STEP).every((sample) => sample === 0)).toBe(true);
  });

  test("has Web Audio's triangle, which starts at 0 and rises", () => {
    const round = render(note({ hz: RATE / 8, wave: 'triangle' }));
    const shape = [0, 0.5, 1, 0.5, 0, -0.5, -1, -0.5];
    for (let at = 24; at < 32; at++) {
      const expected = scaled(gainAt(at, 0.5, STEP) * shape[at % 8]!);
      expect(Math.abs(round[at]! - expected)).toBeLessThanOrEqual(1);
    }
  });

  test('starts a note at its step, and lets it last its steps', () => {
    const round = render(note({ step: 2, steps: 3 }));
    expect(round.slice(0, 2 * STEP).every((sample) => sample === 0)).toBe(true);
    expect(Math.abs(round[2 * STEP + 201]! - scaled(gainAt(201, 0.5, 3 * STEP)))).toBeLessThan(2);
    expect(round.slice(5 * STEP).every((sample) => sample === 0)).toBe(true);
  });

  test('adds up notes that sound together', () => {
    const one = render(note({ level: 0.3 }));
    const other = render(note({ level: 0.2, hz: RATE / 8, wave: 'triangle' }));
    const both = render(note({ level: 0.3 }), note({ level: 0.2, hz: RATE / 8, wave: 'triangle' }));
    both.forEach((sample, at) => {
      expect(Math.abs(sample - one[at]! - other[at]!)).toBeLessThanOrEqual(1);
    });
  });

  test('lets a note that lasts beyond the round go on at its start', () => {
    const last = render(note({ step: 95, steps: 3 }));
    const first = render(note({ step: 0, steps: 3 }));
    expect([...last.slice(95 * STEP)]).toEqual([...first.slice(0, STEP)]);
    expect([...last.slice(0, 2 * STEP)]).toEqual([...first.slice(STEP, 3 * STEP)]);
    expect(last.slice(2 * STEP, 95 * STEP).every((sample) => sample === 0)).toBe(true);
  });

  test('turns the whole round down rather than clip a sample', () => {
    const one = render(note({ level: 1 }));
    const many = render(...Array.from({ length: 10 }, () => note({ level: 1 })), note({ step: 4 }));
    const peak = (round: Int16Array) => round.reduce((most, s) => Math.max(most, Math.abs(s)), 0);
    expect(peak(many)).toBe(32_767);
    // Ten notes are ten times one: no top is cut off, and what is quieter goes down with them.
    one.slice(0, STEP).forEach((sample, at) => {
      expect(Math.abs(many[at]! - sample)).toBeLessThanOrEqual(10);
    });
    const tenth = peak(one) / 10;
    expect(Math.abs(peak(many.slice(4 * STEP, 5 * STEP)) - tenth / 2)).toBeLessThan(tenth * 0.1);
  });

  test('leaves a tune that does not clip as loud as the site plays it', () => {
    expect(Math.abs(render(note({ level: 0.5 }))[17]!)).toBeCloseTo(
      scaled(gainAt(17, 0.5, STEP)),
      -1,
    );
  });

  test('is silent for a note of level 0', () => {
    expect(render(note({ level: 0 })).every((sample) => sample === 0)).toBe(true);
  });

  test('cuts a note that is shorter than its rise', () => {
    const round = renderTune({ stepSeconds: 0.01, steps: 96, notes: [note()] }, RATE);
    expect(Math.abs(round[9]! - scaled((0.5 * 9) / 15))).toBeLessThanOrEqual(1);
    expect(round.slice(10).every((sample) => sample === 0)).toBe(true);
  });
});

describe('wavOf', () => {
  const header = wavOf(100_000);
  const view = new DataView(header.buffer);
  const text = (from: number) => String.fromCharCode(...header.slice(from, from + 4));

  test('gives the 44 bytes before the samples of a WAV file', () => {
    expect(header).toBeInstanceOf(Uint8Array);
    expect(header).toHaveLength(44);
    expect([text(0), text(8), text(12), text(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(view.getUint32(16, true)).toBe(16);
    expect(view.getUint16(20, true)).toBe(1); // PCM
  });

  test('says mono, 16 bit, 22,050 Hz', () => {
    expect(WAV_RATE).toBe(22_050);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(22_050);
    expect(view.getUint32(28, true)).toBe(44_100); // bytes a second
    expect(view.getUint16(32, true)).toBe(2); // bytes a sample
    expect(view.getUint16(34, true)).toBe(16);
  });

  test('has the length of the samples, two bytes each', () => {
    expect(view.getUint32(40, true)).toBe(200_000);
    expect(view.getUint32(4, true)).toBe(200_036);
  });
});
