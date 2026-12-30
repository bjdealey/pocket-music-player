// The checks for the first iPod nano. Which model a page shows is read when its modules load, so this needs a file of its own.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":"nano"}' }, configurable: true });
const { NAME } = await import('./brands.js?v=765aa2e26e');
const { CITIES, clockFor, homeClock, timeOn } = await import('./cities.js?v=765aa2e26e');
const { PLUGS } = await import('./cords.js?v=765aa2e26e');
const { COLORS, GENERATIONS, MODELS } = await import('./generation.js?v=765aa2e26e');
const { LAYOUT, buildParts } = await import('./model.js?v=765aa2e26e');
const { VERSIONS, buttonDown, buttonUp, createIpod, current, press, rowsOf, setCable, stopwatchOf, tick, titleOf, turn } = await import('./ipod.js?v=765aa2e26e');
const { HEIGHT, WIDTH, draw } = await import('./screen5.js?v=765aa2e26e');
const { FLOATS_PER_VERTEX } = await import('./shapes.js?v=765aa2e26e');
const { BODY, LCD } = await import('./view.js?v=765aa2e26e');

const parts = Object.fromEntries(buildParts().map(({ name, vertices }) => [name, vertices]));
const span = (axis, ...names) => names.flatMap((name) => [...parts[name].filter((_, i) => i % FLOATS_PER_VERTEX === axis)]).reduce(([low, high], at) => [Math.min(low, at), Math.max(high, at)], [Infinity, -Infinity]);
const near = (actual, expected, within = 0.02) => actual.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < within, `${actual} is not ${expected}`));
const labels = (ipod) => rowsOf(ipod).map(({ label }) => label);
const choose = (ipod, label) => {
  current(ipod).selected = labels(ipod).indexOf(label);
  assert.ok(current(ipod).selected >= 0, `${label} is not on ${current(ipod).id}: ${labels(ipod)}`);
  press(ipod, 'select');
};
const open = (ipod, ...path) => {
  while (current(ipod).id !== 'main') press(ipod, 'menu');
  for (const label of path) choose(ipod, label);
};
// An iPod whose clock the test turns. In September, at 1:09 in the afternoon.
const withTime = (version) => {
  const ipod = createIpod(version);
  let now = new Date(2005, 8, 10, 13, 9);
  ipod.now = () => now;
  return { ipod, pass: (seconds) => { now = new Date(Number(now) + seconds * 1000); tick(ipod, seconds); } };
};

test('it has a place of its own among the models, and two colors', () => {
  assert.equal(GENERATIONS[MODELS.indexOf('nano')], 'Nano');
  assert.equal(GENERATIONS.length, MODELS.length);
  assert.deepEqual(COLORS, ['White', 'Black']);
});

test('the body is 40 x 90 x 6.9 mm, and no part has a broken corner', () => {
  near([...span(0, 'steel', 'panel'), ...span(1, 'steel', 'panel'), ...span(2, 'steel', 'panel')], [-20, 20, -45, 45, -3.45, 3.45]);
  for (const [name, vertices] of Object.entries(parts)) assert.ok(vertices.every(Number.isFinite), name);
});

test('the jack lies beside the dock connector in the bottom edge, and only Hold is on top', () => {
  for (const name of ['jack', 'dock']) {
    const [low, high] = span(1, name);
    assert.ok(low > 0 && high > 44.9 && high < 45.2, `${name}: ${low}, ${high}`);
  }
  assert.ok(span(1, 'ports', 'hold')[1] < 0);
  assert.equal(PLUGS.earphones.way, 1);
  assert.equal(PLUGS.cable.way, 1);
  assert.ok(span(0, 'cable')[1] < span(0, 'earphones')[0] + 1, 'the plugs run into each other');
});

test('the screen has 176 x 132 pixels, one and a half inches across its corners, and fits behind the window', () => {
  assert.deepEqual([LCD.across, LCD.down], [WIDTH, HEIGHT]);
  const high = (LCD.mm * HEIGHT) / WIDTH;
  near([Math.hypot(LCD.mm, high)], [37], 0.2); // 1.46 in, which Apple rounds
  assert.ok(LCD.mm < LAYOUT.window.width - 2 * LAYOUT.screenBorder && high < LAYOUT.window.height - 2 * LAYOUT.screenBorder);
  assert.ok(BODY.width > LAYOUT.window.width);
});

