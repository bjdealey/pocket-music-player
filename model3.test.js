// The checks for the third generation. Which one a page shows is read when its modules load, so this needs a file of its own.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":3}' }, configurable: true });
const { LAYOUT, buildParts } = await import('./model.js?v=773474a659');
const { HOLD_TRAVEL_MM, SLOT } = await import('./ports.js?v=773474a659');
const { DOCK, DOCK_CABLE, REMOTE } = await import('./ports3.js?v=773474a659');
const { CLEAR, PLUGS, createCord, shiftOf } = await import('./cords.js?v=773474a659');
const { VERSIONS, buttonDown, buttonUp, cableMessage, createIpod, current, press, rowsOf, switchVersion, tick, turn } = await import('./ipod.js?v=773474a659');
const { FLOATS_PER_VERTEX } = await import('./shapes.js?v=773474a659');
const { BODY } = await import('./view.js?v=773474a659');

const parts = Object.fromEntries(buildParts().map(({ name, vertices }) => [name, vertices]));
const bounds = (...names) => [0, 1, 2].map((axis) => {
  const values = names.flatMap((name) => [...parts[name].filter((_, i) => i % FLOATS_PER_VERTEX === axis)]);
  return values.reduce(([low, high], value) => [Math.min(low, value), Math.max(high, value)], [Infinity, -Infinity]);
});
const near = (actual, expected, within = 0.02) => actual.flat().forEach((value, i) => assert.ok(Math.abs(value - expected.flat()[i]) < within, `${actual} is not ${expected}`));
// Opens rows by their labels, one after the other, from the main menu.
const open = (ipod, ...labels) => {
  while (current(ipod).id !== 'main') press(ipod, 'menu');
  for (const label of labels) {
    current(ipod).selected = rowsOf(ipod).findIndex((row) => row.label === label);
    assert.ok(current(ipod).selected >= 0, `${label} is not on ${current(ipod).id}`);
    press(ipod, 'select');
  }
};
const labels = (ipod) => rowsOf(ipod).map(({ label }) => label);

test('the shell has the published size, and is white in front of steel', () => {
  near(bounds('steel', 'panel'), [[-30.5, 30.5], [-52.05, 52.05], [-7.85, 7.85]]);
  near([bounds('steel')[2][1]], [bounds('panel')[2][0]]);
});

test('window, buttons and wheel are centered, apart from each other and inside the flat front', () => {
  const { window: glass, buttons, wheel } = LAYOUT;
  near(bounds('screen').slice(0, 2), [[-21, 21], [glass.y - 17.3, glass.y + 17.3]]);
  const row = [buttons.y - buttons.radius, buttons.y + buttons.radius];
  const [above, below] = [row[0] - (glass.y + glass.height / 2), wheel.y - wheel.ring - row[1]];
  assert.ok(above > 2 && below > 2, `${[above, below]}`);
  assert.ok(buttons.apart > 2 * buttons.radius);
  assert.ok(1.5 * buttons.apart + buttons.radius < BODY.width / 2 - 3.2);
  assert.ok(wheel.y + wheel.ring < BODY.height / 2 - 3.2);
});

test('every opening lies in the flat part of the steel, and the jack and the dock connector are in the middle', () => {
  const [low, high] = [3.95 - BODY.back, 2.95];
  for (const name of ['ports', 'jack', 'dock']) {
    const [, , z] = bounds(name);
    assert.ok(z[0] > low && z[1] < high, `${name}: ${z}`);
  }
  for (const name of ['jack', 'dock', 'cable']) near([bounds(name)[0][0] + bounds(name)[0][1]], [0]);
  assert.ok(REMOTE.middle[0] + REMOTE.wide / 2 < bounds('jack')[0][0]);
  assert.ok(SLOT[0] > bounds('jack')[0][1]);
});

test('the Hold switch stays in its slot', () => {
  const [x] = bounds('hold');
  assert.ok(x[0] >= SLOT[0] && x[1] + HOLD_TRAVEL_MM <= SLOT[1], `${x}`);
});

