import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELS } from './generation.js?v=05532e5d70';
import { noisesOf, samplesOf } from './noises.js?v=05532e5d70';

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
  const buttons = ['select', 'menu', 'play', 'next', 'previous'].flatMap((name) => [name + 'Down', name + 'Up']);
  const all = ['click', ...buttons, 'hold', 'cableIn', 'cableOut', 'earphonesIn', 'earphonesOut'];
  for (const model of MODELS) {
    const wanted = model === 3 ? all.filter((name) => !buttons.includes(name)) : all;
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
    if (others.selectDown) assert.ok(energy(samplesOf(others.selectUp, RATE)) < energy(samplesOf(others.selectDown, RATE)), String(model));
  }
});

test('each clicker rings at the pitch measured for it', () => {
  const measured = { 1: [2800], 3: [3300, 3560], 4: [4350, 5100], 6: [4660, 5344], nano3: [6050], nano5: [3850] };
  for (const [model, tones] of Object.entries(measured)) {
    const found = highest(samplesOf(noisesOf(MODELS.find((name) => String(name) === model)).click, RATE));
    assert.ok(tones.some((hz) => Math.abs(found - hz) <= 100), `${model}: ${found} Hz`);
  }
});

test('models that were measured apart have buttons of their own', () => {
  const kinds = (name) => new Set(MODELS.filter((model) => model !== 3).map((model) => samplesOf(noisesOf(model)[name], RATE).join())).size;
  assert.deepEqual([kinds('selectDown'), kinds('selectUp')], [10, 10]);
});

const level = (samples, from, to) => pitches.filter((hz) => hz >= from && hz < to).reduce((sum, hz) => sum + strength(samples, hz), 0);

test('the five buttons of a model differ, and only Select has the bright edge', () => {
  const heard = Object.fromEntries(['select', 'menu', 'play', 'next', 'previous'].map((name) => [name, samplesOf(noisesOf('mini2')[name + 'Down'], RATE)]));
  assert.equal(new Set(Object.values(heard).map((samples) => samples.join())).size, 5);
  const edge = (samples) => level(samples, 3200, 6400) / level(samples, 800, 3200);
  for (const name of ['menu', 'play', 'next', 'previous']) assert.ok(edge(heard[name]) < 0.7 * edge(heard.select), name);
});

test('a press is a short snap with a low thump, and on the second nano it comes up with a thud', () => {
  const [press, release] = ['selectDown', 'selectUp'].map((name) => samplesOf(noisesOf('nano2')[name], RATE));
  const late = press.slice(0.006 * RATE);
  assert.ok(level(press, 3000, 12000) > 0.3 * level(press, 500, 1600));
  assert.ok(level(late, 3000, 12000) < 0.05 * level(late, 500, 1600)); // only the thump is left after 6 ms
  assert.ok(level(release, 3000, 12000) < 0.05 * level(release, 500, 1600));
});

test('a rate too low for the highest pitches still works', () => {
  assert.ok(samplesOf(noisesOf(5).click, 16000).every(Number.isFinite));
});
