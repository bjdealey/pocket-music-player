// The checks for the fifth iPod nano: the fourth's tube with a longer screen, a radio, a camera and a pedometer. Which model a page shows is read when its modules load.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":"nano5","colornano5":"Purple"}' }, configurable: true });
const { NAME } = await import('./brands.js?v=773474a659');
const { PLUGS } = await import('./cords.js?v=773474a659');
const { COLOR, COLORS, GENERATIONS, MODELS } = await import('./generation.js?v=773474a659');
const { LAYOUT, buildParts } = await import('./model.js?v=773474a659');
const { VERSIONS, createIpod, current, buttonDown, buttonUp, nowPlaying, press, rowsOf, sayingOf, setCable, setEarphones, tick, titleOf, turn } = await import('./ipod.js?v=773474a659');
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
  assert.equal(GENERATIONS[MODELS.indexOf('nano5')], 'Nano 5');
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
  assert.deepEqual([WIDTH, HEIGHT], [240, 376]);
  assert.ok(LCD.mm < width && (LCD.mm * LCD.down) / LCD.across < height);
  assert.ok(Math.abs(LCD.across / (LCD.mm / 25.4) - 204) < 0.5); // dots to the inch
  assert.ok(y - height / 2 > -BODY.height / 2 && y + height / 2 < wheel.y - wheel.ring && wheel.y + wheel.ring < BODY.height / 2);
});

test('Hold is alone on top, and the jack and the dock connector have changed places', () => {
  for (const { way } of Object.values(PLUGS)) assert.equal(way, 1);
  assert.ok(span(1, 'hold')[0] < -BODY.height / 2);
  assert.ok(SLOT[1] < 0);
  assert.ok(-BODY.width / 2 < span(0, 'jack')[0] && span(0, 'jack')[1] < span(0, 'dock')[0] && span(0, 'dock')[1] < BODY.width / 2);
});

test('its menus have the radio, the camera and more than the fourth', () => {
  assert.deepEqual(VERSIONS, ['1.0.1', '1.0.2']);
  for (const version of VERSIONS) {
    const ipod = createIpod(version);
    assert.equal(titleOf(current(ipod)), NAME);
    assert.deepEqual(labels(ipod), ['Music', 'Videos', 'Photos', 'Podcasts', 'Radio', 'Video Camera', 'Extras', 'Settings', 'Shuffle Songs']);
    open(ipod, 'Music');
    assert.deepEqual(labels(ipod).slice(0, 4), ['Cover Flow', 'Genius Mixes', 'Genius', 'Playlists']);
    open(ipod, 'Extras');
    for (const label of ['Fitness', 'Screen Lock', 'Voice Memos']) assert.ok(labels(ipod).includes(label), label);
    for (const [page, ...more] of [['Playback', 'Mono Audio'], ['General', 'Spoken Menus']]) {
      open(ipod, 'Settings', page);
      assert.ok(rowsOf(ipod).every((row) => row.open || row.value), `every setting on ${page} has a value`);
      for (const label of more) assert.ok(labels(ipod).includes(label), label);
    }
  }
});

test('every row on every screen opens and can be drawn', () => {
  const ipod = createIpod();
  ipod.walk.weight = 150; // or the first look at the pedometer asks for it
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
  assert.ok(seen.has('about') && seen.has('genius') && seen.has('radio') && seen.has('camera') && seen.has('pedometer') && seen.has('voiceMemos') && seen.size > 40, `${seen.size}`);
});

test('lists scroll by the rows that fit: eleven, or seven where songs take two lines, or nine above the pictures', () => {
  const ipod = createIpod();
  const last = (count) => { turn(ipod, count - 1); assert.equal(current(ipod).top, 0); turn(ipod, 1); assert.equal(current(ipod).top, 1); };
  open(ipod, 'Music');
  last(11);
  open(ipod, 'Music', 'Songs');
  last(7);
  press(ipod, 'select');
  press(ipod, 'menu');
  open(ipod);
  turn(ipod, -20);
  assert.equal(labels(ipod).length, 10); // with Now Playing
  last(9);
});

