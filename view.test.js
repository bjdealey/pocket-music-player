import test from 'node:test';
import assert from 'node:assert/strict';
import { BODY, EYE, axes, pointOnFront, shortestTurn } from './view.js?v=c10a734cfa';

// Where a point of the body appears, from the middle of the stage.
function project(view, point) {
  const turned = [0, 1, 2].map((i) => axes(view).reduce((sum, axis, k) => sum + axis[i] * point[k], 0));
  const nearer = EYE / (EYE - turned[2] + BODY.depth / 2);
  return [turned[0] * nearer, turned[1] * nearer];
}

const onFront = (u, v) => [u, v, BODY.depth / 2];

test('a point on the turned front is found again from where it appears', () => {
  for (const view of [{ yaw: 0, pitch: 0 }, { yaw: 40, pitch: -30 }, { yaw: -65, pitch: 20 }]) {
    const [u, v] = pointOnFront(view, ...project(view, onFront(12, 34)));
    assert.ok(Math.abs(u - 12) < 1e-9 && Math.abs(v - 34) < 1e-9);
  }
});

test('unturned, the front appears at exactly its true size', () => {
  assert.deepEqual(project({ yaw: 0, pitch: 0 }, onFront(30.9, 51)), [30.9, 51]);
});

test('the shortest turn crosses the seam, however far apart the angles are', () => {
  assert.deepEqual([[170, -170], [-170, 170], [0, 720], [0, -900], [10, 40]].map(([from, to]) => shortestTurn(from, to)), [20, -20, 0, -180, 30]);
});
