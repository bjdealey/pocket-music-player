// The checks for the seventh generation. Which one a page shows is read when its modules load, so this needs a file of its own.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":7}' }, configurable: true });
const { buildParts } = await import('./model.js?v=0e409d6ae5');
const { FLOATS_PER_VERTEX } = await import('./shapes.js?v=0e409d6ae5');
const { SEARCH_KEYS, VERSIONS, buttonDown, buttonUp, changeLibrary, createIpod, current, press, rowsOf, tick, titleOf, turn } = await import('./ipod.js?v=0e409d6ae5');
const { albumOrder, artists, available, playlists, songs } = await import('./library.js?v=0e409d6ae5');
const { HEIGHT, WIDTH, draw } = await import('./screen5.js?v=0e409d6ae5');

const labels = (ipod) => rowsOf(ipod).map(({ label }) => label);
const choose = (ipod, name) => {
  current(ipod).selected = labels(ipod).indexOf(name);
  assert.ok(current(ipod).selected >= 0, `${name} is not on ${titleOf(current(ipod))}: ${labels(ipod)}`);
  press(ipod, 'select');
};
const open = (ipod, ...names) => {
  while (current(ipod).id !== 'main') press(ipod, 'menu');
  for (const name of names) choose(ipod, name);
};
const holdSelect = (ipod) => {
  buttonDown(ipod, 'select');
  tick(ipod, 1.1);
  buttonUp(ipod, 'select');
};
const typed = (ipod, word) => [...word].forEach((letter) => {
  turn(ipod, SEARCH_KEYS.indexOf(letter) - current(ipod).at);
  press(ipod, 'select');
});

test('the body has the published size', () => {
  const all = buildParts().filter(({ name }) => ['steel', 'panel'].includes(name));
  [61.8, 103.5, 10.5].forEach((size, axis) => {
    const values = all.flatMap(({ vertices }) => [...vertices.filter((_, i) => i % FLOATS_PER_VERTEX === axis)]);
    const [low, high] = values.reduce(([a, b], value) => [Math.min(a, value), Math.max(b, value)], [Infinity, -Infinity]);
    assert.ok(Math.abs(high - low - size) < 0.02, `${high - low}`);
  });
});

test('every row on every screen opens, and every screen can be drawn, in each version', () => {
  assert.deepEqual(VERSIONS, ['2.0.2', '2.0.3', '2.0.4', '2.0.5']);
  for (const version of ['2.0.2', '2.0.5']) {
    const ipod = createIpod(version);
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
      for (const row of rowsOf(ipod, shown)) if (row.open) visit({ day: new Date(2009, 8, 9), ...row.open });
    };
    visit({ id: 'main' });
    assert.ok(seen.size > 30 && seen.has('search'), `${seen.size}`);
    assert.equal(seen.has('geniusMixes'), version !== '2.0.2');
  }
});

test('holding Select on a song offers Genius and the On-The-Go playlist, and in that playlist takes the song out', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Songs');
  holdSelect(ipod);
  assert.deepEqual(labels(ipod), ['Start Genius', 'Add to On-The-Go', 'Cancel']);
  assert.equal(ipod.onTheGo.length, 0);
  choose(ipod, 'Cancel');
  assert.deepEqual([current(ipod).id, ipod.onTheGo.length], ['songs', 0]);
  holdSelect(ipod);
  choose(ipod, 'Add to On-The-Go');
  assert.deepEqual([current(ipod).id, ipod.onTheGo.length], ['songs', 1]);
  open(ipod, 'Music', 'Playlists', 'On-The-Go');
  holdSelect(ipod);
  choose(ipod, 'Remove from On-The-Go');
  assert.deepEqual([current(ipod).id, ipod.onTheGo.length], ['onTheGo', 0]);
  open(ipod, 'Music', 'Albums');
  holdSelect(ipod);
  choose(ipod, 'Add to On-The-Go');
  assert.ok(ipod.onTheGo.length > 1);
});

