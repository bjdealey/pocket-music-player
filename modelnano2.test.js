// The checks for the second iPod nano: what differs from the first. Which model a page shows is read when its modules load.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":"nano2","colornano2":"Red"}' }, configurable: true });
const { NAME } = await import('./brands.js?v=765aa2e26e');
const { PLUGS } = await import('./cords.js?v=765aa2e26e');
const { COLOR, COLORS, GENERATIONS, MODELS } = await import('./generation.js?v=765aa2e26e');
const { LAYOUT, buildParts } = await import('./model.js?v=765aa2e26e');
const { SEARCH_KEYS, VERSIONS, createIpod, current, press, rotate, rowsOf, tick, titleOf, turn } = await import('./ipod.js?v=765aa2e26e');
const { HEIGHT, WIDTH, draw } = await import('./screen5.js?v=765aa2e26e');
const { FLOATS_PER_VERTEX } = await import('./shapes.js?v=765aa2e26e');
const { BODY, LCD } = await import('./view.js?v=765aa2e26e');

const parts = Object.fromEntries(buildParts().map(({ name, vertices }) => [name, vertices]));
const span = (axis, ...names) => names.flatMap((name) => [...parts[name].filter((_, i) => i % FLOATS_PER_VERTEX === axis)]).reduce(([low, high], at) => [Math.min(low, at), Math.max(high, at)], [Infinity, -Infinity]);
const near = (actual, expected, within = 0.02) => actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < within, `${actual} is not ${expected}`));
const labels = (ipod) => rowsOf(ipod).map(({ label }) => label);
const open = (ipod, ...path) => {
  while (current(ipod).id !== 'main') press(ipod, 'menu');
  for (const label of path) {
    current(ipod).selected = labels(ipod).indexOf(label);
    assert.ok(current(ipod).selected >= 0, `${label} is not on ${current(ipod).id}: ${labels(ipod)}`);
    press(ipod, 'select');
  }
};
const type = (ipod, ...keys) => keys.forEach((key) => {
  turn(ipod, SEARCH_KEYS.indexOf(key) - current(ipod).at);
  press(ipod, 'select');
});

test('it has a place of its own among the models, and six colors', () => {
  assert.equal(GENERATIONS[MODELS.indexOf('nano2')], 'Nano 2');
  assert.equal(GENERATIONS.length, MODELS.length);
  assert.deepEqual(COLORS, ['Silver', 'Blue', 'Green', 'Pink', 'Black', 'Red']);
  assert.equal(COLOR, 'Red');
});

test('the body is a tube of the published size, closed at both ends', () => {
  for (const [axis, size] of [40, 90, 6.5].entries()) {
    const [low, high] = span(axis, 'panel');
    near([high - low, high + low], [size, 0]);
  }
  assert.ok(!parts.steel);
  near(span(0, 'caps').map(Math.abs), [19.55, 19.55]);
  for (const [name, vertices] of Object.entries(parts)) assert.ok(vertices.every(Number.isFinite), name);
});

test('the window shows the whole screen, and both plugs go into the bottom edge', () => {
  assert.ok(LCD.mm < LAYOUT.window.width && (LCD.mm * LCD.down) / LCD.across < LAYOUT.window.height);
  assert.equal(LCD.mm, 29.57); // 176 dots, 0.168 mm apart
  for (const { way } of Object.values(PLUGS)) assert.equal(way, 1);
  for (const name of ['cable', 'earphones', 'dock', 'jack']) assert.ok(span(1, name)[1] > BODY.height / 2 - 0.1, name);
  assert.ok(span(0, 'dock')[1] < span(0, 'jack')[0]);
});

test('its menus are the first one\'s, with Search under Music', () => {
  assert.deepEqual(VERSIONS, ['1.0', '1.1', '1.1.3']);
  for (const version of VERSIONS) {
    const ipod = createIpod(version);
    assert.equal(titleOf(current(ipod)), NAME);
    assert.deepEqual(labels(ipod), ['Music', 'Photos', 'Extras', 'Settings', 'Shuffle Songs']);
    open(ipod, 'Music');
    assert.deepEqual(labels(ipod), ['Playlists', 'Artists', 'Albums', 'Songs', 'Podcasts', 'Genres', 'Composers', 'Audiobooks', 'Search']);
    open(ipod, 'Settings');
    assert.deepEqual(labels(ipod).slice(0, -2), ['About', 'Main Menu', 'Shuffle', 'Repeat', 'Volume Limit', 'Backlight Timer', 'Audiobooks', 'EQ', 'Compilations', 'Sound Check', 'Clicker', 'Date & Time', 'Contacts', 'Language']);
  }
});

test('every row on every screen opens and can be drawn', () => {
  const ipod = createIpod();
  const seen = new Set();
  const visit = () => {
    const screen = current(ipod);
    const name = screen.id + (screen.title ?? '');
    if (seen.has(name)) return;
    seen.add(name);
    assert.equal(draw(ipod).length, WIDTH * HEIGHT);
    if (screen.typing || screen.locks) return;
    rowsOf(ipod).forEach((row, i) => {
      if (!row.open) return;
      const { length } = ipod.stack;
      current(ipod).selected = i;
      press(ipod, 'select');
      if (ipod.stack.length > length) visit();
      ipod.stack.length = length;
    });
  };
  visit();
  assert.ok(seen.has('search') && seen.size > 30, `${seen.size}`);
});

test('Search finds what is typed, lists it with Done, and Menu goes back to typing and then out', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Search');
  assert.deepEqual(labels(ipod), []);
  type(ipod, 'Done'); // with nothing typed it leaves
  assert.equal(current(ipod).id, 'music');
  open(ipod, 'Music', 'Songs');
  const word = labels(ipod)[0].normalize('NFD').toUpperCase().match(/[A-Z]{2,}/)[0].slice(0, 3);
  open(ipod, 'Music', 'Search');
  type(ipod, ...word, 'Z', 'Delete');
  press(ipod, 'next');
  assert.equal(current(ipod).typed, `${word} `);
  press(ipod, 'previous');
  assert.equal(current(ipod).typed, word);
  const found = rowsOf(ipod);
  assert.ok(found.length && found.every(({ label }) => label.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().includes(word)));
  assert.ok(found.filter(({ start }) => start).every(({ sign }) => !sign)); // songs have no sign in front
  for (const at of SEARCH_KEYS.keys()) { current(ipod).at = at; draw(ipod); }
  type(ipod, 'Done');
  assert.equal(rowsOf(ipod).length, found.length);
  assert.equal(current(ipod).selected, 0);
  press(ipod, 'menu');
  assert.ok(current(ipod).typing);
  press(ipod, 'menu');
  assert.equal(current(ipod).id, 'music');
});

test('a fast turn through a long list shows a letter for a moment', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Songs');
  rotate(ipod, 40, 900);
  assert.ok(ipod.letter);
  assert.equal(draw(ipod).length, WIDTH * HEIGHT);
  tick(ipod, 1);
  assert.equal(ipod.letter, null);
});
