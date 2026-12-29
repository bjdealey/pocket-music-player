import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTilt } from './tilt.js?v=2f20417cc6';

// Moves evenly from one way of holding the phone to another in 0.2 seconds, then waits.
function hold(from, to, { wait = 0, turned = 0 } = {}) {
  const tilt = createTilt();
  let result;
  for (let i = 0; i <= 10 + wait * 50; i++) {
    const part = Math.min(i / 10, 1);
    const [alpha, beta, gamma] = from.map((angle, k) => angle + (to[k] - angle) * part);
    result = tilt.follow({ alpha, beta, gamma, timeStamp: i * 20 }, turned);
  }
  return result;
}
const near = (value, wanted) => assert.ok(Math.abs(value - wanted) < 1.2, `${value} is not about ${wanted}`);

test('the iPod turns against the tilt, by about as much', () => {
  const right = hold([0, 0, 0], [0, 0, 10]); // the right edge goes away
  near(right.yaw, -9.4);
  near(right.pitch, 0);
  const top = hold([0, 40, 0], [0, 50, 0]); // the top edge comes nearer
  near(top.pitch, 9.4);
  near(top.yaw, 0);
});

test('it works for a phone held upright, where the angles of the event jump', () => {
  const { yaw, pitch } = hold([0, 89, 0], [0, 91, 0]);
  near(yaw, 0);
  near(pitch, 1.4);
  near(hold([0, 90, 0], [10, 90, 0]).yaw, -9.4); // turned left about the upright: the right edge goes away
});

test('sideways, the tilt follows the picture and not the phone', () => {
  const { yaw, pitch } = hold([0, 0, 0], [0, 0, 10], { turned: 90 });
  near(yaw, 0);
  near(pitch, -9.4);
});

test('it stops at a limit, comes to rest again, and ignores a trembling hand', () => {
  assert.ok(Math.abs(hold([0, 0, 0], [0, 0, 60]).yaw) <= 18);
  assert.deepEqual(hold([0, 0, 0], [0, 0, 10], { wait: 15 }).yaw + 0, 0);
  assert.equal(hold([0, 0, 0], [0, 0, 0.4]).yaw + 0, 0);
});