test('the pictures under the main menu follow the chosen row, and can be turned off', () => {
  const ipod = createIpod();
  const below = () => draw(ipod).slice(300 * WIDTH).join();
  const music = below();
  choose(ipod, 'Settings');
  const settings = below();
  assert.notEqual(settings, music);
  open(ipod, 'Settings', 'General', 'Main Menu', 'Preview Panel');
  open(ipod);
  assert.ok(draw(ipod).slice(300 * WIDTH).every((pixel) => pixel === 0xffffffff));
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
  const ipod = createIpod();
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

test('the song is underlined while the link over it is pointed at', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Songs');
  press(ipod, 'select');
  const line = (y) => [...draw(ipod).slice(y * WIDTH, (y + 1) * WIDTH)];
  const [before, under] = [line(59), (ipod.simulator.underlined = true, line(59))];
  assert.ok(under.filter((pixel, i) => pixel !== before[i]).length > 15);
});

test('the radio needs earphones, stops the song, and goes away with them', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Songs');
  press(ipod, 'select');
  open(ipod, 'Radio');
  assert.equal(ipod.radio.on, false);
  assert.match(sayingOf(ipod), /connect earphones/);
  setEarphones(ipod, true);
  assert.ok(ipod.radio.on && !ipod.queue.playing);
  setEarphones(ipod, false);
  assert.equal(ipod.radio.on, false);
  setEarphones(ipod, true);
  open(ipod, 'Music', 'Songs');
  press(ipod, 'select');
  assert.ok(!ipod.radio.on && ipod.queue.playing);
});

const listen = () => {
  const ipod = createIpod();
  setEarphones(ipod, true);
  open(ipod, 'Radio');
  return ipod;
};
test('the wheel tunes, Next finds a station, and with favorites the next of those', () => {
  const ipod = listen();
  assert.equal(ipod.radio.at, 875);
  turn(ipod, -3);
  assert.equal(ipod.radio.at, 875); // the end of the dial
  turn(ipod, 5);
  assert.equal(ipod.radio.at, 885);
  press(ipod, 'next');
  const first = ipod.radio.at;
  assert.ok(first > 885);
  hold(ipod, 'select');
  assert.deepEqual(labels(ipod), ['Add to Favorites', 'Cancel']);
  press(ipod, 'select');
  turn(ipod, 30);
  hold(ipod, 'select');
  press(ipod, 'select');
  const second = ipod.radio.at;
  for (const at of [first, second, first]) {
    press(ipod, 'next');
    assert.equal(ipod.radio.at, at);
  }
  open(ipod, 'Radio');
  press(ipod, 'menu');
  choose(ipod, 'Favorites');
  press(ipod, 'select');
  assert.equal(labels(ipod).length, 2);
  open(ipod, 'Settings', 'Radio Regions');
  choose(ipod, 'Japan');
  press(ipod, 'select');
  assert.ok(ipod.radio.at >= 760 && ipod.radio.at <= 900);
});

test('holding Next goes on to another station every five seconds until Select', () => {
  const ipod = listen();
  buttonDown(ipod, 'next');
  tick(ipod, 1.2);
  buttonUp(ipod, 'next');
  const from = ipod.radio.at;
  const pass = (seconds) => { for (let i = 0; i < seconds; i++) tick(ipod, 1); };
  pass(6);
  const next = ipod.radio.at;
  assert.ok(next > from);
  press(ipod, 'select');
  pass(20);
  assert.equal(ipod.radio.at, next);
});