test('the menus have photos and no videos, and 1.1.1 brings the volume limit', () => {
  for (const version of VERSIONS) {
    const ipod = createIpod(version);
    assert.equal(titleOf(current(ipod)), NAME);
    assert.deepEqual(labels(ipod), ['Music', 'Photos', 'Extras', 'Settings', 'Shuffle Songs']);
    open(ipod, 'Extras');
    assert.deepEqual(labels(ipod), ['Clock', 'Games', 'Contacts', 'Calendar', 'Notes', 'Stopwatch', 'Screen Lock']);
    open(ipod, 'Settings');
    assert.equal(labels(ipod).includes('Volume Limit'), version !== '1.0');
    open(ipod, 'Settings', 'About');
    assert.ok(labels(ipod).includes('Photos') && !labels(ipod).includes('Videos'));
    open(ipod, 'Photos', 'Slideshow Settings');
    assert.ok(!labels(ipod).includes('TV Out'));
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
      if (screen.locks) return ipod.stack.pop(); // Menu does not leave this one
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
    assert.ok(seen.size > 45, `${seen.size}`);
  }
});

test('a clock shows its city\'s hours, half hours and summer time', () => {
  const now = new Date(Date.UTC(2005, 8, 10, 12, 0));
  const shown = (city, isSummer) => { const time = timeOn(clockFor(city, isSummer), now); return [time.getDate(), time.getHours(), time.getMinutes()]; };
  assert.deepEqual(shown(['London', 0]), [10, 12, 0]);
  assert.deepEqual(shown(['London', 0], true), [10, 13, 0]);
  assert.deepEqual(shown(['Delhi', 5.5]), [10, 17, 30]);
  assert.deepEqual(shown(['Auckland', 12]), [11, 0, 0]);
});

test('the first clock keeps the computer\'s time, in summer and in winter', () => {
  for (const now of [new Date(2005, 0, 10, 13, 9), new Date(2005, 6, 10, 13, 9)]) assert.equal(Number(timeOn(homeClock(now), now)), Number(now));
  assert.equal(homeClock(new Date(), 'America/Los_Angeles').city, 'Los Angeles');
  assert.ok(Object.values(CITIES).flat().every(([, hours]) => hours >= -10 && hours <= 12));
});

test('a clock can be added, moved to another city and deleted', () => {
  const { ipod } = withTime();
  open(ipod, 'Extras', 'Clock', 'New Clock', 'Asia', 'Tokyo');
  assert.equal(current(ipod).id, 'clock');
  assert.equal(labels(ipod)[current(ipod).selected], 'Tokyo');
  press(ipod, 'select');
  choose(ipod, 'Change City');
  choose(ipod, 'Europe');
  choose(ipod, 'Paris');
  assert.deepEqual([current(ipod).id, titleOf(current(ipod))], ['city', 'Paris']);
  choose(ipod, 'Daylight Saving Time');
  assert.equal(rowsOf(ipod)[2].value, 'On');
  choose(ipod, 'Delete This Clock');
  choose(ipod, 'Cancel');
  assert.equal(ipod.clocks.length, 2);
  choose(ipod, 'Delete This Clock');
  choose(ipod, 'Delete');
  assert.equal(ipod.clocks.length, 1);
  assert.equal(current(ipod).id, 'clock');
  choose(ipod, ipod.clocks[0].city);
  choose(ipod, 'Delete This Clock');
  choose(ipod, 'Delete');
  assert.deepEqual(labels(ipod), ['New Clock']);
});

test('an alarm rings once, also when the iPod is off, and any button stops it', () => {
  const { ipod, pass } = withTime();
  const now = ipod.now();
  ipod.clocks = [homeClock(now)];
  open(ipod, 'Extras', 'Clock', ipod.clocks[0].city, 'Alarm Clock', 'Time');
  ipod.clocks[0].alarm.minutes = 13 * 60 + 9;
  turn(ipod, 2);
  assert.equal(ipod.clocks[0].alarm.minutes, 13 * 60 + 11);
  press(ipod, 'select');
  choose(ipod, 'Alarm');
  ipod.on = false;
  pass(60);
  assert.equal(ipod.ringing, 0);
  pass(59);
  pass(1);
  assert.ok(ipod.on && ipod.ringing > 0);
  const { length } = ipod.stack;
  pass(1);
  assert.ok(ipod.clicks > 0);
  buttonDown(ipod, 'menu');
  buttonUp(ipod, 'menu');
  assert.equal(ipod.ringing, 0);
  assert.equal(ipod.stack.length, length); // the press only stopped it
  pass(5);
  assert.equal(ipod.ringing, 0);
});

