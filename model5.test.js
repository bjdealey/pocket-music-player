// The checks for the fifth generation. Which one a page shows is read when its modules load, so this needs a file of its own.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":5}' }, configurable: true });
const { LAYOUT, buildParts } = await import('./model.js?v=773474a659');
const { HOLD_TRAVEL_MM, JACK_X, SLOT } = await import('./ports.js?v=773474a659');
const { VERSIONS, buttonDown, buttonUp, createIpod, current, press, rotate, rowsOf, switchVersion, tick } = await import('./ipod.js?v=773474a659');
const { HEIGHT, WIDTH, draw } = await import('./screen5.js?v=773474a659');
const { FLOATS_PER_VERTEX } = await import('./shapes.js?v=773474a659');
const { eachPixel, measure } = await import('./smooth.js?v=773474a659');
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

test('the shell has the published size, and is white in front of steel', () => {
  near(bounds('steel', 'panel'), [[-30.5, 30.5], [-51.75, 51.75], [-5.45, 5.45]]);
  near([bounds('steel')[2][1]], [bounds('panel')[2][0]]);
});

test('window, wheel and Select are centered, and the pixels fit in the window', () => {
  const { window: glass, wheel } = LAYOUT;
  near(bounds('wheel').slice(0, 2), [[-19.05, 19.05], [wheel.y - 19.05, wheel.y + 19.05]]);
  near(bounds('select').slice(0, 2), [[-6.75, 6.75], [wheel.y - 6.75, wheel.y + 6.75]]);
  near([bounds('screen')[0]], [[-26, 26]]);
  assert.ok(LCD.mm < glass.width && (LCD.mm * LCD.down) / LCD.across < glass.height);
  assert.deepEqual([LCD.across, LCD.down], [WIDTH, HEIGHT]);
});

