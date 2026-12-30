// The checks for the iPod mini. Which model a page shows is read when its modules load, so this needs a file of its own.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":"mini","colormini":"Blue"}' }, configurable: true });
const { COLOR, COLORS, GENERATIONS, IS_BLACK, MODELS } = await import('./generation.js?v=765aa2e26e');
const { NAME } = await import('./brands.js?v=765aa2e26e');
const { MINI, MINI_LIGHT, measure } = await import('./font.js?v=765aa2e26e');
const { LAYOUT, buildParts } = await import('./model.js?v=765aa2e26e');
const { VERSIONS, VISIBLE_ROWS, createIpod, current, press, rowsOf, setCable, tick, titleOf, turn } = await import('./ipod.js?v=765aa2e26e');
const { DOCK, JACK_X, SLOT } = { ...await import('./ports.js?v=765aa2e26e'), ...await import('./ports3.js?v=765aa2e26e') };
const { HEIGHT, WIDTH, draw } = await import('./screen.js?v=765aa2e26e');
const { FLOATS_PER_VERTEX } = await import('./shapes.js?v=765aa2e26e');
const { BODY, LCD } = await import('./view.js?v=765aa2e26e');

const parts = Object.fromEntries(buildParts().map(({ name, vertices }) => [name, vertices]));
const size = (name, axis) => [...parts[name].filter((_, i) => i % FLOATS_PER_VERTEX === axis)].reduce(([low, high], at) => [Math.min(low, at), Math.max(high, at)], [Infinity, -Infinity]);
const near = (actual, expected, within = 0.02) => actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < within, `${actual} is not ${expected}`));
const labels = (ipod) => rowsOf(ipod).map(({ label }) => label);
const open = (ipod, ...path) => {
  while (current(ipod).id !== 'main') press(ipod, 'menu');
  for (const label of path) {
    current(ipod).selected = labels(ipod).indexOf(label);
    assert.ok(current(ipod).selected >= 0, `${label} is not on ${current(ipod).id}`);
    press(ipod, 'select');
  }
};

test('it has a place of its own among the models, and the five colors of 2004', () => {
  assert.equal(GENERATIONS[MODELS.indexOf('mini')], 'Mini');
  assert.deepEqual(COLORS, ['Silver', 'Gold', 'Blue', 'Pink', 'Green']);
  assert.equal(COLOR, 'Blue');
  assert.ok(!IS_BLACK); // which would turn the ports black
});

test('the metal is one tube around the whole body, with the ends closed inside it', () => {
  near(size('panel', 0), [-25.4, 25.4]);
  near(size('panel', 1), [-45.7, 45.7], 0.1);
  near(size('panel', 2), [-6.35, 6.35]);
  assert.equal(parts.steel, undefined);
  const [left, right] = size('caps', 0);
  assert.ok(left > -25.4 && right < 25.4 && -left === right);
});

test('the ports fit in the ends', () => {
  for (const name of ['ports', 'jack', 'dock']) {
    const [low, high] = size(name, 2);
    assert.ok(low > -BODY.back && high < BODY.front, `${name}: ${low}, ${high}`);
  }
  assert.ok(SLOT[0] > -25.4 && JACK_X < 25.4);
  assert.equal(DOCK.middle[0], 0);
});

test('the screen has 138 x 110 pixels, 1.67 inches across its corners, and fits behind the window', () => {
  assert.deepEqual([LCD.across, LCD.down], [WIDTH, HEIGHT]);
  const high = (LCD.mm * HEIGHT) / WIDTH;
  near([Math.hypot(LCD.mm, high) / 25.4], [1.67], 0.15);
  assert.ok(LCD.mm < LAYOUT.window.width - 2 * LAYOUT.screenBorder && high < LAYOUT.window.height - 2 * LAYOUT.screenBorder);
});

test('the menus follow the versions', () => {
  const first = createIpod('1.0');
  assert.deepEqual(labels(first), ['Playlists', 'Browse', 'Extras', 'Settings', 'Backlight']);
  assert.equal(titleOf(current(first)), NAME);
  for (const version of VERSIONS.slice(1)) {
    const ipod = createIpod(version);
    assert.deepEqual(labels(ipod), ['Music', 'Extras', 'Settings', 'Shuffle Songs', 'Backlight']);
    assert.equal(titleOf(current(ipod)), `${NAME} mini`);
    open(ipod, 'Music');
    assert.equal(labels(ipod).includes('Podcasts'), version === '1.4.1');
    open(ipod, 'Settings');
    assert.ok(!labels(ipod).includes('Audiobooks'));
  }
});

test('five rows fit on the screen, and the list scrolls after them', () => {
  const ipod = createIpod();
  open(ipod, 'Settings');
  turn(ipod, VISIBLE_ROWS - 1);
  assert.equal(current(ipod).top, 0);
  turn(ipod, 1);
  assert.equal(current(ipod).top, 1);
});

test('every row on every screen opens and can be drawn, in every version', () => {
  for (const version of VERSIONS) {
    const ipod = createIpod(version);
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
        visit();
        while (ipod.stack.length > length) press(ipod, 'menu');
      });
    };
    visit();
    assert.ok(seen.size > 25, `${seen.size}`);
    setCable(ipod, true);
    assert.equal(draw(ipod).length, WIDTH * HEIGHT);
  }
});

test('nothing is drawn past the edges on Now Playing, where the album has no room', () => {
  const ipod = createIpod('1.4.1');
  open(ipod, 'Music', 'Songs');
  press(ipod, 'select');
  ipod.settings.shuffle = 'Songs';
  ipod.settings.repeat = 'All';
  for (let i = 0; i < 100; i++) tick(ipod, 0.1);
  const pixels = draw(ipod);
  for (let y = 20; y < HEIGHT; y++) assert.ok(!pixels[y * WIDTH] && !pixels[(y + 1) * WIDTH - 1], `row ${y}`);
  assert.ok(pixels.subarray(68 * WIDTH, 84 * WIDTH).every((shade) => !shade)); // empty between the artist and the bar
});

test('the lettering stands on row 7, has all the signs of the large one, and keeps figures equally wide', () => {
  for (const char of 'HEnx17') {
    assert.ok(MINI[char].rows[7].some?.(Boolean) ?? MINI[char].rows[7], char);
    assert.ok(MINI[char].rows.length === 8 || !(MINI[char].rows[8].some?.(Boolean) ?? 0), char);
  }
  assert.equal(new Set([...'0123456789'].map((char) => measure(char, MINI))).size, 1);
  for (const char of 'é%&?ß') assert.ok(MINI[char] && MINI_LIGHT[char], char);
});
