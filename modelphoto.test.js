// The checks for the iPod photo. Which model a page shows is read when its modules load, so this needs a file of its own.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":"photo"}' }, configurable: true });
const { COLORS, GENERATIONS, MODELS } = await import('./generation.js?v=422c1ba9dc');
const { LAYOUT, buildParts } = await import('./model.js?v=422c1ba9dc');
const { VERSIONS, createIpod, current, press, rowsOf, switchVersion, tick, turn } = await import('./ipod.js?v=422c1ba9dc');
const { PHOTOS } = await import('./photos.js?v=422c1ba9dc');
const { HEIGHT, WIDTH, draw } = await import('./screen5.js?v=422c1ba9dc');
const { FLOATS_PER_VERTEX } = await import('./shapes.js?v=422c1ba9dc');
const { BODY, LCD } = await import('./view.js?v=422c1ba9dc');

const parts = Object.fromEntries(buildParts().map(({ name, vertices }) => [name, vertices]));
const depth = (...names) => names.flatMap((name) => [...parts[name].filter((_, i) => i % FLOATS_PER_VERTEX === 2)]).reduce(([low, high], z) => [Math.min(low, z), Math.max(high, z)], [Infinity, -Infinity]);
const near = (actual, expected, within = 0.02) => actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < within, `${actual} is not ${expected}`));
const open = (ipod, ...labels) => {
  while (current(ipod).id !== 'main') press(ipod, 'menu');
  for (const label of labels) {
    current(ipod).selected = rowsOf(ipod).findIndex((row) => row.label === label);
    assert.ok(current(ipod).selected >= 0, `${label} is not on ${current(ipod).id}`);
    press(ipod, 'select');
  }
};
const wait = (ipod, seconds) => { for (let i = 0; i < seconds * 10; i++) tick(ipod, 0.1); };
const labels = (ipod) => rowsOf(ipod).map(({ label }) => label);
const shown = (ipod) => rowsOf(ipod)[current(ipod).selected].label;

test('it has a place of its own among the models, and its own colors', () => {
  assert.equal(GENERATIONS[MODELS.indexOf('photo')], 'Photo');
  assert.equal(GENERATIONS.length, MODELS.length);
  assert.deepEqual(COLORS, ['White', 'Black/Red']);
});

test('the body is the fourth\'s with more steel behind it', () => {
  near(depth('steel', 'panel'), [-9.525, 9.525]);
  near([depth('panel')[1] - depth('panel')[0]], [4.7]);
  for (const name of ['ports', 'jack', 'dock']) {
    const [low, high] = depth(name);
    assert.ok(low > 3 - BODY.back && high < BODY.front - 4.7, `${name}: ${low}, ${high}`);
  }
});

test('the screen has 220 x 176 pixels, two inches across its corners, and fits behind the window', () => {
  assert.deepEqual([LCD.across, LCD.down], [WIDTH, HEIGHT]);
  const high = (LCD.mm * HEIGHT) / WIDTH;
  near([Math.hypot(LCD.mm, high)], [50.8]);
  assert.ok(LCD.mm < LAYOUT.window.width - 2 * LAYOUT.screenBorder && high < LAYOUT.window.height - 2 * LAYOUT.screenBorder);
});

test('the menus show photos in every version, podcasts in the last, and no videos', () => {
  for (const version of VERSIONS) {
    const ipod = createIpod(version);
    assert.deepEqual(labels(ipod), ['Music', 'Photos', 'Extras', 'Settings', 'Shuffle Songs', 'Backlight']);
    open(ipod, 'Music');
    assert.equal(labels(ipod).includes('Podcasts'), version === '1.2.1');
    open(ipod, 'Settings', 'About');
    assert.ok(!labels(ipod).includes('Videos'));
    assert.equal(rowsOf(ipod).find(({ label }) => label === 'Photos').value, String(PHOTOS.length));
  }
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
  }
});

