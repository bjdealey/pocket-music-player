// The checks for the fourth iPod nano: a curved tube with a screen that stands upright. Which model a page shows is read when its modules load.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":"nano4","colornano4":"Purple"}' }, configurable: true });
const { NAME } = await import('./brands.js?v=773474a659');
const { PLUGS } = await import('./cords.js?v=773474a659');
const { COLOR, COLORS, GENERATIONS, MODELS } = await import('./generation.js?v=773474a659');
const { LAYOUT, buildParts } = await import('./model.js?v=773474a659');
const { VERSIONS, createIpod, current, buttonDown, buttonUp, nowPlaying, press, rowsOf, setCable, tick, titleOf, turn } = await import('./ipod.js?v=773474a659');
const { SLOT } = await import('./ports.js?v=773474a659');
const { HEIGHT, WIDTH, draw } = await import('./screen5.js?v=773474a659');
const { FLOATS_PER_VERTEX } = await import('./shapes.js?v=773474a659');
const { BODY, LCD } = await import('./view.js?v=773474a659');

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
const hold = (ipod, button) => { buttonDown(ipod, button); tick(ipod, 1.2); buttonUp(ipod, button); };

test('it has a place of its own among the models, and nine colors', () => {
  assert.equal(GENERATIONS[MODELS.indexOf('nano4')], 'Nano 4');
  assert.deepEqual(COLORS, ['Silver', 'Black', 'Purple', 'Blue', 'Green', 'Yellow', 'Orange', 'Red', 'Pink']);
  assert.equal(COLOR, 'Purple');
});

test('the body has the published size, and curves away to its sides', () => {
  near([BODY.width, BODY.height, BODY.front + BODY.back], [38.7, 90.7, 6.2]);
  for (const [name, vertices] of Object.entries(parts)) assert.ok(vertices.every(Number.isFinite), name);
  const front = Object.values(parts).flatMap((vertices) => Array.from({ length: vertices.length / FLOATS_PER_VERTEX }, (_, i) => vertices.slice(i * FLOATS_PER_VERTEX, i * FLOATS_PER_VERTEX + 3)));
  assert.ok(front.every(([x]) => Math.abs(x) < BODY.width / 2 + 0.01));
  const highest = (from, to) => Math.max(...front.filter(([x, y]) => Math.abs(x) >= from && Math.abs(x) < to && Math.abs(y) < BODY.height / 2 - 1).map(([, , z]) => z));
  assert.ok(highest(0, 3) > highest(16, 17) + 0.5 && highest(16, 17) > highest(18.8, 19.4) + 0.4);
});

test('the window shows the whole upright screen, and clears the wheel', () => {
  const { window: { width, height, y }, wheel } = LAYOUT;
  assert.deepEqual([WIDTH, HEIGHT], [240, 320]);
  assert.ok(LCD.mm < width && (LCD.mm * LCD.down) / LCD.across < height);
  assert.ok(Math.abs(LCD.across / (LCD.mm / 25.4) - 204) < 0.5); // dots to the inch
  assert.ok(y - height / 2 > -BODY.height / 2 && y + height / 2 < wheel.y - wheel.ring && wheel.y + wheel.ring < BODY.height / 2);
});

test('Hold is alone on top, and the dock connector and the jack are at the bottom', () => {
  for (const { way } of Object.values(PLUGS)) assert.equal(way, 1);
  assert.ok(span(1, 'hold')[0] < -BODY.height / 2);
  assert.ok(SLOT[1] < 0);
  assert.ok(span(0, 'dock')[1] < span(0, 'jack')[0] && span(0, 'jack')[1] < BODY.width / 2);
});

test('its menus: Cover Flow came with the first update', () => {
  assert.deepEqual(VERSIONS, ['1.0.2', '1.0.3', '1.0.4']);
  for (const version of VERSIONS) {
    const ipod = createIpod(version);
    assert.equal(titleOf(current(ipod)), NAME);
    assert.deepEqual(labels(ipod), ['Music', 'Videos', 'Photos', 'Podcasts', 'Extras', 'Settings', 'Shuffle Songs']);
    open(ipod, 'Music');
    assert.deepEqual(labels(ipod), [...(version === '1.0.2' ? [] : ['Cover Flow']), 'Genius', 'Playlists', 'Artists', 'Albums', 'Compilations', 'Songs', 'Genres', 'Composers', 'Audiobooks', 'Search']);
    open(ipod, 'Settings');
    assert.deepEqual(labels(ipod), ['About', 'Shuffle', 'Repeat', 'Playback', 'General', 'Date & Time', 'Language', 'Legal', 'Reset Settings', 'Simulator']);
    for (const page of ['Playback', 'General']) {
      open(ipod, 'Settings', page);
      assert.ok(rowsOf(ipod).every((row) => row.open || row.value), `every setting on ${page} has a value`);
    }
    assert.equal(labels(ipod).includes('Rotate'), version !== '1.0.2');
    open(ipod, 'Settings', 'Simulator', 'Turn Sideways');
    assert.equal(current(ipod).id, 'coverFlow');
  }
});

test('every row on every screen opens and can be drawn', () => {
  const ipod = createIpod('1.0.3');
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
  assert.ok(seen.has('about') && seen.has('genius') && seen.has('playback') && seen.size > 40, `${seen.size}`);
});

