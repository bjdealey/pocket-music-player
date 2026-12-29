import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELS } from './generation.js?v=e4444c4459';
import { noisesOf, samplesOf } from './noises.js?v=e4444c4459';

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

test('all noises are equally loud, and never too loud to play', () => {
  for (const model of MODELS) {
    const loud = noisesOf(model);
    for (const name of ['click', 'press', 'hold', 'cableIn', 'earphonesIn']) {
      if (!loud[name]) continue;
      const samples = samplesOf(loud[name], RATE);
      assert.ok(Math.abs(energy(samples) / 2.5e-5 - 1) < 0.01, `${model} ${name}`);
      assert.ok(Math.max(...samples.map(Math.abs)) < 0.7, `${model} ${name}: ${Math.max(...samples.map(Math.abs))}`);
    }
    if (loud.press) assert.ok(energy(samplesOf(loud.release, RATE)) < energy(samplesOf(loud.press, RATE)) / 2, String(model));
  }
});

test('each clicker rings at the pitch measured for it', () => {
  const measured = { 1: [2800], 3: [3300, 3560], 4: [4350, 5100], 6: [4660, 5344], nano3: [6050], nano5: [3850] };
  for (const [model, tones] of Object.entries(measured)) {
    const found = highest(samplesOf(noisesOf(MODELS.find((name) => String(name) === model)).click, RATE));
    assert.ok(tones.some((hz) => Math.abs(found - hz) <= 100), `${model}: ${found} Hz`);
  }
});

test('a snap has its strength where it was measured, and fades in the time measured', () => {
  const samples = samplesOf(noisesOf('nano').press, RATE);
  const level = (from, to) => pitches.filter((hz) => hz >= from && hz < to).reduce((sum, hz) => sum + strength(samples, hz), 0);
  assert.ok(level(500, 1000) > level(1000, 2000) && level(4000, 8000) > level(2000, 4000));
  const [start, end] = [samples.slice(0, 0.014 * RATE), samples.slice(0.014 * RATE)];
  assert.ok(energy(end) < 0.05 * energy(start));
});

test('a rate too low for the highest pitches still works', () => {
  assert.ok(samplesOf(noisesOf(5).click, 16000).every(Number.isFinite));
});