test("the dock cable's plug fits the connector, and its cord leaves downwards", () => {
  assert.ok(2 * 10.6 < DOCK.wide - 2 * DOCK.rim + 0.2);
  assert.ok(DOCK_CABLE.wide > DOCK.wide / 2); // it covers the opening
  const view = { yaw: 0, pitch: 0 };
  near(shiftOf(view, 'cable', CLEAR), [0, CLEAR, 0]);
  near(shiftOf(view, 'earphones', CLEAR), [0, -CLEAR, 0]);
  assert.equal(PLUGS.cable.way, 1);
  assert.equal(typeof createCord('cable').follow, 'function');
});

test('every vertex is a real number with a unit normal', () => {
  for (const [name, vertices] of Object.entries(parts)) {
    assert.ok(vertices.every(Number.isFinite), name);
    for (let i = 0; i < vertices.length; i += FLOATS_PER_VERTEX) assert.ok(Math.abs(Math.hypot(...vertices.subarray(i + 3, i + 6)) - 1) < 0.35, name);
  }
});

test('it runs its own versions, with the menus of each', () => {
  assert.deepEqual(VERSIONS, ['2.0', '2.1', '2.3']);
  const ipod = createIpod();
  assert.deepEqual(labels(ipod), ['Playlists', 'Browse', 'Extras', 'Settings', 'Backlight']);
  switchVersion(ipod, '2.3');
  while (ipod.booting) tick(ipod, 0.5);
  assert.deepEqual(labels(ipod), ['Music', 'Extras', 'Settings', 'Shuffle Songs', 'Backlight']);
  assert.equal(rowsOf(ipod, { id: 'about' }).find(({ label }) => label === 'Capacity').value, '13.9 GB');
});

test('every row on every screen opens in every version', () => {
  for (const version of VERSIONS) {
    const ipod = createIpod(version);
    const seen = new Set();
    const visit = (screen) => {
      if (seen.has(screen.id + (screen.title ?? '')) || screen.id === 'brick') return;
      seen.add(screen.id + (screen.title ?? ''));
      for (const row of rowsOf(ipod, screen)) {
        assert.ok(row.label ?? row.value !== undefined, `${version} ${screen.id}`);
        if (row.open) visit({ day: new Date(2003, 3, 28), ...row.open });
      }
    };
    visit({ id: 'main' });
    assert.ok(seen.size > 20, `${seen.size}`);
  }
});

test('Settings, Main Menu chooses what the main menu shows, and Settings always stays', () => {
  const ipod = createIpod();
  open(ipod, 'Settings', 'Main Menu', 'Artists');
  press(ipod, 'menu');
  open(ipod, 'Settings', 'Main Menu', 'Browse');
  while (current(ipod).id !== 'main') press(ipod, 'menu');
  assert.deepEqual(labels(ipod), ['Playlists', 'Artists', 'Extras', 'Settings', 'Backlight']);
});

test('holding Select on a song adds it to the On-The-Go playlist, which can be cleared', () => {
  const ipod = createIpod();
  open(ipod, 'Browse', 'Songs');
  const [title] = labels(ipod);
  buttonDown(ipod, 'select');
  tick(ipod, 1.1);
  buttonUp(ipod, 'select');
  assert.equal(current(ipod).id, 'songs'); // it did not start to play
  open(ipod, 'Playlists', 'On-The-Go');
  assert.deepEqual(labels(ipod), [title, 'Clear Playlist']);
  current(ipod).selected = 1;
  press(ipod, 'select');
  assert.deepEqual(labels(ipod), ['Clear Playlist']);
});

test('Select in Now Playing goes from the time to the rating and back, and the wheel sets the stars', () => {
  const ipod = createIpod();
  open(ipod, 'Browse', 'Songs');
  press(ipod, 'select');
  press(ipod, 'select');
  assert.deepEqual([ipod.queue.scrubbing, ipod.queue.rating], [true, false]);
  press(ipod, 'select');
  assert.deepEqual([ipod.queue.scrubbing, ipod.queue.rating], [false, true]);
  turn(ipod, 500);
  assert.deepEqual([...ipod.ratings.values()], [5]);
  press(ipod, 'select');
  assert.deepEqual([ipod.queue.scrubbing, ipod.queue.rating], [false, false]);
});

test('after an update the main menu comes back while the cable is still in', () => {
  const ipod = createIpod();
  ipod.cable = 0;
  assert.equal(cableMessage(ipod).text, 'Do not disconnect.');
  ipod.cable = 1000;
  assert.equal(cableMessage(ipod), null);
});
