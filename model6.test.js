// The checks for the sixth generation. Which one a page shows is read when its modules load, so this needs a file of its own.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":6}' }, configurable: true });
const { LAYOUT, buildParts } = await import('./model.js?v=773474a659');
const { HOLD_TRAVEL_MM, JACK_X, SLOT } = await import('./ports.js?v=773474a659');
const { VERSIONS, buttonDown, buttonUp, createIpod, current, hasSide, sideOf, press, rotate, rowsOf, switchVersion, tick, turn } = await import('./ipod.js?v=773474a659');
const { HEIGHT, WIDTH, draw } = await import('./screen5.js?v=773474a659');
const { FLOATS_PER_VERTEX } = await import('./shapes.js?v=773474a659');
const { LIGHT, eachPixel, measure } = await import('./smooth.js?v=773474a659');
const { BODY, LCD } = await import('./view.js?v=773474a659');

const parts = Object.fromEntries(buildParts().map(({ name, vertices }) => [name, vertices]));
const bounds = (...names) => [0, 1, 2].map((axis) => {
  const values = names.flatMap((name) => [...parts[name].filter((_, i) => i % FLOATS_PER_VERTEX === axis)]);
  return values.reduce(([low, high], value) => [Math.min(low, value), Math.max(high, value)], [Infinity, -Infinity]);
});
const near = (actual, expected, within = 0.02) => actual.flat().forEach((value, i) => assert.ok(Math.abs(value - expected.flat()[i]) < within, `${actual} is not ${expected}`));
const labels = (ipod) => rowsOf(ipod).map(({ label }) => label);
// Opens rows by their labels, one after the other, from the main menu.
const open = (ipod, ...names) => {
  while (current(ipod).id !== 'main') press(ipod, 'menu');
  for (const name of names) {
    current(ipod).selected = labels(ipod).indexOf(name);
    assert.ok(current(ipod).selected >= 0, `${name} is not on ${current(ipod).id}`);
    press(ipod, 'select');
  }
};
const colorAt = (words, x, y) => [0, 8, 16].map((shift) => (words[y * WIDTH + x] >>> shift) & 255);

const PLAIN = { size: 17.3, weight: 2.4, face: 'plain' };

test('the shell has the published size, in aluminium in front of steel', () => {
  near(bounds('steel', 'panel'), [[-30.9, 30.9], [-51.75, 51.75], [-5.25, 5.25]]);
  near([bounds('steel')[2][1]], [bounds('panel')[2][0]]);
});

test('window, wheel and Select are centered, and the pixels fit in the window', () => {
  const { window: glass, wheel } = LAYOUT;
  near(bounds('wheel').slice(0, 2), [[-19.05, 19.05], [wheel.y - 19.05, wheel.y + 19.05]]);
  near(bounds('select').slice(0, 2), [[-6.95, 6.95], [wheel.y - 6.95, wheel.y + 6.95]]);
  assert.ok(LCD.mm < glass.width && (LCD.mm * LCD.down) / LCD.across < glass.height);
  assert.deepEqual([LCD.across, LCD.down], [WIDTH, HEIGHT]);
});

test('the roll of the edge begins outside the window, also at its corners', () => {
  const { window: glass, front } = LAYOUT;
  const panel = parts.panel;
  const cut = glass.corner * (1 - Math.SQRT1_2);
  const corner = [glass.width / 2 - cut, -glass.y + glass.height / 2 - cut];
  let closest = Infinity;
  for (let i = 0; i < panel.length; i += FLOATS_PER_VERTEX) {
    const [x, y, z] = [Math.abs(panel[i]), Math.abs(panel[i + 1]), panel[i + 2]];
    if (z < front - 0.001 && z > front - 0.1) closest = Math.min(closest, Math.hypot(x - corner[0], y - corner[1]));
  }
  assert.ok(closest > 0.1, `${closest}`);
});

test('every opening lies in the flat part of the steel, the jack at the right and Hold in its slot at the left', () => {
  for (const name of ['ports', 'jack', 'dock']) {
    const [, , z] = bounds(name);
    assert.ok(z[0] > 2.2 - BODY.back && z[1] < bounds('steel')[2][1], `${name}: ${z}`);
  }
  near([bounds('jack')[0].reduce((a, b) => (a + b) / 2)], [JACK_X]);
  const [x] = bounds('hold');
  assert.ok(x[1] <= SLOT[1] && x[0] + HOLD_TRAVEL_MM >= SLOT[0], `${x}`);
});

