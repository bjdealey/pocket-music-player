import test from 'node:test';
import assert from 'node:assert/strict';
import { LAYOUT, buildParts } from './model.js?v=00fcb26a23';
import { CABLE, EARPHONES, HOLD_TRAVEL_MM, PLUG_MM, SOCKET } from './ports.js?v=00fcb26a23';
import { FLOATS_PER_VERTEX } from './shapes.js?v=00fcb26a23';

const parts = Object.fromEntries(buildParts().map(({ name, vertices }) => [name, vertices]));

const column = (vertices, index) => vertices.filter((_, i) => i % FLOATS_PER_VERTEX === index);
const bounds = (...names) => [0, 1, 2].map((axis) => {
  const values = names.flatMap((name) => [...column(parts[name], axis)]);
  return values.reduce(([low, high], value) => [Math.min(low, value), Math.max(high, value)], [Infinity, -Infinity]);
});
const near = (actual, expected, within = 0.02) => actual.flat().forEach((value, i) => assert.ok(Math.abs(value - expected.flat()[i]) < within, `${actual} is not ${expected}`));

test('the shell has the real size', () => {
  near(bounds('steel', 'clear'), [[-30.9, 30.9], [-51, 51], [-9.95, 9.95]]);
});

test('window, ring, wheel and Select have the sizes measured from photos', () => {
  near(bounds('screen').slice(0, 2), [[-20.8, 20.8], [-45.9, -11.6]]);
  near(bounds('menu', 'next', 'play', 'previous').slice(0, 2), [[-25.8, 25.8], [-7, 44.6]]);
  near(bounds('wheel')[0], [-19.87, 19.87]);
  near(bounds('select')[0], [-7.05, 7.05]);
});

test('the front is symmetric left to right, with equal margins above the window and beside the ring', () => {
  for (const name of ['steel', 'clear', 'panel', 'seam', 'surround', 'screen', 'menu', 'play', 'wheel', 'select']) {
    const [[left, right]] = bounds(name);
    assert.ok(Math.abs(left + right) < 0.01, `${name}: ${left} to ${right}`);
  }
  const [previous, next] = [bounds('previous'), bounds('next')];
  near([[-previous[0][1], -previous[0][0]], previous[1], previous[2]], next, 0.01);
  near([[51 + bounds('screen')[1][0]]], [[30.9 + previous[0][0]]], 0.01);
});

test('the jack is in the middle, with FireWire and Hold equally far to each side on one line', () => {
  const middle = ([low, high]) => (low + high) / 2;
  const hold = bounds('hold');
  near([[middle(bounds('ports')[0]), middle(bounds('jack')[0])]], [[0, 0]], 0.01);
  near([[-middle(bounds('firewire')[0]), middle(bounds('firewire')[2])]], [[middle(hold[0]) + HOLD_TRAVEL_MM / 2, middle(hold[2])]], 0.01);
});

test('every vertex is a real number with a unit normal', () => {
  for (const [name, vertices] of Object.entries(parts)) {
    assert.ok(vertices.every(Number.isFinite), name);
    for (let i = 0; i < vertices.length; i += FLOATS_PER_VERTEX) {
      const length = Math.hypot(...vertices.subarray(i + 3, i + 6));
      assert.ok(Math.abs(length - 1) < 0.35, `${name}: normal length ${length}`);
    }
  }
});

test('the buttons sit where their names say, and Hold is on the right of the top edge', () => {
  const middle = (name) => bounds(name).map(([low, high]) => (low + high) / 2);
  assert.ok(middle('menu')[1] < LAYOUT.wheel.y && middle('play')[1] > LAYOUT.wheel.y);
  assert.ok(middle('previous')[0] < 0 && middle('next')[0] > 0);
  assert.ok(middle('hold')[0] > 0 && middle('hold')[1] < -50);
});

test('a standard FireWire plug fits: the hole in the shell is 11.3 x 6.2 mm', () => {
  // The tongue and the springs lie inside; what is left of the shell's walls is its hole and its rolled edge, 0.6 mm wide.
  const [x, , z] = bounds('firewire');
  near([x[1] - x[0], z[1] - z[0]], [11.3 + 1.2, 6.2 + 1.2], 0.02);
  near([(x[0] + x[1]) / 2, (z[0] + z[1]) / 2], SOCKET.middle, 0.02);
});

test('a standard headphone plug fits: the jack is at least 14 mm deep', () => {
  const [, y] = bounds('jack');
  assert.ok(PLUG_MM === 14 && y[1] - y[0] >= PLUG_MM - 1, `${y}`); // its sleeve starts 0.95 mm below the plate
});

test('both plugs sit in their ports, side by side', () => {
  const [cable, earphones] = [bounds('cable'), bounds('earphones')];
  near([cable[1][1] + 50.95, earphones[1][1] + 50.95], [CABLE.shell, PLUG_MM + 0.95], 0.05);
  near([[-51 - cable[1][0], -51 - earphones[1][0]]], [[CABLE.sleeve, EARPHONES.sleeve]], 0.1);
  assert.ok(cable[0][1] < -4 && earphones[0][0] > -3.1, 'they do not touch');
});

test('the Hold switch has the size measured from photos', () => {
  near(bounds('hold')[0], [9.75, 20.35], 0.06);
  // It slides to the right when Hold is off, and must stay in its slot, which ends at 22.2.
  assert.ok(bounds('hold')[0][1] + HOLD_TRAVEL_MM <= 22.2);
});

test('the ports plate stays inside the shell', () => {
  const [x, y, z] = bounds('ports');
  assert.ok(x[0] > -30.9 && x[1] < 30.9 && y[0] > -51.2 && z[0] > -9.95 && z[1] < 9.95, `${[x, y, z]}`);
});
