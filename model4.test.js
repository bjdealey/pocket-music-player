// The checks for the fourth generation. Which one a page shows is read when its modules load, so this needs a file of its own.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":4}' }, configurable: true });
const { LAYOUT, buildParts } = await import('./model.js?v=765aa2e26e');
const { HOLD_TRAVEL_MM, SLOT } = await import('./ports.js?v=765aa2e26e');
const { VERSIONS, buttonDown, buttonUp, createIpod, current, press, rowsOf, switchVersion, tick } = await import('./ipod.js?v=765aa2e26e');
const { FLOATS_PER_VERTEX } = await import('./shapes.js?v=765aa2e26e');
const { BODY } = await import('./view.js?v=765aa2e26e');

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
const hold = (ipod, seconds, ...buttons) => {
  buttons.forEach((button) => buttonDown(ipod, button));
  for (let i = 0; i < seconds * 10; i++) tick(ipod, 0.1);
  buttons.forEach((button) => buttonUp(ipod, button));
};

test('the shell has the published size, and is white in front of steel', () => {
  near(bounds('steel', 'panel'), [[-30.5, 30.5], [-52.05, 52.05], [-7.25, 7.25]]);
  near([bounds('steel')[2][1]], [bounds('panel')[2][0]]);
});

test('window, wheel and Select are centered, and the wheel is as far from the window as from the bottom', () => {
  const { window: glass, wheel } = LAYOUT;
  near(bounds('screen').slice(0, 2), [[-20.9, 20.9], [glass.y - 17.2, glass.y + 17.2]]);
  near(bounds('wheel').slice(0, 2), [[-21.65, 21.65], [wheel.y - 21.65, wheel.y + 21.65]]);
  near(bounds('select').slice(0, 2), [[-6.95, 6.95], [wheel.y - 6.95, wheel.y + 6.95]]);
  near([wheel.y - wheel.ring - (glass.y + glass.height / 2)], [BODY.height / 2 - wheel.y - wheel.ring], 0.1);
});

test('the wheel and Select are level with the front, with a gap around each', () => {
  for (const name of ['wheel', 'select']) near([bounds(name)[2][1]], [BODY.front]);
  assert.ok(bounds('well')[0][1] > bounds('wheel')[0][1]);
});

test('every opening lies in the flat part of the steel, and the Hold switch stays in its slot', () => {
  for (const name of ['ports', 'jack', 'dock']) {
    const [, , z] = bounds(name);
    assert.ok(z[0] > 3 - BODY.back && z[1] < 2.55, `${name}: ${z}`);
  }
  const [x] = bounds('hold');
  assert.ok(x[0] >= SLOT[0] && x[1] + HOLD_TRAVEL_MM <= SLOT[1], `${x}`);
});

test('every vertex is a real number with a unit normal', () => {
  for (const [name, vertices] of Object.entries(parts)) {
    assert.ok(vertices.every(Number.isFinite), name);
    for (let i = 0; i < vertices.length; i += FLOATS_PER_VERTEX) assert.ok(Math.abs(Math.hypot(...vertices.subarray(i + 3, i + 6)) - 1) < 0.35, name);
  }
});

test('it runs its own versions, and the later one has podcasts', () => {
  assert.deepEqual(VERSIONS, ['3.0', '3.1.1']);
  const ipod = createIpod();
  assert.deepEqual(labels(ipod), ['Music', 'Extras', 'Settings', 'Shuffle Songs', 'Backlight']);
  open(ipod, 'Music');
  assert.ok(!labels(ipod).includes('Podcasts'));
  switchVersion(ipod, '3.1.1');
  while (ipod.booting) tick(ipod, 0.5);
  open(ipod, 'Music');
  assert.equal(labels(ipod)[4], 'Podcasts');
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
        if (row.open) visit({ day: new Date(2004, 6, 19), ...row.open });
      }
    };
    visit({ id: 'main' });
    assert.ok(seen.size > 20, `${seen.size}`);
  }
});

test('an On-The-Go playlist can lose a song, and be saved under a name of its own', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Songs');
  const [first, second] = labels(ipod);
  hold(ipod, 1.2, 'select');
  current(ipod).selected = 1;
  hold(ipod, 1.2, 'select');
  open(ipod, 'Music', 'Playlists', 'On-The-Go');
  assert.deepEqual(labels(ipod), [first, second, 'Save Playlist', 'Clear Playlist']);
  hold(ipod, 1.2, 'select');
  assert.deepEqual(labels(ipod), [second, 'Save Playlist', 'Clear Playlist']);
  open(ipod, 'Music', 'Playlists', 'On-The-Go', 'Save Playlist', 'Save Playlist');
  assert.deepEqual(labels(ipod), ['Save Playlist', 'Clear Playlist']);
  open(ipod, 'Music', 'Playlists', 'On-The-Go', 'Save Playlist', 'Save Playlist'); // nothing to save
  press(ipod, 'menu');
  assert.deepEqual(labels(ipod).slice(-2), ['New Playlist 1', 'On-The-Go']);
  open(ipod, 'Music', 'Playlists', 'New Playlist 1');
  assert.deepEqual(labels(ipod), [second]);
});

test('Menu and Select together restart it, and Menu and Play do not', () => {
  const ipod = createIpod();
  hold(ipod, 5, 'menu', 'select');
  assert.equal(ipod.booting, 0);
  hold(ipod, 6.2, 'menu', 'select');
  assert.ok(ipod.booting > 0);
  const other = createIpod();
  hold(other, 6.2, 'menu', 'play');
  assert.equal(other.booting, 0);
});

test('the clicker sounds in the speaker, the headphones or both, or not at all', () => {
  const ipod = createIpod();
  const heard = {};
  open(ipod, 'Settings');
  current(ipod).selected = labels(ipod).indexOf('Clicker');
  for (let i = 0; i < 4; i++) {
    const before = ipod.clicks;
    const { value } = rowsOf(ipod)[current(ipod).selected];
    buttonDown(ipod, 'select');
    heard[value] = ipod.clicks > before;
    buttonUp(ipod, 'select');
  }
  assert.deepEqual(heard, { Speaker: true, Both: true, Off: false, Headphones: true });
});