test('an alarm can start a playlist, but does not open the screen while the iPod is locked', () => {
  const { ipod, pass } = withTime();
  ipod.clocks = [homeClock(ipod.now())];
  open(ipod, 'Extras', 'Clock', ipod.clocks[0].city, 'Alarm Clock', 'Sound');
  choose(ipod, labels(ipod)[1]);
  Object.assign(ipod.clocks[0].alarm, { on: true, minutes: 13 * 60 + 10 });
  open(ipod, 'Extras', 'Screen Lock', 'Turn Screen Lock On', 'Lock');
  pass(60);
  assert.ok(ipod.queue.playing);
  assert.equal(current(ipod).id, 'code');
});

test('the stopwatch runs on while other screens show, counts laps, and keeps each session', () => {
  const { ipod, pass } = withTime();
  open(ipod, 'Extras', 'Stopwatch', 'Timer');
  assert.deepEqual(labels(ipod), ['Start']);
  press(ipod, 'select');
  open(ipod, 'Music');
  pass(66.5);
  open(ipod, 'Extras', 'Stopwatch', 'Timer');
  near([stopwatchOf(ipod).total], [66.5], 1e-6);
  choose(ipod, 'Lap');
  pass(3.5);
  near([stopwatchOf(ipod).total, stopwatchOf(ipod).lap], [70, 3.5], 1e-6);
  choose(ipod, 'Pause');
  pass(100);
  near([stopwatchOf(ipod).total], [70], 1e-6);
  assert.deepEqual(labels(ipod), ['Resume', 'Done']);
  choose(ipod, 'Done');
  assert.deepEqual(labels(ipod), ['Start']);
  press(ipod, 'menu');
  assert.equal(rowsOf(ipod).length, 2);
  current(ipod).selected = 1;
  press(ipod, 'select');
  assert.deepEqual(rowsOf(ipod).slice(1).map(({ value }) => value), ['1:10.0', '0:03.5', '1:06.5', '0:35.0', '1:06.5', '0:03.5']); // in all, shortest, longest, average, then each lap
  press(ipod, 'select');
  choose(ipod, 'Delete');
  assert.deepEqual([current(ipod).id, ipod.sessions.length], ['stopwatch', 0]);
});

test('the screen lock opens only with its combination, or once the iPod is connected to a computer', () => {
  const ipod = createIpod();
  const enter = (...digits) => digits.forEach((digit) => { turn(ipod, digit); press(ipod, 'select'); });
  open(ipod, 'Extras', 'Screen Lock', 'Set Combination');
  enter(1, 2, -1, 4);
  assert.deepEqual(ipod.combination, [1, 2, 9, 4]);
  choose(ipod, 'Turn Screen Lock On');
  choose(ipod, 'Lock');
  press(ipod, 'menu');
  assert.equal(current(ipod).id, 'code');
  enter(1, 2, 9, 5);
  assert.deepEqual([current(ipod).id, current(ipod).digits, current(ipod).at], ['code', [0, 0, 0, 0], 0]);
  for (const button of ['menu', 'select']) buttonDown(ipod, button); // restarting does not help
  for (let i = 0; i < 100; i++) tick(ipod, 0.1);
  for (const button of ['menu', 'select']) buttonUp(ipod, button);
  assert.equal(current(ipod).id, 'code');
  buttonDown(ipod, 'menu'); // nor does holding Menu
  for (let i = 0; i < 40; i++) tick(ipod, 0.1);
  buttonUp(ipod, 'menu');
  assert.equal(current(ipod).id, 'code');
  enter(1, 2, 9, 4);
  assert.notEqual(current(ipod).id, 'code');
  open(ipod, 'Extras', 'Screen Lock', 'Change Combination');
  enter(1, 2);
  press(ipod, 'previous'); // back to the second number
  assert.equal(current(ipod).at, 1);
  enter(0, 9, 4);
  assert.equal(titleOf(current(ipod)), 'Enter New Code');
  enter(5, 5, 5, 5);
  assert.deepEqual(ipod.combination, [5, 5, 5, 5]);
  open(ipod, 'Extras', 'Screen Lock', 'Turn Screen Lock On', 'Lock');
  setCable(ipod, true);
  assert.equal(current(ipod).id, 'main');
});