test('Genius lists the song and others, once each. Saved, it is a playlist, which Refresh replaces', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Songs');
  const song = rowsOf(ipod)[0].start.song;
  holdSelect(ipod);
  choose(ipod, 'Start Genius');
  const { songs } = current(ipod);
  assert.equal(songs[0], song);
  assert.ok(songs.length > 10 && new Set(songs).size === songs.length);
  choose(ipod, 'Save Playlist');
  assert.ok(!labels(ipod).includes('Save Playlist'));
  open(ipod, 'Music', 'Playlists', `${song.title} - ${song.artist}`);
  choose(ipod, 'Refresh');
  assert.equal(ipod.savedLists.length, 1);
  assert.equal(ipod.savedLists[0][1], current(ipod).songs);
  assert.notEqual(ipod.savedLists[0][1], songs);
  choose(ipod, song.title);
  assert.equal(current(ipod).id, 'nowPlaying');
});

test('Now Playing goes from the place to Genius, shuffle and the stars, and its menu finds the album and the artist', () => {
  const ipod = createIpod();
  open(ipod, 'Shuffle Songs');
  const song = ipod.queue.list[ipod.queue.index];
  const steps = Array.from({ length: 5 }, () => {
    press(ipod, 'select');
    draw(ipod);
    return ['scrubbing', 'genius', 'shuffling', 'rating'].filter((name) => ipod.queue[name]).join();
  });
  assert.deepEqual(steps, ['scrubbing', 'genius', 'shuffling', 'rating', '']);
  holdSelect(ipod);
  choose(ipod, 'Browse Artist');
  assert.ok(rowsOf(ipod).every(({ start }) => start.song.artist === song.artist));
  press(ipod, 'menu');
  assert.equal(current(ipod).id, 'nowPlaying');
  press(ipod, 'select');
  press(ipod, 'select');
  turn(ipod, 20);
  assert.deepEqual([current(ipod).id, current(ipod).seed], ['genius', song]);
});

test('a Genius Mix starts with Select or Play, and Next goes to the one after it', () => {
  for (const button of ['select', 'play']) {
    const ipod = createIpod('2.0.3');
    open(ipod, 'Music', 'Genius Mixes');
    press(ipod, 'next');
    const { label, play } = rowsOf(ipod)[1];
    press(ipod, button);
    assert.equal(ipod.queue.mix, label);
    assert.deepEqual(new Set(ipod.queue.list), new Set(play));
    press(ipod, 'menu');
    assert.equal(current(ipod).id, 'geniusMixes');
    draw(ipod);
  }
});

test('songs without genres are mixed four albums at a time', () => {
  const ipod = createIpod('2.0.3');
  const before = { albumOrder, songs, artists, playlists, available };
  changeLibrary(ipod, { ...before, albumOrder: albumOrder.map((song) => ({ ...song, genre: undefined })) });
  open(ipod, 'Music', 'Genius Mixes');
  assert.deepEqual(rowsOf(ipod).map(({ label, play }) => [label, new Set(play.map(({ album }) => album)).size]), [['Mix 1', 4], ['Mix 2', 2]]);
  changeLibrary(ipod, before);
});

test('Search finds what contains the letters, whatever their accents, and Menu goes to the results and out', () => {
  const ipod = createIpod();
  open(ipod, 'Music', 'Search');
  assert.deepEqual(labels(ipod), []);
  typed(ipod, 'ET');
  press(ipod, 'next');
  press(ipod, 'previous');
  assert.equal(current(ipod).typed, 'ET');
  const found = labels(ipod);
  assert.ok(found.length && found.every((label) => label.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().includes('ET')), `${found}`);
  draw(ipod);
  press(ipod, 'menu');
  assert.deepEqual([labels(ipod)[0], current(ipod).selected], ['Search', 1]);
  draw(ipod);
  choose(ipod, 'Search');
  assert.ok(current(ipod).typing);
  press(ipod, 'previous');
  press(ipod, 'previous');
  press(ipod, 'menu');
  assert.equal(current(ipod).id, 'music');
});
