// The checks for the third iPod nano: the sixth generation's software on a short wide body. Which model a page shows is read when its modules load.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":"nano3","colornano3":"Green"}' }, configurable: true });
const { NAME, serialOf } = await import('./brands.js?v=0e409d6ae5');
const { PLUGS } = await import('./cords.js?v=0e409d6ae5');
const { COLOR, COLORS, GENERATION, GENERATIONS, MODELS } = await import('./generation.js?v=0e409d6ae5');
const { LAYOUT, buildParts } = await import('./model.js?v=0e409d6ae5');
const { VERSIONS, createIpod, current, press, rowsOf, storage, titleOf, turn } = await import('./ipod.js?v=0e409d6ae5');
const { SLOT } = await import('./ports.js?v=0e409d6ae5');
const { STRIP } = await import('./ports3.js?v=0e409d6ae5');
const { HEIGHT, WIDTH, draw } = await import('./screen5.js?v=0e409d6ae5');
const { FLOATS_PER_VERTEX } = await import('./shapes.js?v=0e409d6ae5');
const { BODY, LCD } = await import('./view.js?v=0e409d6ae5');

const parts = Object.fromEntries(buildParts().map(({ name, vertices }) => [name, vertices]));
const span = (axis, ...names) => names.flatMap((name) => [...parts[name].filter((_, i) => i % FLOATS_PER_VERTEX === axis)]).reduce(([low, high], at) => [Math.min(low, at), Math.max(high, at)], [Infinity, -Infinity]);
const near = (actual, expected, within = 0.02) => actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < within, `${actual} is not ${expected}`));
const labels = (ipod) => rowsOf(ipod).map(({ label }) => label);
const choose = (ipod, label) => {
  assert.ok(labels(ipod).includes(label), `${label} is not on ${current(ipod).id}: ${labels(ipod)}`);
  turn(ipod, labels(ipod).indexOf(label) - current(ipod).selected);
};
const open = (ipod, ...path) => {
  while (current(ipod).id !== 'main') press(ipod, 'menu');
  for (const label of path) {
    choose(ipod, label);
    press(ipod, 'select');
  }
};

test('it has a place of its own among the models, and six colors', () => {
  assert.equal(GENERATIONS[MODELS.indexOf('nano3')], 'Nano 3');
  assert.equal(GENERATIONS.length, MODELS.length);
  assert.deepEqual(COLORS, ['Silver', 'Blue', 'Green', 'Pink', 'Black', 'Red']);
  assert.equal(COLOR, 'Green');
  assert.equal(GENERATION, 6);
});

test('the body has the published size', () => {
  near([BODY.width, BODY.height, BODY.front + BODY.back], [52.3, 69.8, 6.5]);
  for (const [axis, size] of [52.3, 69.8].entries()) near(span(axis, 'panel', 'steel'), [-size / 2, size / 2]);
  for (const [name, vertices] of Object.entries(parts)) assert.ok(vertices.every(Number.isFinite), name);
});

test('the window shows the whole screen, and clears the wheel', () => {
  const { window: { width, height, y }, wheel } = LAYOUT;
  const high = (LCD.mm * LCD.down) / LCD.across;
  assert.ok(LCD.mm < width && high < height);
  assert.ok(Math.abs(LCD.across / (LCD.mm / 25.4) - 204) < 0.5); // dots to the inch
  assert.ok(y + height / 2 < wheel.y - wheel.ring);
  assert.ok(wheel.y + wheel.ring < BODY.height / 2);
});

test('Hold, the dock connector and the jack lie side by side in the strip at the bottom', () => {
  for (const { way } of Object.values(PLUGS)) assert.equal(way, 1);
  for (const name of ['cable', 'earphones', 'dock', 'jack', 'hold']) assert.ok(span(1, name)[1] > BODY.height / 2 - 0.1, name);
  assert.ok(SLOT[1] < span(0, 'dock')[0] && span(0, 'dock')[1] < span(0, 'jack')[0]);
  assert.ok(-STRIP.wide / 2 < SLOT[0] && span(0, 'jack')[1] < STRIP.wide / 2);
});

