import assert from 'node:assert/strict';
import { test } from 'node:test';
import { curve, LIGHT, SPREAD } from './light.js?v=773474a659';

test('the places of each table rise from 0 to 1, and no light is negative', () => {
  for (const [model, tables] of Object.entries(LIGHT)) {
    for (const points of Object.values(tables)) {
      points.forEach(([place, factor], i) => {
        assert.ok(place > (points[i - 1]?.[0] ?? 0) && place < 1, `${model} at ${place}`);
        assert.ok(factor > 0, `${model} at ${place}`);
      });
    }
  }
});

test('a curve passes through its points', () => {
  const body = curve('f', [[0.2, 1], [0.5, 2], [0.8, 0.5]]).replace('float f(float x) {', '').replace('float y', 'let y').replace(/}$/, '');
  const mix = (a, b, t) => a + (b - a) * t;
  const clamp = (x, low, high) => Math.min(Math.max(x, low), high);
  const f = (x) => new Function('x', 'mix', 'clamp', body)(x, mix, clamp);
  [[0, 1], [0.2, 1], [0.35, 1.5], [0.5, 2], [0.8, 0.5], [1, 0.5]].forEach(([x, y]) => assert.ok(Math.abs(f(x) - y) < 1e-3, `at ${x}`));
});

test('a plastic front has no such table', () => assert.equal(SPREAD, ''));
