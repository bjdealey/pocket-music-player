import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELS } from './generation.js?v=2e05d5177a';
import { noisesOf, samplesOf } from './noises.js?v=2e05d5177a';

const RATE = 48000;
const energy = (samples) => samples.reduce((sum, sample) => sum + sample ** 2, 0) / RATE;
// How strong one pitch is in the samples.
function strength(samples, hz) {
  let [x, y] = [0, 0];
  samples.forEach((sample, i) => { x += sample * Math.cos((2 * Math.PI * hz * i) / RATE); y += sample * Math.sin((2 * Math.PI * hz * i) / RATE); });
  return x * x + y * y;
}
const pitches = Array.from({ length: 190 }, (_, i) => 500 + 100 * i);
const highest = (samples) => pitches.map((hz) => [strength(samples, hz), hz]).sort((a, b) => b[0] - a[0])[0][1];

test('every model has every noise, but the third has no buttons that move', () => {
  const all = ['click', 'press', 'release', 'hold', 'cableIn', 'cableOut', 'earphonesIn', 'earphonesOut'];
  for (const model of MODELS) {
    const wanted = model === 3 ? all.filter((name) => name !== 'press' && name !== 'release') : all;
    assert.deepEqual(Object.keys(noisesOf(model)), wanted, String(model));
    for (const parts of Object.values(noisesOf(model))) assert.ok(parts.every(Boolean), String(model));
  }
});

test('the clickers are equally loud, and the case is much quieter than they are', () => {
  const peak = (samples) => Math.max(...samples.map(Math.abs));
  for (const model of MODELS) {
    const { click, ...others } = noisesOf(model);
    const clicker = samplesOf(click, RATE);
    assert.ok(Math.abs(energy(clicker) / 2.5e-5 - 1) < 0.01 && peak(clicker) < 0.5, String(model));
    for (const [name, parts] of Object.entries(others)) {
      const samples = samplesOf(parts, RATE);
      assert.ok(energy(samples) < energy(clicker) / 20 && peak(samples) < 0.12, `${model} ${name}: ${peak(samples)}`);
    }
    if (others.press) assert.ok(energy(samplesOf(others.release, RATE)) < energy(samplesOf(others.press, RATE)) / 2, String(model));
  }
});

test('each clicker rings at the pitch measured for it', () => {
  const measured = { 1: [2800], 3: [3300, 3560], 4: [4350, 5100], 6: [4660, 5344], nano3: [6050], nano5: [3850] };
  for (const [model, tones] of Object.entries(measured)) {
    const found = highest(samplesOf(noisesOf(MODELS.find((name) => String(name) === model)).click, RATE));
    assert.ok(tones.some((hz) => Math.abs(found - hz) <= 100), `${model}: ${found} Hz`);
  }
});

test('a press is a short snap with a low thump, and on a nano it comes up with a thud', () => {
  const level = (samples, from, to) => pitches.filter((hz) => hz >= from && hz < to).reduce((sum, hz) => sum + strength(samples, hz), 0);
  const [press, release] = ['press', 'release'].map((name) => samplesOf(noisesOf('nano')[name], RATE));
  const late = press.slice(0.006 * RATE);
  assert.ok(level(press, 3000, 12000) > 0.3 * level(press, 500, 1600));
  assert.ok(level(late, 3000, 12000) < 0.05 * level(late, 500, 1600)); // only the thump is left after 6 ms
  assert.ok(level(release, 3000, 12000) < 0.05 * level(release, 500, 1600));
});

test('a rate too low for the highest pitches still works', () => {
  assert.ok(samplesOf(noisesOf(5).click, 16000).every(Number.isFinite));
});