test('its menus, in every version', () => {
  assert.deepEqual(VERSIONS, ['1.0', '1.0.1', '1.0.2', '1.0.3', '1.1', '1.1.2', '1.1.3']);
  for (const version of VERSIONS) {
    const ipod = createIpod(version);
    assert.equal(titleOf(current(ipod)), NAME);
    assert.deepEqual(labels(ipod), ['Music', 'Videos', 'Photos', 'Podcasts', 'Extras', 'Settings', 'Shuffle Songs']);
    open(ipod, 'Music');
    assert.deepEqual(labels(ipod), ['Cover Flow', 'Playlists', 'Artists', 'Albums', 'Compilations', 'Songs', 'Genres', 'Composers', 'Audiobooks']);
    open(ipod, 'Settings');
    assert.deepEqual(labels(ipod), ['About', 'Shuffle', 'Repeat', 'Main Menu', 'Music Menu', 'Volume Limit', 'Backlight', 'Brightness', 'Audiobooks', 'EQ', 'Sound Check', 'Clicker', 'Date & Time', 'Sort By', 'Language', 'Legal', 'Reset Settings', 'Simulator']);
    open(ipod, 'Videos', 'Video Settings');
    assert.ok(rowsOf(ipod).every(({ value }) => value), 'every setting has a value');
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
  assert.ok(seen.has('about') && seen.has('legal') && seen.size > 40, `${seen.size}`);
});

test('About has three pages, which Select goes through', () => {
  const ipod = createIpod('1.1.3');
  open(ipod, 'Settings', 'About');
  const pages = [0, 1, 2].map(() => {
    const page = { labels: labels(ipod), words: draw(ipod).join() };
    press(ipod, 'select');
    return page;
  });
  assert.deepEqual(pages.map((page) => page.labels.slice(1)), [['Used', 'Free'], ['Songs', 'Videos', 'Podcasts', 'Photos', 'Games', 'Contacts'], ['Serial Number', 'Model', 'Version']]);
  assert.equal(new Set(pages.map(({ words }) => words)).size, 3);
  assert.deepEqual(labels(ipod), pages[0].labels); // round again
  press(ipod, 'previous');
  const { used, free, part } = storage();
  assert.ok(part >= 0 && part <= 1 && [used, free].every((size) => /^\d+\.\d GB$/.test(size)));
  current(ipod).page = 2;
  assert.equal(rowsOf(ipod)[1].value, serialOf());
});

test('the right half follows the chosen row, and a kept picture is not shown for another', () => {
  const ipod = createIpod();
  let now = new Date(2007, 8, 6, 14, 35, 20);
  ipod.now = () => now;
  const half = () => { const words = draw(ipod); return Array.from({ length: HEIGHT }, (_, y) => words.slice(y * WIDTH + WIDTH / 2, (y + 1) * WIDTH).join()).join(); };
  choose(ipod, 'Extras');
  const clock = half();
  assert.equal(half(), clock);
  now = new Date(2007, 8, 6, 14, 35, 21);
  assert.notEqual(half(), clock);
  choose(ipod, 'Settings');
  assert.notEqual(half(), clock);
  open(ipod, 'Settings');
  choose(ipod, 'Shuffle');
  const off = half();
  press(ipod, 'select');
  assert.notEqual(half(), off);
});

test('photos fill the screen, and nine rows fit on it', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Songs');
  turn(ipod, 8);
  assert.equal(current(ipod).top, 0);
  turn(ipod, 1);
  assert.equal(current(ipod).top, 1);
  open(ipod, 'Photos', 'Photo Library');
  press(ipod, 'select');
  assert.equal(current(ipod).id, 'photo');
  const words = draw(ipod);
  assert.ok([0, WIDTH - 1, words.length - 1].every((at) => words[at] !== 0xff000000));
});