test('every vertex is a real number with a unit normal', () => {
  for (const [name, vertices] of Object.entries(parts)) {
    assert.ok(vertices.every(Number.isFinite), name);
    for (let i = 0; i < vertices.length; i += FLOATS_PER_VERTEX) assert.ok(Math.abs(Math.hypot(...vertices.subarray(i + 3, i + 6)) - 1) < 0.35, name);
  }
});

test('every row on every screen opens, and every screen can be drawn', () => {
  assert.deepEqual(VERSIONS, ['1.0', '1.0.1', '1.1', '1.1.1', '1.1.2']);
  const ipod = createIpod();
  const seen = new Set();
  const visit = (screen) => {
    const name = screen.id + (screen.title ?? '') + (screen.card ?? '');
    if (seen.has(name) || screen.id === 'brick') return;
    seen.add(name);
    const shown = { selected: 0, top: 0, at: 0, ...screen };
    if (screen.id !== 'nowPlaying') {
      ipod.stack = [shown];
      assert.equal(draw(ipod).length, WIDTH * HEIGHT);
    }
    for (const row of rowsOf(ipod, shown)) {
      assert.ok(row.label ?? row.value !== undefined, name);
      if (row.open) visit({ day: new Date(2007, 8, 5), ...row.open });
    }
  };
  visit({ id: 'main' });
  assert.ok(seen.size > 30, `${seen.size}`);
});

test('Cover Flow glides to the album that the wheel or Next chooses, and Select turns it round to its songs', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Cover Flow');
  rotate(ipod, 96 / 4);
  press(ipod, 'next');
  const { selected } = current(ipod);
  assert.ok(selected >= 2, `${selected}`);
  tick(ipod, 0.05);
  assert.ok(current(ipod).at > 0 && current(ipod).at < selected);
  for (let i = 0; i < 40; i++) tick(ipod, 0.1);
  assert.equal(current(ipod).at, selected);
  const album = rowsOf(ipod)[selected].label;
  press(ipod, 'select');
  assert.equal(current(ipod).card, album);
  tick(ipod, 1);
  assert.equal(current(ipod).turned, 1);
  press(ipod, 'select');
  for (let i = 0; i < 10; i++) tick(ipod, 0.1);
  assert.equal(current(ipod).id, 'nowPlaying');
  assert.equal(ipod.queue.list[ipod.queue.index].album, album);
});

test('Cover Flow stands where the films of real ones show it, and moves as they do', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Cover Flow');
  turn(ipod, 3);
  tick(ipod, 1);
  const words = draw(ipod);
  const isWhite = (x, y) => (words[y * WIDTH + x] & 0xffffff) === 0xffffff;
  // The chosen cover is 128 square; the near edges of the others are 104, 132 and 160 from the middle, and 130 high.
  const highest = (x) => { let y = 21; while (isWhite(x, y)) y += 1; return y; };
  assert.deepEqual([97, 160, 222].map(highest), [40, 40, 40]);
  for (const x of [1, 29, 57]) assert.ok(Math.abs(highest(x) - 39) <= 1, `${x}: ${highest(x)}`);
  assert.ok(isWhite(265, 41 - 3) && highest(262) <= 40);

  // Turning to the songs and back starts fast and slows down. What is left after a time, as a part of half a turn:
  press(ipod, 'select');
  tick(ipod, 0.117);
  assert.ok(Math.abs((1 - current(ipod).turned) * 180 - 43) < 3, `${current(ipod).turned}`);
  tick(ipod, 0.5);
  assert.equal(current(ipod).turned, 1);
  press(ipod, 'menu');
  assert.equal(current(ipod).closing.turned, 1);
  tick(ipod, 0.334);
  assert.ok(Math.abs(current(ipod).closing.turned * 180 - 23) < 3, `${current(ipod).closing.turned}`);
  const top = draw(ipod).slice(0, WIDTH * 20);
  tick(ipod, 1);
  assert.equal(current(ipod).closing, null);
  assert.deepEqual(draw(ipod).slice(0, WIDTH * 20), top); // the bar stays in front of what turns
});

test('Menu halfway through a turn goes back from there, and Select on again', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Cover Flow');
  press(ipod, 'select');
  tick(ipod, 0.05);
  const { turned } = current(ipod);
  press(ipod, 'menu');
  assert.equal(current(ipod).closing.turned, turned);
  tick(ipod, 0.05);
  const back = current(ipod).closing.turned;
  assert.ok(back > 0 && back < turned);
  press(ipod, 'select');
  assert.equal(current(ipod).turned, back);
});