test('photos: the wheel goes from one to the next, Next to the next screen, and Menu comes back to the same one', () => {
  const ipod = createIpod();
  open(ipod, 'Photos', 'Photo Library');
  turn(ipod, 7);
  press(ipod, 'select');
  assert.equal(current(ipod).id, 'photo');
  assert.equal(shown(ipod), PHOTOS[7].name);
  turn(ipod, 1);
  press(ipod, 'next');
  press(ipod, 'menu');
  assert.equal(current(ipod).id, 'thumbs');
  assert.equal(shown(ipod), PHOTOS[9].name);
  press(ipod, 'next'); // the last screen
  assert.equal(shown(ipod), PHOTOS.at(-1).name);
});

test('a slideshow goes on by itself, stops with Play, and ends after the last photo unless it repeats', () => {
  const ipod = createIpod();
  open(ipod, 'Photos');
  current(ipod).selected = labels(ipod).indexOf('Coast');
  press(ipod, 'play');
  assert.equal(current(ipod).id, 'slides');
  const [first, second] = labels(ipod);
  assert.equal(shown(ipod), first);
  wait(ipod, 3.2);
  assert.equal(shown(ipod), second);
  press(ipod, 'play');
  wait(ipod, 10);
  assert.equal(shown(ipod), second);
  press(ipod, 'next');
  assert.equal(current(ipod).before, null); // nothing moves while it is paused, so the new one shows at once
  press(ipod, 'play');
  wait(ipod, 60);
  assert.equal(current(ipod).id, 'photos');
  ipod.settings.slideRepeat = 'On';
  press(ipod, 'play');
  wait(ipod, 60);
  assert.equal(current(ipod).id, 'slides');
  assert.ok(ipod.on);
});

test('a slideshow set to Manual waits, and its music is the chosen playlist', () => {
  const ipod = createIpod();
  open(ipod, 'Photos', 'Slideshow Settings', 'Music');
  const [, playlist] = labels(ipod);
  current(ipod).selected = 1;
  press(ipod, 'select');
  ipod.settings.slideTime = 'Manual';
  open(ipod, 'Photos', 'Hills');
  press(ipod, 'play');
  assert.equal(current(ipod).id, 'slides');
  assert.equal(ipod.settings.slideMusic, playlist);
  assert.ok(ipod.queue.playing);
  const first = shown(ipod);
  wait(ipod, 30);
  assert.equal(shown(ipod), first);
  press(ipod, 'play');
  assert.ok(!ipod.queue.playing);
});

test('shuffled slides show every photo once', () => {
  const ipod = createIpod();
  ipod.settings.slideShuffle = 'On';
  open(ipod, 'Photos', 'Photo Library');
  turn(ipod, 3);
  press(ipod, 'play');
  assert.equal(shown(ipod), PHOTOS[3].name);
  assert.deepEqual(labels(ipod).sort(), PHOTOS.map(({ name }) => name).sort());
});

test('every transition starts at the old photo and ends at the new one', () => {
  const ipod = createIpod('1.1');
  open(ipod, 'Photos', 'Slideshow Settings', 'Transitions');
  const kinds = labels(ipod).slice(2);
  assert.equal(kinds.length, 6);
  for (const kind of kinds) {
    ipod.settings.transitions = kind;
    open(ipod, 'Photos', 'Photo Library');
    press(ipod, 'play');
    const before = draw(ipod);
    press(ipod, 'next');
    assert.deepEqual(draw(ipod), before, kind);
    tick(ipod, 0.3);
    const during = draw(ipod);
    tick(ipod, 1);
    const after = draw(ipod);
    assert.notDeepEqual(during, before, kind);
    assert.notDeepEqual(during, after, kind);
    press(ipod, 'menu');
    press(ipod, 'menu');
  }
  switchVersion(ipod, '1.0'); // that one can only turn them on or off
  assert.equal(ipod.settings.transitions, 'On');
});

test('Select on Now Playing shows the cover first, then the place in the song', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Songs');
  press(ipod, 'select');
  press(ipod, 'select');
  assert.deepEqual([ipod.queue.art, ipod.queue.scrubbing], [true, false]);
  press(ipod, 'select');
  assert.deepEqual([ipod.queue.art, ipod.queue.scrubbing], [false, true]);
});
