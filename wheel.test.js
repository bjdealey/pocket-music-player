import test from 'node:test';
import assert from 'node:assert/strict';
import { createWheel } from './wheel.js?v=1ce6cb646d';

const at = (degrees) => [Math.cos((degrees * Math.PI) / 180) * 50, Math.sin((degrees * Math.PI) / 180) * 50];
function sweep(from, to, msPerDegree) {
  const wheel = createWheel();
  wheel.start(...at(from));
  const direction = Math.sign(to - from);
  let counts = 0, speed = 0;
  for (let i = 1; i <= Math.abs(to - from); i++) {
    const moved = wheel.move(...at(from + i * direction), i * msPerDegree);
    counts += moved.counts;
    speed = moved.speed;
  }
  return { counts, speed };
}

test('one clockwise turn gives 96 counts, in either direction across the seam', () => {
  assert.ok(Math.abs(sweep(90, 450.5, 5).counts - 96) <= 1);
  assert.ok(Math.abs(sweep(450, 90, 5).counts + 96) <= 1);
});

test('speed follows how fast the finger moves', () => {
  assert.ok(Math.abs(sweep(0, 200, 5).speed - 200) < 25);
  assert.ok(Math.abs(sweep(0, 200, 2).speed - 500) < 40);
});