test('Select on Now Playing goes from the time to the place, the stars and shuffle, which the wheel changes', () => {
  const ipod = createIpod();
  open(ipod, 'Shuffle Songs');
  const song = ipod.queue.list[ipod.queue.index];
  const before = ipod.settings.shuffle;
  const steps = [];
  for (let i = 0; i < 4; i++) {
    press(ipod, 'select');
    steps.push(['scrubbing', 'art', 'rating', 'shuffling'].filter((name) => ipod.queue[name]).join());
    if (ipod.queue.shuffling) rotate(ipod, before === 'Off' ? 96 : -96);
  }
  assert.deepEqual(steps, ['scrubbing', 'rating', 'shuffling', '']);
  assert.notEqual(ipod.settings.shuffle, before);
  assert.equal(ipod.queue.list[ipod.queue.index], song);
});

test('the Music menu shows what Music Menu has on', () => {
  const ipod = createIpod();
  open(ipod, 'Settings', 'Music Menu', 'Genres');
  open(ipod, 'Music');
  assert.ok(!labels(ipod).includes('Genres') && labels(ipod).includes('Composers'));
});

test('Select turns the page of About, which keeps every line', () => {
  const ipod = createIpod();
  open(ipod, 'Settings', 'About');
  const first = labels(ipod);
  press(ipod, 'select');
  assert.ok(first.includes('Songs') && !labels(ipod).includes('Songs') && labels(ipod).includes('Capacity'));
});

test('menus fill the left half only, and other lists the whole width', () => {
  const ipod = createIpod();
  const isBlue = (words, x) => { const [red, , blue] = colorAt(words, x, 32); return blue > 180 && red < 90; };
  assert.deepEqual([130, 250].map((x) => isBlue(draw(ipod), x)), [true, false]);
  open(ipod, 'Music', 'Songs');
  assert.deepEqual([130, 250].map((x) => isBlue(draw(ipod), x)), [true, true]);
  ipod.on = false;
  assert.ok(draw(ipod).every((word) => word === 0xff000000));
});

test('every letter of the second set has ink of its own, no wider than it says, and accents do not move the next', () => {
  for (const style of [PLAIN, { ...PLAIN, weight: LIGHT }]) {
    for (let code = 33; code < 127; code++) {
      const char = String.fromCharCode(code);
      let [ink, right] = [0, 0];
      eachPixel(char, style, (x, y, part) => { ink += part; right = Math.max(right, x); });
      assert.ok(ink > 1, char);
      assert.ok(right <= measure(char, style) + 2, `${char}: ${right}`);
    }
    for (const char of 'éóñÉÅçş') assert.equal(measure(char, style), measure(char.normalize('NFD')[0], style), char);
  }
  assert.notEqual(measure('Shuffle Songs', PLAIN), measure('Shuffle Songs', { ...PLAIN, face: undefined }));
});

// Two halves of the screen, as columns of colors.
const columns = (words, from, to) => Array.from({ length: to - from }, (_, i) => words.filter((_, at) => at % WIDTH === from + i));
const push = (ipod, button) => { buttonDown(ipod, button); buttonUp(ipod, button); };
const choose = (ipod, name) => { current(ipod).selected = labels(ipod).indexOf(name); push(ipod, 'select'); };
const still = (ipod) => draw({ ...ipod, slide: null });

test('a page as wide as the screen comes over the picture first, and then pushes the menu out', () => {
  const ipod = Object.assign(createIpod(), { animated: true });
  open(ipod, 'Music');
  current(ipod).selected = labels(ipod).indexOf('Artists');
  const menu = still(ipod);
  push(ipod, 'select');
  const page = still(ipod);
  tick(ipod, 0.08);
  assert.deepEqual(columns(draw(ipod), 0, 160), columns(menu, 0, 160));
  assert.deepEqual(columns(draw(ipod), 240, WIDTH), columns(page, 0, 80));
  tick(ipod, 0.16);
  assert.deepEqual(columns(draw(ipod), 0, 80), columns(menu, 80, 160));
  assert.deepEqual(columns(draw(ipod), 80, WIDTH), columns(page, 0, 240));
});

test('the albums are behind two doors, with their names and the bar last, and these close again on the way back', () => {
  const ipod = Object.assign(createIpod(), { animated: true });
  open(ipod, 'Music');
  choose(ipod, 'Cover Flow');
  tick(ipod, 0.3);
  assert.deepEqual(colorAt(draw(ipod), 160, 5), [255, 255, 255]);
  const names = () => columns(draw(ipod), 96, 224).flatMap((line) => [...line.slice(190)]).filter((word) => word === 0xff000000).length;
  assert.equal(names(), 0);
  tick(ipod, 0.1);
  assert.ok(names() > 50);
  tick(ipod, 0.2);
  assert.deepEqual(draw(ipod), still(ipod));
  assert.notDeepEqual(colorAt(draw(ipod), 160, 5), [255, 255, 255]);
  push(ipod, 'menu');
  assert.equal(names(), 0);
  tick(ipod, 0.19 + 0.14); // half closed
  const menu = still(ipod);
  assert.deepEqual(columns(draw(ipod), 0, 80), columns(menu, 80, 160));
  assert.deepEqual(columns(draw(ipod), 240, WIDTH), columns(menu, 160, 240));
  tick(ipod, 0.2);
  assert.equal(ipod.slide, null);
});