test('every opening lies in the flat part of the steel, the jack at the right and Hold in its slot at the left', () => {
  for (const name of ['ports', 'jack', 'dock']) {
    const [, , z] = bounds(name);
    assert.ok(z[0] > 3 - BODY.back && z[1] < 3.05, `${name}: ${z}`);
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

test('it runs its own versions, and Volume Limit came with the second', () => {
  assert.deepEqual(VERSIONS, ['1.0', '1.1.1', '1.2', '1.3']);
  const ipod = createIpod('1.0');
  assert.deepEqual(labels(ipod), ['Music', 'Photos', 'Videos', 'Extras', 'Settings', 'Shuffle Songs']);
  open(ipod, 'Settings');
  assert.ok(!labels(ipod).includes('Volume Limit'));
  switchVersion(ipod, '1.1.1');
  while (ipod.booting) tick(ipod, 0.5);
  open(ipod, 'Settings', 'Volume Limit', 'Limit');
  rotate(ipod, -96 * 3);
  assert.ok(ipod.volumeLimit < 100 && ipod.volumeLimit >= 10);
  assert.ok(ipod.volume <= ipod.volumeLimit);
  open(ipod, 'Shuffle Songs');
  rotate(ipod, 96 * 9);
  assert.equal(ipod.volume, ipod.volumeLimit);
});

test('every row on every screen opens in every version, and every screen can be drawn', () => {
  for (const version of VERSIONS) {
    const ipod = createIpod(version);
    const seen = new Set();
    const visit = (screen) => {
      if (seen.has(screen.id + (screen.title ?? '')) || screen.id === 'brick') return;
      seen.add(screen.id + (screen.title ?? ''));
      const shown = { selected: 0, top: 0, ...screen };
      if (screen.id !== 'nowPlaying') {
        ipod.stack = [shown];
        assert.equal(draw(ipod).length, WIDTH * HEIGHT);
      }
      for (const row of rowsOf(ipod, shown)) {
        assert.ok(row.label ?? row.value !== undefined, `${version} ${screen.id}`);
        if (row.open) visit({ day: new Date(2005, 9, 12), ...row.open });
      }
    };
    visit({ id: 'main' });
    assert.ok(seen.size > 25, `${seen.size}`);
  }
});

test('Select on Now Playing goes from the time to the place, the art and the stars, and round again', () => {
  const ipod = createIpod();
  open(ipod, 'Shuffle Songs');
  const steps = Array.from({ length: 4 }, () => {
    press(ipod, 'select');
    return ['scrubbing', 'art', 'rating'].filter((name) => ipod.queue[name]).join();
  });
  assert.deepEqual(steps, ['scrubbing', 'art', 'rating', '']);
});

test('holding Menu goes to the main menu', () => {
  const ipod = createIpod();
  open(ipod, 'Settings', 'About');
  buttonDown(ipod, 'menu');
  for (let i = 0; i < 20; i++) tick(ipod, 0.1);
  buttonUp(ipod, 'menu');
  assert.equal(current(ipod).id, 'main');
});

test('from 1.2 on, a fast turn through a long list shows a letter for a moment', () => {
  for (const [version, shows] of [['1.1.1', false], ['1.2', true]]) {
    const ipod = createIpod(version);
    open(ipod, 'Music', 'Songs');
    rotate(ipod, 40, 900);
    assert.equal(Boolean(ipod.letter), shows, version);
    tick(ipod, 1);
    assert.equal(ipod.letter, null);
  }
});

test('the selected row is blue on white, and the screen is black without power', () => {
  const ipod = createIpod();
  const words = draw(ipod);
  const [red, , blue] = colorAt(words, 200, 40);
  assert.ok(blue > 200 && red < 110, `${red} ${blue}`);
  assert.deepEqual(colorAt(words, 200, 60), [255, 255, 255]);
  ipod.on = false;
  assert.ok(draw(ipod).every((word) => word === 0xff000000));
});

test('every printable character has a letter of its own, no wider than it says', () => {
  for (let code = 33; code < 127; code++) {
    const char = String.fromCharCode(code);
    let [ink, right] = [0, 0];
    eachPixel(char, { size: 18, weight: 2.45 }, (x, y, part) => { ink += part; right = Math.max(right, x); });
    assert.ok(ink > 2, char);
    assert.ok(right <= measure(char) + 2, `${char}: ${right}`);
  }
});

test('round letters are closed, uprights are thicker than crossbars, and both end square', () => {
  const inkOf = (char) => {
    const ink = new Map();
    eachPixel(char, { size: 180, weight: 2.45 }, (x, y, part) => ink.set(`${x},${y}`, part));
    return (x, y) => ink.get(`${x},${y}`) ?? 0;
  };
  const o = inkOf('o');
  assert.equal(o(81, -44), 1); // the right side
  assert.equal(o(51, -44), 0); // the middle
  const H = inkOf('H');
  const thick = Array.from({ length: 60 }, (_, x) => H(x, -20)).reduce((a, b) => a + b);
  const thin = Array.from({ length: 60 }, (_, y) => H(60, -90 + y)).reduce((a, b) => a + b);
  assert.ok(thick > thin * 1.25, `${thick} ${thin}`);
  assert.deepEqual([H(16, -1), H(16, 1), H(16, -119), H(16, -121)], [1, 0, 1, 0]);
});

test('accents are drawn on the letter, and do not move the ones after it', () => {
  const drawn = (char) => {
    const ink = new Map();
    eachPixel(char, { size: 18, weight: 2.45 }, (x, y, part) => ink.set(`${x},${y}`, part));
    return [...ink].sort().join();
  };
  const unknown = drawn('?');
  for (const char of 'éóáíŸúñöýÉÚäãêÂÁçåžşęőūăż') {
    const base = char.normalize('NFD')[0];
    assert.notEqual(drawn(char), drawn(base), char);
    assert.equal(measure(char), measure(base), char);
    assert.equal(drawn(char.normalize('NFD')), drawn(char), char);
  }
  for (const char of 'øØłŁßæÆœŒ¿¡–—') assert.notEqual(drawn(char), unknown, char);
  assert.equal(drawn('x\u0301'), drawn('x')); // has no letter of its own
});