test('paused radio waits up to fifteen minutes, then the iPod goes off', () => {
  const ipod = listen();
  for (let i = 0; i < 300; i++) tick(ipod, 1);
  press(ipod, 'play');
  for (let i = 0; i < 60; i++) tick(ipod, 1);
  assert.equal(Math.round(ipod.radio.behind), 60);
  press(ipod, 'play');
  press(ipod, 'previous'); // back a minute, and then forward to the broadcast
  assert.equal(Math.round(ipod.radio.behind), 120);
  for (let i = 0; i < 5; i++) press(ipod, 'next');
  assert.equal(ipod.radio.behind, 0);
  press(ipod, 'play');
  for (let i = 0; i < 901 && ipod.on; i++) tick(ipod, 1);
  assert.ok(!ipod.on && !ipod.radio.on);
});

test('the camera films until Select or Menu, and its films can be deleted', () => {
  const ipod = createIpod();
  open(ipod, 'Video Camera');
  hold(ipod, 'select');
  assert.equal(labels(ipod).length, 16);
  const plain = draw(ipod).join();
  choose(ipod, 'Twirl');
  assert.notEqual(draw(ipod).join(), plain);
  press(ipod, 'select');
  assert.equal(ipod.effect, 'Twirl');
  press(ipod, 'select');
  tick(ipod, 3);
  assert.match(sayingOf(ipod), /recording, 0:03/);
  press(ipod, 'menu');
  assert.ok(!ipod.recording && ipod.effect === 'None' && labels(ipod).length === 1);
  press(ipod, 'select');
  choose(ipod, 'Delete');
  press(ipod, 'select');
  assert.equal(current(ipod).id, 'cameraRoll');
  assert.equal(labels(ipod).length, 0);
});

test('the pedometer asks for a weight once, counts, and keeps the session', () => {
  const ipod = createIpod();
  open(ipod, 'Extras', 'Fitness', 'Pedometer');
  assert.equal(titleOf(current(ipod)), 'Weight');
  turn(ipod, 10);
  press(ipod, 'select');
  assert.equal(current(ipod).id, 'pedometer');
  assert.ok(ipod.walk.weight > 150);
  press(ipod, 'select');
  for (let i = 0; i < 100; i++) tick(ipod, 1);
  press(ipod, 'select');
  assert.match(sayingOf(ipod), /stopped, 180 steps/);
  open(ipod, 'Extras', 'Fitness', 'Pedometer');
  assert.equal(current(ipod).id, 'pedometer');
  open(ipod, 'Extras', 'Fitness', 'History');
  assert.equal(labels(ipod).length, 1);
});

test('a voice memo is paused by Menu, then saved, named or deleted', () => {
  const ipod = createIpod();
  open(ipod, 'Extras', 'Voice Memos');
  press(ipod, 'select');
  tick(ipod, 4);
  press(ipod, 'menu');
  tick(ipod, 4);
  assert.equal(ipod.recording.seconds, 4);
  choose(ipod, 'Stop and Save');
  press(ipod, 'select');
  press(ipod, 'menu');
  choose(ipod, 'Voice Memos');
  press(ipod, 'select');
  press(ipod, 'select');
  choose(ipod, 'Label');
  press(ipod, 'select');
  choose(ipod, 'Lecture');
  press(ipod, 'select');
  press(ipod, 'menu');
  assert.deepEqual(labels(ipod), ['Lecture']);
});

test('changing the software keeps favorites and memos, and stops what runs', () => {
  const ipod = listen(); // on 1.0.1
  hold(ipod, 'select');
  press(ipod, 'select');
  open(ipod, 'Settings', 'Simulator', 'Software');
  choose(ipod, '1.0.2');
  press(ipod, 'select');
  assert.equal(ipod.version, '1.0.2');
  assert.deepEqual([ipod.radio.on, ipod.earphones, ipod.radio.favorites], [false, true, [875]]);
});

test('a cable shows a message, which goes away', () => {
  const ipod = createIpod();
  setCable(ipod, true);
  const during = draw(ipod).join();
  for (let i = 0; i < 6; i++) tick(ipod, 1);
  assert.notEqual(draw(ipod).join(), during);
  assert.equal(current(ipod).id, 'main');
});
