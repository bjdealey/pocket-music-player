import test from 'node:test';
import assert from 'node:assert/strict';
import { MODELS } from './generation.js?v=783d8e2a6f';
import { noisesOf, samplesOf } from './noises.js?v=783d8e2a6f';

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
      assert.ok(energy(samples) < energy(clicker) / 10 && peak(samples) < 0.12, `${model} ${name}: ${peak(samples)}`);
    }
    if (others.selectDown) assert.ok(energy(samplesOf(others.selectUp, RATE)) < energy(samplesOf(others.selectDown, RATE)), String(model));
  }
});

test('each clicker rings at the pitch measured for it', () => {
  const measured = { 1: [2800], 3: [3300, 3560], 4: [4350, 5100], 5: [5400], mini: [4594], mini2: [4594], 6: [4660, 5344], nano3: [6050], nano5: [3850] };
  for (const [model, tones] of Object.entries(measured)) {
    const found = highest(samplesOf(noisesOf(MODELS.find((name) => String(name) === model)).click, RATE));
    assert.ok(tones.some((hz) => Math.abs(found - hz) <= 100), `${model}: ${found} Hz`);
  }
});

test('models have buttons of their own unless their bodies are the same, as the minis and the last two full-size ones are', () => {
  const kinds = (name) => new Set(MODELS.filter((model) => model !== 3).map((model) => samplesOf(noisesOf(model)[name], RATE).join())).size;
  assert.deepEqual([kinds('selectDown'), kinds('selectUp')], [12, 12]);
});

const level = (samples, from, to) => pitches.filter((hz) => hz >= from && hz < to).reduce((sum, hz) => sum + strength(samples, hz), 0);

test('the five buttons of a model differ, and only Select has the bright edge', () => {
  const heard = Object.fromEntries(['select', 'menu', 'play', 'next', 'previous'].map((name) => [name, samplesOf(noisesOf('mini2')[name + 'Down'], RATE)]));
  assert.equal(new Set(Object.values(heard).map((samples) => samples.join())).size, 5);
  const edge = (samples) => level(samples, 3200, 6400) / level(samples, 800, 3200);
  for (const name of ['menu', 'play', 'next', 'previous']) assert.ok(edge(heard[name]) < 0.7 * edge(heard.select), name);
});

test('every noise starts and ends in silence, with nothing below or above what is heard', () => {
  for (const model of MODELS) {
    for (const [name, parts] of Object.entries(noisesOf(model))) {
      const samples = samplesOf(parts, RATE);
      const peak = Math.max(...samples.map(Math.abs));
      const mean = samples.reduce((sum, sample) => sum + sample, 0) / samples.length;
      assert.ok(Math.abs(samples[0]) < 0.001 * peak && Math.abs(samples.at(-1)) < 0.001 * peak, `${model} ${name} ends`);
      assert.ok(Math.abs(mean) < 0.002 * peak, `${model} ${name} is off center`);
      assert.ok(strength(samples, 40) < 0.05 * Math.max(...pitches.map((hz) => strength(samples, hz))), `${model} ${name} rumbles`);
    }
  }
});

test('the larger the body, the more thump it has', () => {
  const thump = (model) => { const { bands } = noisesOf(model).hold[0]; return bands[1][0] + bands[2][0]; };
  const bySize = [1, 'photo', 4, 5, 6, 'mini', 'nano', 'nano2', 'nano4'].map(thump);
  assert.deepEqual(bySize, [...bySize].sort((a, b) => b - a));
  const share = (model) => { const samples = samplesOf(noisesOf(model).selectDown, RATE); return level(samples, 500, 1600) / level(samples, 1600, 12800); };
  assert.ok(Math.min(...[1, 'photo', 4, 5, 6].map(share)) > Math.max(...['nano', 'nano2', 'nano3', 'nano4', 'nano5'].map(share)));
});

test('Next and Previous mirror each other, and Play has more thump than Menu', () => {
  for (const model of MODELS.filter((model) => model !== 3)) {
    const { menuDown, playDown, nextDown, previousDown } = noisesOf(model);
    assert.deepEqual(nextDown[0].bands, previousDown[0].bands);
    assert.ok(playDown[0].bands[1][0] > menuDown[0].bands[1][0], String(model));
  }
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
