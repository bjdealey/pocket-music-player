// The sound of an invented song: one round of its tune, rendered as the site plays it, and the header
// of the WAV file that the app writes the round into, again and again
// (spec/interfaces.md, "Invented songs").
import type { Tune } from './bridge.ts';

/** Samples a second in the WAV files of the invented songs. */
export const WAV_RATE = 22_050;

// The shape of every note in the site's sound.js: a linear rise, then an exponential fall.
const RISE_SECONDS = 0.015;
const FADED = 0.001;

const FULL = 32_767;

/** Where a wave is after this many turns, from -1 to 1. Both start at 0 and rise, as Web Audio's do. */
const WAVES = {
  sine: (turns: number) => Math.sin(2 * Math.PI * turns),
  triangle: (turns: number) => 1 - 4 * Math.abs(((turns + 0.25) % 1) - 0.5),
};

/**
 * One round of a tune, `rate` samples a second. What lasts beyond the round goes on at its start, so
 * the round can follow itself. A round that would clip is turned down as a whole.
 */
export function renderTune({ stepSeconds, steps, notes }: Tune, rate: number): Int16Array {
  const mix = new Float64Array(Math.round(steps * stepSeconds * rate));
  const rise = RISE_SECONDS * rate;
  for (const { step, hz, steps: lasts, level, wave } of notes) {
    if (level === 0) continue; // silent, and an exponential fall can't start at 0
    const start = Math.round(step * stepSeconds * rate);
    const length = Math.round(lasts * stepSeconds * rate);
    const at = WAVES[wave];
    // The fall is the same share of the gain from each sample to the next.
    const share = (FADED / level) ** (1 / (length - rise));
    let falling = level * share ** (Math.ceil(rise) - rise);
    for (let i = 0; i < length; i++) {
      let gain = (level * i) / rise;
      if (i >= rise) {
        gain = falling;
        falling *= share;
      }
      const into = (start + i) % mix.length;
      mix[into] = mix[into]! + gain * at((hz * i) / rate);
    }
  }

  let peak = 1;
  for (const value of mix) peak = Math.max(peak, Math.abs(value));
  const round = new Int16Array(mix.length);
  for (let i = 0; i < mix.length; i++) round[i] = Math.round((mix[i]! / peak) * FULL);
  return round;
}

/** The 44 bytes that come before this many samples in a mono, 16 bit WAV file at `WAV_RATE`. */
export function wavOf(samples: number): Uint8Array {
  const bytes = samples * 2;
  const header = new Uint8Array(44);
  const view = new DataView(header.buffer);
  const name = (at: number, four: string) => {
    for (let i = 0; i < 4; i++) header[at + i] = four.charCodeAt(i);
  };
  name(0, 'RIFF');
  view.setUint32(4, 36 + bytes, true); // what follows these 8 bytes
  name(8, 'WAVE');
  name(12, 'fmt ');
  view.setUint32(16, 16, true); // the length of what follows of "fmt "
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // one channel
  view.setUint32(24, WAV_RATE, true);
  view.setUint32(28, WAV_RATE * 2, true); // bytes a second
  view.setUint16(32, 2, true); // bytes a sample
  view.setUint16(34, 16, true); // bits a sample
  name(36, 'data');
  view.setUint32(40, bytes, true);
  return header;
}
