import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createPanel } from './panel.js?v=e4444c4459';

const [BLACK, WHITE] = [0xff000000, 0xffffffff];
const RATES = { redraws: 30, scans: 60, response: 0.1 };
const start = (rates = RATES) => {
  const words = new Uint32Array(2);
  const panel = createPanel(words, rates);
  panel.offer([BLACK, BLACK]);
  return { words, panel, light: () => words[0] & 255 };
};

test('the first picture is there at once, and the same one again changes nothing', () => {
  const { words, panel } = start();
  assert.deepEqual([...words], [BLACK, BLACK]);
  assert.ok(panel.isStill && !panel.offer([BLACK, BLACK]) && panel.isStill && !panel.step(9));
});

test('a change takes its time also after a long rest, comes to an end, and leaves other pixels alone', () => {
  const { words, panel, light } = start();
  panel.offer([WHITE, BLACK]);
  panel.step(50);
  assert.ok(light() > 0 && light() < 128);
  let reached = {};
  for (let ms = 5; ms < 500 && !panel.isStill; ms += 5) {
    panel.step(50 + ms / 1000);
    for (const part of [0.1, 0.9]) if (light() >= 255 * part) reached[part] ??= ms;
  }
  assert.ok(panel.isStill);
  assert.deepEqual([...words], [WHITE, BLACK]);
  assert.ok(Math.abs(reached[0.9] - reached[0.1] - 100) < 25, JSON.stringify(reached));
});

test('it changes with each scan and never between two', () => {
  const { panel } = start({ ...RATES, redraws: 1000, scans: 47 });
  panel.offer([WHITE, WHITE]);
  panel.step(0);
  let count = 0;
  for (let ms = 1; ms <= 100; ms++) count += panel.step(ms / 1000);
  assert.equal(count, 4); // 47 a second
});

test('of pictures drawn faster than the software can send them, only some are shown', () => {
  const { words, panel, light } = start({ redraws: 10, scans: 1000, response: 0.0001 });
  panel.offer([WHITE, WHITE]);
  panel.step(1.001);
  assert.equal(light(), 255);
  panel.offer([BLACK, BLACK]);
  panel.step(1.05);
  assert.equal(light(), 255);
  panel.offer([WHITE, BLACK]);
  panel.step(1.11);
  assert.deepEqual([...words], [WHITE, BLACK]);
});

test('each model has its own rates', () => {
  const of = (model) => JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `
    Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => JSON.stringify({ model: ${JSON.stringify(model)} }) }, configurable: true });
    const { PANEL } = await import(${JSON.stringify(new URL('./panel.js', import.meta.url).href)});
    console.log(JSON.stringify(PANEL));`], { encoding: 'utf8' }));
  const expected = { 1: [96, 96, 0.165], 3: [87, 87, 0.165], mini: [87, 87, 0.165], photo: [60, 60, 0.028], 5: [47, 47, 0.028], nano: [60, 60, 0.028], 6: [60, 30, 0.028], nano5: [60, 30, 0.028] };
  for (const [name, [scans, redraws, response]] of Object.entries(expected)) assert.deepEqual(of(/^\d$/.test(name) ? Number(name) : name), { scans, response, redraws }, name);
});
