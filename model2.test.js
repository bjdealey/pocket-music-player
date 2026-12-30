// The same checks for the second generation. Which one a page shows is read when its modules load, so this needs a file of its own.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":2}' }, configurable: true });
const { LAYOUT, buildParts } = await import('./model.js?v=765aa2e26e');
const { COVER, HOLD_TRAVEL_MM, OPENING, SLOT, SOCKET } = await import('./ports.js?v=765aa2e26e');
const { VERSIONS, createIpod, rowsOf } = await import('./ipod.js?v=765aa2e26e');
const { FLOATS_PER_VERTEX } = await import('./shapes.js?v=765aa2e26e');

const parts = Object.fromEntries(buildParts().map(({ name, vertices }) => [name, vertices]));
const bounds = (...names) => [0, 1, 2].map((axis) => {
  const values = names.flatMap((name) => [...parts[name].filter((_, i) => i % FLOATS_PER_VERTEX === axis)]);
  return values.reduce(([low, high], value) => [Math.min(low, value), Math.max(high, value)], [Infinity, -Infinity]);
});
const near = (actual, expected, within = 0.02) => actual.flat().forEach((value, i) => assert.ok(Math.abs(value - expected.flat()[i]) < within, `${actual} is not ${expected}`));

test('the shell is as wide and high as the first one, and 18.3 mm deep', () => {
  near(bounds('steel', 'clear'), [[-30.9, 30.9], [-51, 51], [-8.35, 9.95]]);
});

test('the three openings are in line, with the jack in the middle, and lie inside the steel', () => {
  const [x, , z] = bounds('ports');
  near([x[1] + x[0]], [0]);
  assert.ok(x[1] < 25 && z[0] > -6.2 && z[1] < 4.2, `${[x, z]}`); // the steel begins to curve in beyond
  near([(bounds('jack')[0][0] + bounds('jack')[0][1]) / 2], [0]);
});

test('the Hold switch stays in its slot', () => {
  const [x] = bounds('hold');
  assert.ok(x[0] >= SLOT[0] && x[1] + HOLD_TRAVEL_MM <= SLOT[1], `${x}`);
});

test('the cover fills the opening over the whole socket, and clears the cable when it is open', () => {
  const [left, right] = COVER.box;
  assert.ok(left > -16.2 - OPENING.wide / 2 + OPENING.frame && right < -16.2 + OPENING.wide / 2 - OPENING.frame);
  const [socket] = bounds('firewire');
  assert.ok(socket[0] > left && socket[1] < right + 0.1, `${socket}`);
  near([(socket[0] + socket[1]) / 2], [SOCKET.middle[0]]);
  // Turned by its angle about the hinge, its underside is what comes nearest to the cable.
  const angle = (COVER.opens * Math.PI) / 180;
  const nearest = Math.max(...Array.from({ length: parts.cover.length / FLOATS_PER_VERTEX }, (_, i) => {
    const [px, py] = parts.cover.subarray(i * FLOATS_PER_VERTEX);
    return [COVER.hinge[0] + (px - COVER.hinge[0]) * Math.cos(angle) + (py - COVER.hinge[1]) * Math.sin(angle), COVER.hinge[1] - (px - COVER.hinge[0]) * Math.sin(angle) + (py - COVER.hinge[1]) * Math.cos(angle)];
  }).filter(([, y]) => y < -51.2).map(([x]) => x));
  assert.ok(nearest < bounds('cable')[0][0], `${nearest}`);
});

test('every vertex is a real number with a unit normal', () => {
  for (const [name, vertices] of Object.entries(parts)) {
    assert.ok(vertices.every(Number.isFinite), name);
    for (let i = 0; i < vertices.length; i += FLOATS_PER_VERTEX) assert.ok(Math.abs(Math.hypot(...vertices.subarray(i + 3, i + 6)) - 1) < 0.35, name);
  }
});

test('it starts with 1.2, offers nothing older, and shows its own capacity', () => {
  assert.deepEqual(VERSIONS, ['1.2', '1.3', '1.5']);
  const ipod = createIpod();
  assert.equal(ipod.version, '1.2');
  assert.equal(rowsOf(ipod, { id: 'about' }).find(({ label }) => label === 'Capacity').value, '9.2 GB');
  assert.equal(LAYOUT.wheel.ring, 25.8);
});
