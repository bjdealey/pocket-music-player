import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPress } from './press.js?v=0acebcc8b5';

const run = (press, held, frames) => Array.from({ length: frames }, () => press.step(held, 1 / 60));

test('a held button goes down quickly and stays there', () => {
  const press = createPress();
  press.push();
  const places = run(press, true, 12);
  assert.ok(places[2] > 0.8);
  assert.ok(Math.max(...places) <= 1.001);
  assert.equal(places.at(-1), 1);
});

test('a let go button springs just past its rest, then stops there', () => {
  const press = createPress();
  press.push();
  run(press, true, 12);
  const places = run(press, false, 30);
  assert.ok(Math.min(...places) < 0 && Math.min(...places) > -0.15);
  assert.equal(places.at(-1), 0);
});

test('a tap shorter than one frame still goes all the way down and back', () => {
  const press = createPress();
  press.push();
  const places = run(press, false, 40);
  assert.ok(Math.max(...places) > 0.9);
  assert.equal(places.at(-1), 0);
});
