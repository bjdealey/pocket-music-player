import test from 'node:test';
import assert from 'node:assert/strict';
import { CLEAR, PLUGS, SKIN_INDICES, carried, createCord, placeOn, seen, shiftOf, skinOf } from './cords.js?v=73cff617c2';
import { axes, seenAt } from './view.js?v=73cff617c2';

const names = Object.keys(PLUGS);
const FRAME = 1 / 60;
const views = [-180, -90, -40, 0, 60, 90, 135].flatMap((yaw) => [-108, -90, -55, 0, 40, 90, 108].map((pitch) => ({ yaw, pitch })));

const settle = (cord, view, options, most = 900) => {
  for (let frame = 1; frame <= most; frame++) {
    const { nodes, moves } = cord.follow(view, 0, 80, FRAME, options);
    if (!moves) return { nodes, frame };
  }
  return assert.fail('it never rests');
};
const apart = (a, b) => Math.hypot(...a.map((part, i) => part - b[i]));

test('however the body is turned, a cord starts at its plug and ends beyond the top of the picture', () => {
  for (const view of views) for (const name of names) for (const top of [61, 300]) for (const out of [0, 60]) {
    const { nodes } = createCord(name).follow(view, out, top, FRAME);
    const plug = seenAt(view, placeOn(view, name, out, PLUGS[name].sleeve + 1.5));
    assert.ok(Math.hypot(...seen(nodes[1]).map((part, i) => part - plug[i])) < 1e-9);
    assert.ok(seen(nodes.at(-1))[1] < -top - 30);
    assert.ok(nodes.every((node) => node.every(Number.isFinite) && Math.abs(node[2] - 9.95) < 190), 'within what the picture can show');
  }
});

test('a cord never parts from its plug or kinks where it is seen, while the plug goes in and is carried about', () => {
  for (const view of [{ yaw: 20, pitch: -50 }, { yaw: 0, pitch: 0 }, { yaw: 160, pitch: 0 }]) for (const name of names) {
    const cord = createCord(name);
    const moves = [...Array.from({ length: 33 }, (_, i) => ({ out: 130 * (1 - i / 32) ** 2 })),
      ...Array.from({ length: 10 }, (_, i) => ({ out: 2 * i })),
      ...Array.from({ length: 60 }, (_, i) => carried(view, name, 50 * Math.sin(i / 9), 40 * Math.sin(i / 7)))];
    for (const { out, loose } of moves) {
      const { nodes } = cord.follow(view, out, 80, FRAME, { loose });
      const own = axes(view);
      const place = (up) => { const at = placeOn(view, name, out, up, loose); return [0, 1, 2].map((i) => own.reduce((sum, axis, k) => sum + axis[i] * at[k], 0)); };
      assert.ok(apart(nodes[1], place(PLUGS[name].sleeve + 1.5)) < 1e-9);
      const ways = nodes.slice(1).map((node, i) => node.map((part, k) => (part - nodes[i][k]) / apart(node, nodes[i])));
      const bends = ways.slice(1).map((way, i) => way.reduce((sum, part, k) => sum + part * ways[i][k], 0)).filter((_, i) => seen(nodes[i + 1])[1] > -80);
      assert.ok(Math.min(1, ...bends) > 0.7, `${name} bends by ${Math.min(...bends)}`);
    }
  }
});

test('a cord swings after a quick turn and comes to rest', () => {
  for (const name of names) {
    const cord = createCord(name);
    settle(cord, { yaw: 0, pitch: 0 });
    const { frame } = settle(cord, { yaw: 40, pitch: -50 });
    assert.ok(frame > 25, `${name} rests after ${frame} frames`);
    const calm = createCord(name);
    calm.follow({ yaw: 0, pitch: 0 }, 0, 80, FRAME);
    settle(calm, { yaw: 40, pitch: -50 }, { calm: true });
  }
});

test('a cord is exactly where the finger holds it, in front of the body, and goes back when let go', () => {
  for (const view of [{ yaw: 0, pitch: 0 }, { yaw: 0, pitch: -55 }, { yaw: 180, pitch: 0 }]) for (const name of names) {
    const cord = createCord(name);
    const rest = settle(cord, view).nodes.slice();
    const [x, y] = seen(rest[12]);
    cord.hold(x, y);
    for (const [dx, dy] of [[25, 0], [-30, 40], [10, 90]]) {
      cord.pull(view, x + dx, y + dy);
      const { nodes } = cord.follow(view, 0, 80, FRAME);
      const away = nodes.map((node) => { const [atX, atY] = seen(node); return Math.hypot(atX - x - dx, atY - y - dy); });
      assert.ok(Math.min(...away) < 1e-6);
      const node = nodes[away.indexOf(Math.min(...away))];
      const own = axes(view).map((axis) => axis.reduce((sum, part, i) => sum + part * node[i], 0));
      assert.ok([30.9, 51, 9.95].some((half, i) => Math.abs(own[i]) > half), 'not inside the body');
    }
    cord.letGo();
    const { nodes } = settle(cord, view);
    assert.ok(apart(nodes[12], rest[12]) < 25, `${name} is ${apart(nodes[12], rest[12])} away`);
  }
});

test('a plug leaves its port straight, then goes up the picture or wherever it is carried', () => {
  for (const view of views) {
    shiftOf(view, 'cable', 12).forEach((part, i) => assert.ok(Math.abs(part - [0, -12, 0][i]) < 1e-9));
    const own = axes(view);
    const on = shiftOf(view, 'cable', 100).map((part, i) => part - shiftOf(view, 'cable', CLEAR)[i]);
    [0, 1, 2].forEach((i) => assert.ok(Math.abs(own.reduce((sum, axis, k) => sum + axis[i] * on[k], 0) - [0, -80, 0][i]) < 1e-9));
  }
  const view = { yaw: 0, pitch: -55 };
  const start = seenAt(view, placeOn(view, 'cable', CLEAR, 0));
  for (const [x, y] of [[0, -40], [30, 10], [-20, 70]]) {
    const { out, loose } = carried(view, 'cable', x, y);
    const [atX, atY] = seenAt(view, placeOn(view, 'cable', out, 0, loose));
    assert.ok(Math.hypot(atX - start[0] - x, atY - start[1] - y) < 8, `${atX - start[0]}, ${atY - start[1]} for ${x}, ${y}`);
  }
});

test('the skin of a cord is closed, round and smooth', () => {
  const view = { yaw: 30, pitch: -90 };
  for (const name of names) {
    const skin = skinOf(name, createCord(name).follow(view, 0, 80, FRAME).nodes, view);
    assert.ok(Math.max(...SKIN_INDICES) === skin.length / 6 - 1);
    let last = null;
    for (let i = 0; i < skin.length; i += 6 * 21) {
      const normal = [...skin.slice(i + 3, i + 6)];
      assert.ok(Math.abs(Math.hypot(...normal) - 1) < 1e-5);
      if (last) assert.ok(normal[0] * last[0] + normal[1] * last[1] + normal[2] * last[2] > 0.95);
      last = normal;
    }
  }
});