test('Menu on a song from Cover Flow goes past its album\'s songs, and the cover glides back among the others', () => {
  const ipod = Object.assign(createIpod(), { animated: true });
  open(ipod, 'Music', 'Cover Flow');
  push(ipod, 'select');
  for (let i = 0; i < 60; i++) tick(ipod, 1 / 30);
  push(ipod, 'select');
  tick(ipod, 1);
  const cover = (words) => columns(words, 12, 145).map((line) => line.slice(30, 170));
  const song = cover(draw(ipod));
  push(ipod, 'menu');
  assert.equal(current(ipod).id, 'coverFlow');
  const apart = () => { const now = cover(draw(ipod)).flat(); return now.reduce((sum, words, i) => sum + words.reduce((all, word, y) => all + Math.abs((word & 255) - (song[i][y] & 255)), 0), 0) / now.length / 140; };
  assert.ok(apart() < 6, `${apart()}`); // the same place, from a smaller picture
  const first = apart();
  tick(ipod, 0.3);
  assert.ok(apart() > 2 * first);
  assert.notDeepEqual(draw(ipod), still(ipod));
  tick(ipod, 0.8);
  assert.equal(ipod.slide, null);
  push(ipod, 'menu');
  assert.equal(current(ipod).id, 'music');
});

test('an album whose song is chosen ends where Now Playing shows its cover', () => {
  const ipod = Object.assign(createIpod(), { animated: true });
  open(ipod, 'Music', 'Cover Flow');
  push(ipod, 'select');
  for (let i = 0; i < 60; i++) tick(ipod, 1 / 30);
  push(ipod, 'select');
  assert.equal(current(ipod).id, 'nowPlaying');
  tick(ipod, 0.73);
  assert.ok(ipod.slide);
  const cover = (words) => columns(words, 12, 145).map((line) => line.slice(20, 200)); // between the bar and the song's place
  assert.deepEqual(cover(draw(ipod)), cover(still(ipod)));
});

test('what is beside a menu follows only when the wheel rests', () => {
  const ipod = Object.assign(createIpod(), { animated: true });
  open(ipod, 'Settings');
  tick(ipod, 0.01);
  const about = draw(ipod);
  turn(ipod, 1);
  for (let i = 0; i < 18; i++) tick(ipod, 1 / 30);
  assert.deepEqual(columns(draw(ipod), 200, WIDTH), columns(about, 200, WIDTH));
  for (let i = 0; i < 12; i++) tick(ipod, 1 / 30);
  assert.notDeepEqual(columns(draw(ipod), 200, WIDTH), columns(about, 200, WIDTH));
  assert.deepEqual(draw(ipod), draw({ ...ipod, animated: false }));
});

test('each row has its own picture beside it, and the pages of Settings keep that of their row', () => {
  const ipod = createIpod();
  const kindsOf = () => rowsOf(ipod).map((row, i) => { current(ipod).selected = i; return sideOf(ipod).kind; });
  assert.deepEqual(kindsOf(), ['songs', 'videos', 'noPhotos', 'podcasts', 'clock', 'memory', 'shuffleSongs']);
  open(ipod, 'Extras');
  assert.deepEqual(kindsOf(), ['clock', 'calendar', 'contacts', 'alarms', 'games', 'notes']);
  open(ipod, 'Settings', 'Backlight');
  assert.ok(hasSide(ipod));
  assert.deepEqual([sideOf(ipod).kind, sideOf(ipod).key, sideOf(ipod).value], ['setting', 'backlight', '10 Seconds']);
  open(ipod, 'Music', 'Songs');
  assert.ok(!hasSide(ipod));
});

test('covers beside a menu go on from Music to its rows, and start again after a panel', () => {
  const ipod = Object.assign(createIpod(), { animated: true, lit: true, litSeconds: 99 });
  const rest = (seconds) => { for (let i = 0; i < seconds * 30; i++) tick(ipod, 1 / 30); };
  rest(2);
  open(ipod, 'Music');
  rest(1);
  assert.ok(ipod.artSeconds > 2.5);
  press(ipod, 'menu');
  turn(ipod, 1);
  rest(1);
  turn(ipod, -1);
  rest(1);
  assert.equal(sideOf(ipod).kind, 'songs');
  assert.ok(ipod.artSeconds < 1);
});