test('lists scroll by the rows that fit: ten, or six where songs take two lines, or seven above the pictures', () => {
  const ipod = createIpod('1.0.3');
  const last = (count) => { turn(ipod, count - 1); assert.equal(current(ipod).top, 0); turn(ipod, 1); assert.equal(current(ipod).top, 1); };
  open(ipod, 'Music');
  last(10);
  open(ipod, 'Music', 'Songs');
  last(6);
  press(ipod, 'select');
  press(ipod, 'menu');
  open(ipod);
  turn(ipod, -20);
  assert.equal(labels(ipod).length, 8); // with Now Playing
  last(7);
});

test('the pictures under the main menu follow the chosen row, and can be turned off', () => {
  const ipod = createIpod();
  const below = () => draw(ipod).slice(245 * WIDTH).join();
  const music = below();
  choose(ipod, 'Settings');
  const settings = below();
  assert.notEqual(settings, music);
  open(ipod, 'Settings', 'General', 'Main Menu', 'Preview Panel');
  open(ipod);
  assert.ok(draw(ipod).slice(245 * WIDTH).every((pixel) => pixel === 0xffffffff));
});

test('holding Select offers Genius and more over what was there, and Genius remembers its last list', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Genius');
  assert.deepEqual(labels(ipod), []);
  press(ipod, 'select');
  open(ipod, 'Music', 'Songs');
  hold(ipod, 'select');
  assert.deepEqual(labels(ipod), ['Start Genius', 'Add to On-The-Go', 'Cancel']);
  assert.equal(draw(ipod).length, WIDTH * HEIGHT);
  press(ipod, 'select');
  const made = labels(ipod);
  assert.deepEqual(made.slice(0, 2), ['Save Playlist', 'Refresh']);
  open(ipod, 'Music', 'Genius');
  assert.deepEqual(labels(ipod), made);
  turn(ipod, 2);
  press(ipod, 'select');
  hold(ipod, 'select');
  assert.deepEqual(labels(ipod), ['Start Genius', 'Add to On-The-Go', 'Browse Album', 'Browse Artist', 'Cancel']);
  choose(ipod, 'Browse Album');
  press(ipod, 'select');
  assert.ok(rowsOf(ipod).every(({ start }) => start.song.album === nowPlaying(ipod).album));
});

test('Cover Flow lies on its side: its bar runs down the right edge', () => {
  const ipod = createIpod('1.0.3');
  open(ipod, 'Music', 'Cover Flow');
  const words = draw(ipod);
  const isLight = (x, y) => (words[y * WIDTH + x] & 255) > 200;
  assert.ok([5, 60, 200].every((y) => isLight(WIDTH - 3, y)));
  assert.ok(!isLight(WIDTH - 20, 5) && isLight(5, 20)); // the bar's dark lower edge is on its left
  press(ipod, 'select');
  tick(ipod, 1);
  assert.ok(current(ipod).card && labels(ipod).length > 0);
  assert.equal(draw(ipod).length, WIDTH * HEIGHT);
});

test('the song and artist are underlined while the link over them is pointed at, also when they start on half a pixel', () => {
  for (const title of ['Song', 'Songs', 'A song', 'Two songs']) {
    const ipod = createIpod();
    open(ipod, 'Music', 'Songs');
    press(ipod, 'select');
    Object.assign(nowPlaying(ipod), { title, artist: title });
    const white = (y) => draw(ipod).slice(y * WIDTH, (y + 1) * WIDTH).filter((pixel) => pixel === 0xffffffff).length;
    const before = [280, 296].map(white);
    ipod.simulator.underlined = true;
    [280, 296].forEach((y, i) => assert.ok(white(y) > before[i] + 15, `${title} at ${y}`));
  }
});

test('a cable shows a message, which goes away', () => {
  const ipod = createIpod();
  setCable(ipod, true);
  const during = draw(ipod).join();
  for (let i = 0; i < 6; i++) tick(ipod, 1);
  assert.notEqual(draw(ipod).join(), during);
  assert.equal(current(ipod).id, 'main');
});

test('the covers under the main menu pass by to the left, and other rows have a sign or their own pictures', () => {
  const ipod = createIpod();
  const banner = (seconds) => { const words = draw(Object.assign(ipod, { artSeconds: seconds })); return Array.from({ length: 70 }, (_, y) => words.slice((HEIGHT - 70 + y) * WIDTH, (HEIGHT - 69 + y) * WIDTH)); };
  const [first, later] = [banner(0), banner(5)]; // 53 pixels on
  later.forEach((line, y) => assert.deepEqual(line.slice(0, WIDTH - 53), first[y].slice(53)));
  choose(ipod, 'Podcasts');
  assert.deepEqual(banner(5), banner(0));
  choose(ipod, 'Extras');
  assert.notDeepEqual(banner(5), banner(0));
});

test('Menu on a song from Cover Flow goes to the menu it was opened from, because the screen stands upright again', () => {
  const ipod = createIpod(VERSIONS.at(-1));
  open(ipod, 'Music', 'Cover Flow');
  press(ipod, 'select');
  press(ipod, 'select');
  assert.equal(current(ipod).id, 'nowPlaying');
  press(ipod, 'menu');
  assert.equal(current(ipod).id, 'music');
});
