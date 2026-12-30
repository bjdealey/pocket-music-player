import test from 'node:test';
import assert from 'node:assert/strict';
import { tuning } from './tuning.js?v=fd957ea528';
import { RELEASES, buttonDown, buttonUp, cableMessage, changeLibrary, createIpod, current, isAudible, nowPlaying, press, rotate, rowsOf, setCable, setLocked, switchVersion, tick, titleOf, turn } from './ipod.js?v=fd957ea528';
import { HEIGHT, WIDTH, draw } from './screen.js?v=fd957ea528';
import { CHICAGO, CHICAGO_LATER, LIGHT, eachPixel, measure } from './font.js?v=fd957ea528';

const labels = (ipod) => rowsOf(ipod).map((row) => row.label);
function choose(ipod, label) {
  const index = labels(ipod).indexOf(label);
  assert.notEqual(index, -1, `${label} is on ${titleOf(current(ipod))}`);
  turn(ipod, index - current(ipod).selected);
  press(ipod, 'select');
}

test('1.0 opens on its own main menu', () => {
  assert.deepEqual(labels(createIpod()), ['Playlists', 'Artists', 'Songs', 'Settings', 'About']);
});

test('switching restarts into the main menu of the chosen version', () => {
  const ipod = createIpod();
  switchVersion(ipod, '1.1');
  assert.ok(ipod.booting > 0);
  press(ipod, 'select');
  assert.equal(current(ipod).id, 'main', 'buttons do nothing during the restart');
  tick(ipod, 2);
  assert.equal(ipod.booting, 0);
  const menus = [labels(ipod)];
  for (const version of ['1.2', '1.3', '1.5', '1.0']) {
    switchVersion(ipod, version);
    tick(ipod, 2);
    menus.push(labels(ipod));
  }
  assert.deepEqual(menus, [
    ['Playlists', 'Artists', 'Songs', 'Contacts', 'Settings', 'About'],
    ['Playlists', 'Browse', 'Extras', 'Settings', 'About'],
    ['Playlists', 'Browse', 'Extras', 'Settings', 'Backlight'],
    ['Music', 'Extras', 'Settings', 'Shuffle Songs', 'Backlight'],
    ['Playlists', 'Artists', 'Songs', 'Settings', 'About'],
  ]);
});

test('switching keeps settings that both versions have, and drops values 1.0 lacks', () => {
  const ipod = createIpod('1.5');
  choose(ipod, 'Settings');
  choose(ipod, 'Shuffle');
  choose(ipod, 'Shuffle');
  choose(ipod, 'Repeat');
  assert.equal(ipod.settings.shuffle, 'Albums');
  switchVersion(ipod, '1.0');
  assert.equal(ipod.settings.shuffle, 'Off');
  assert.equal(ipod.settings.repeat, 'One');
  assert.ok(!('equalizer' in ipod.settings));
});

test('Select on Now Playing toggles the time in 1.0 and seeks in 1.2', () => {
  const old = createIpod('1.0');
  choose(old, 'Songs');
  press(old, 'select');
  press(old, 'select');
  turn(old, 5);
  assert.equal(old.queue.showRemaining, true);
  assert.equal(old.queue.seconds, 0);

  const later = createIpod('1.2');
  choose(later, 'Browse');
  choose(later, 'Songs');
  press(later, 'select');
  press(later, 'select');
  turn(later, 5);
  assert.equal(later.queue.seconds, 5);
  turn(later, 9999);
  assert.ok(later.queue.seconds <= later.queue.list[later.queue.index].seconds);
});

test('Play on a highlighted artist plays all of their songs', () => {
  const ipod = createIpod();
  choose(ipod, 'Artists');
  press(ipod, 'play');
  assert.equal(current(ipod).id, 'nowPlaying');
  assert.equal(new Set(ipod.queue.list.map((song) => song.artist)).size, 1);
});

test('the queue advances, then ends and leaves a usable menu', () => {
  const ipod = createIpod();
  choose(ipod, 'Playlists');
  press(ipod, 'play');
  const { length } = ipod.queue.list;
  tick(ipod, 1000);
  assert.equal(ipod.queue.index, 1);
  for (let i = 1; i < length; i++) tick(ipod, 1000);
  assert.equal(ipod.queue, null);
  assert.equal(current(ipod).id, 'playlists');
});

test('long lists scroll and stop at both ends', () => {
  const ipod = createIpod();
  choose(ipod, 'Songs');
  turn(ipod, 999);
  const { selected, top } = current(ipod);
  assert.equal(selected, rowsOf(ipod).length - 1);
  assert.equal(top, selected - 5);
  turn(ipod, -999);
  assert.equal(current(ipod).top, 0);
});

test('Reset restores defaults', () => {
  const ipod = createIpod();
  choose(ipod, 'Settings');
  choose(ipod, 'Contrast');
  choose(ipod, 'Darker');
  assert.equal(ipod.settings.contrast, 'Darker');
  choose(ipod, 'Reset All Settings');
  choose(ipod, 'Reset');
  assert.equal(ipod.settings.contrast, 'Normal');
});

test('every reachable screen draws in every version', () => {
  for (const version of Object.keys(RELEASES)) {
    const walk = (path) => {
      const ipod = createIpod(version);
      for (const index of path) {
        turn(ipod, index);
        press(ipod, 'select');
      }
      assert.equal(draw(ipod).length, WIDTH * HEIGHT);
      if (path.length < 4) rowsOf(ipod).forEach((row, i) => row.open && walk([...path, i]));
    };
    walk([]);
  }
});

test('menu text keeps the widths that match the 2002 guide', () => {
  assert.equal(measure('Playlists'), 54);
  assert.equal(measure('Settings'), 52);
});

const playing = (version) => {
  const ipod = createIpod(version);
  if (version === '1.5') choose(ipod, 'Music');
  choose(ipod, 'Playlists');
  press(ipod, 'play');
  assert.equal(current(ipod).id, 'nowPlaying');
  return ipod;
};
const hold = (ipod, seconds, ...buttons) => {
  buttons.forEach((button) => buttonDown(ipod, button));
  for (let t = 0; t < seconds; t += 0.05) tick(ipod, 0.05);
  buttons.forEach((button) => buttonUp(ipod, button));
};

test('a slow quarter turn moves 6 rows; turning back needs a full row again', () => {
  const ipod = createIpod();
  choose(ipod, 'Songs');
  for (let i = 0; i < 24; i++) rotate(ipod, 1, 90);
  assert.equal(current(ipod).selected, 6);
  rotate(ipod, 3, 90);
  rotate(ipod, -3, 90);
  assert.equal(current(ipod).selected, 6);
  rotate(ipod, -1, 90);
  assert.equal(current(ipod).selected, 5);
});

test('a fast turn moves further than a slow one', () => {
  const moved = (speed) => {
    const ipod = createIpod();
    choose(ipod, 'Songs');
    rotate(ipod, 8, speed);
    return current(ipod).selected;
  };
  assert.equal(moved(100), 2);
  assert.ok(moved(700) > 2);
});

test('the wheel sets volume on Now Playing, within 0 to 100', () => {
  const ipod = playing();
  rotate(ipod, 10);
  assert.equal(ipod.volume, 60);
  rotate(ipod, 500);
  assert.equal(ipod.volume, 100);
  rotate(ipod, -500);
  assert.equal(ipod.volume, 0);
  assert.equal(ipod.queue.seconds, 0);
});

test('holding Menu toggles the backlight and does not go back', () => {
  const ipod = createIpod();
  choose(ipod, 'Songs');
  hold(ipod, 2.5, 'menu');
  assert.equal(ipod.lit, true);
  assert.equal(current(ipod).id, 'songs');
  hold(ipod, 2.5, 'menu');
  assert.equal(ipod.lit, false);
  hold(ipod, 0.1, 'menu');
  assert.equal(current(ipod).id, 'main');
});

test('the backlight timer lights on use and goes dark after its time', () => {
  const ipod = createIpod();
  ipod.settings.backlight = '2 Seconds';
  rotate(ipod, 4);
  assert.equal(ipod.lit, true);
  tick(ipod, 1.9);
  assert.equal(ipod.lit, true);
  tick(ipod, 0.2);
  assert.equal(ipod.lit, false);
});

test('holding Play turns off; the next button only wakes it where it was', () => {
  const ipod = playing();
  hold(ipod, 3.5, 'play');
  assert.equal(ipod.on, false);
  assert.ok(draw(ipod).every((shade) => shade === 0));
  rotate(ipod, 10);
  assert.equal(ipod.volume, 50);
  hold(ipod, 0.1, 'menu');
  assert.equal(ipod.on, true);
  assert.equal(current(ipod).id, 'nowPlaying');
  assert.equal(ipod.queue.playing, false);
});

test('holding Menu and Play restarts once and keeps settings', () => {
  const ipod = playing('1.2');
  ipod.settings.repeat = 'All';
  hold(ipod, 6, 'menu', 'play');
  assert.ok(ipod.booting > 0);
  assert.equal(ipod.on, true);
  assert.equal(ipod.queue, null);
  assert.equal(ipod.version, '1.2');
  assert.equal(ipod.settings.repeat, 'All');
});

test('Next and Previous skip; held, they move within the song', () => {
  const ipod = playing();
  hold(ipod, 0.1, 'next');
  assert.equal(ipod.queue.index, 1);
  hold(ipod, 0.1, 'previous');
  assert.equal(ipod.queue.index, 0);
  hold(ipod, 2, 'next');
  assert.equal(ipod.queue.index, 0);
  assert.ok(ipod.queue.seconds > 10);
  hold(ipod, 0.1, 'previous');
  assert.equal(ipod.queue.index, 0);
  assert.ok(ipod.queue.seconds < 1, 'Previous restarts a song that is under way');
});

test('Next on the last song ends the queue', () => {
  const ipod = playing();
  while (ipod.queue) press(ipod, 'next');
  assert.equal(current(ipod).id, 'playlists');
});

test('the Hold switch blocks the wheel and buttons', () => {
  const ipod = createIpod();
  buttonDown(ipod, 'select');
  setLocked(ipod, true);
  buttonUp(ipod, 'select');
  hold(ipod, 0.1, 'select');
  rotate(ipod, 8);
  assert.equal(current(ipod).id, 'main');
  assert.equal(current(ipod).selected, 0);
  setLocked(ipod, false);
  hold(ipod, 0.1, 'select');
  assert.equal(current(ipod).id, 'playlists');
});

test('the first song waits for the disk; a buffered song starts at once; a far one waits less', () => {
  const ipod = createIpod();
  choose(ipod, 'Songs');
  press(ipod, 'select');
  assert.equal(isAudible(ipod), false);
  tick(ipod, 4);
  assert.equal(ipod.queue.seconds, 0);
  tick(ipod, 1);
  assert.equal(isAudible(ipod), true);
  assert.ok(ipod.queue.seconds > 0);
  press(ipod, 'next');
  assert.equal(ipod.queue.wait, 0);
  for (let i = 0; i < 6; i++) press(ipod, 'next');
  assert.ok(ipod.queue.wait > 0 && ipod.queue.wait < 4);
});

test('shuffle keeps the current song and plays every song once', () => {
  const ipod = createIpod('1.0', () => 0.3);
  choose(ipod, 'Songs');
  turn(ipod, 4);
  press(ipod, 'select');
  const song = nowPlaying(ipod);
  const before = ipod.queue.list;
  press(ipod, 'menu');
  press(ipod, 'menu');
  choose(ipod, 'Settings');
  choose(ipod, 'Shuffle');
  assert.equal(nowPlaying(ipod), song);
  assert.notDeepEqual(ipod.queue.list, before);
  assert.deepEqual(new Set(ipod.queue.list), new Set(before));
  assert.equal(ipod.queue.list.length, before.length);
  choose(ipod, 'Shuffle');
  assert.deepEqual(ipod.queue.list, before);
  assert.equal(nowPlaying(ipod), song);
});

test('album shuffle keeps each album together and in order', () => {
  const ipod = createIpod('1.2', () => 0.6);
  ipod.settings.shuffle = 'Albums';
  choose(ipod, 'Browse');
  choose(ipod, 'Songs');
  press(ipod, 'select');
  const albums = ipod.queue.list.map((song) => song.album);
  const runs = albums.filter((album, i) => album !== albums[i - 1]);
  assert.equal(runs.length, new Set(albums).size);
});

test('repeat One replays the song; repeat All returns to the first', () => {
  const ipod = playing();
  ipod.settings.repeat = 'One';
  tick(ipod, 1000);
  assert.equal(ipod.queue.index, 0);
  assert.equal(ipod.queue.seconds, 0);
  ipod.settings.repeat = 'All';
  for (let i = 0; i < ipod.queue.list.length; i++) tick(ipod, 1000);
  assert.equal(ipod.queue.index, 0);
});

test('it turns off after 2 idle minutes, but not while playing', () => {
  const idle = createIpod();
  tick(idle, 119);
  rotate(idle, 4);
  tick(idle, 119);
  assert.equal(idle.on, true);
  tick(idle, 2);
  assert.equal(idle.on, false);

  const busy = playing();
  tick(busy, 100);
  tick(busy, 40);
  assert.equal(busy.on, true);
});

test('the sleep timer turns it off during a song and clears itself', () => {
  const ipod = playing();
  ipod.settings.repeat = 'All';
  press(ipod, 'menu');
  press(ipod, 'menu');
  choose(ipod, 'Settings');
  choose(ipod, 'Sleep Timer');
  choose(ipod, '15 Minutes');
  for (let i = 0; i < 14; i++) tick(ipod, 60);
  assert.equal(ipod.on, true);
  tick(ipod, 60);
  assert.equal(ipod.on, false);
  assert.equal(ipod.settings.sleep, 'Off');
});

test('Startup Volume applies when it turns on', () => {
  const ipod = createIpod();
  ipod.settings.startupVolume = 'Low';
  ipod.volume = 90;
  hold(ipod, 3.5, 'play');
  hold(ipod, 0.1, 'menu');
  assert.equal(ipod.volume, 25);
});

test('the clicker counts presses and rows, and stays quiet when off', () => {
  const ipod = createIpod();
  rotate(ipod, 4);
  hold(ipod, 0.1, 'select');
  assert.equal(ipod.clicks, 2);
  ipod.settings.clicker = 'Off';
  rotate(ipod, 4);
  assert.equal(ipod.clicks, 2);
});

test('Brick: 1.0 hides it behind About, 1.2 lists it in Extras', () => {
  const old = createIpod('1.0');
  choose(old, 'About');
  hold(old, 4, 'select');
  assert.equal(current(old).id, 'about');
  hold(old, 5.2, 'select');
  assert.equal(current(old).id, 'brick');
  const before = current(old).game.paddle;
  rotate(old, 4);
  assert.ok(current(old).game.paddle > before);
  hold(old, 0.1, 'select');
  assert.equal(current(old).game.moving, true);
  assert.equal(draw(old).length, WIDTH * HEIGHT);
  press(old, 'menu');
  assert.equal(current(old).id, 'about');

  const later = createIpod('1.2');
  choose(later, 'About');
  hold(later, 5.2, 'select');
  assert.equal(current(later).id, 'about');
  press(later, 'menu');
  choose(later, 'Extras');
  choose(later, 'Game');
  assert.equal(current(later).id, 'brick');
});

test('the battery icon follows the level, and shows a bolt while charging', () => {
  const ipod = createIpod();
  const ink = (battery) => {
    ipod.battery = battery;
    const pixels = draw(ipod);
    let count = 0;
    for (let y = 4; y < 10; y++) for (let x = 139; x < 154; x++) count += pixels[y * WIDTH + x] ? 1 : 0;
    return count;
  };
  assert.deepEqual([1, 0.76, 0.75, 0.3, 0.01, 0].map((level) => ink({ level, charging: false }) / 18), [4, 4, 3, 2, 1, 0]);
  assert.notEqual(ink({ level: 0.5, charging: true }), ink({ level: 0.5, charging: false }));
  assert.equal(ink({ level: 1, charging: true }) / 18, 4);
});

const at = (version, date, ...path) => {
  const ipod = createIpod(version);
  ipod.now = () => date;
  path.forEach((label) => choose(ipod, label));
  return ipod;
};
const inked = (ipod, left, top, right, bottom) => {
  const pixels = draw(ipod);
  let count = 0;
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) count += pixels[y * WIDTH + x] ? 1 : 0;
  return count;
};

test('the settings of 1.2 start as in the photo of its screen', () => {
  const ipod = at('1.2', new Date(), 'Settings');
  assert.deepEqual(labels(ipod).slice(0, 6), ['Shuffle', 'Repeat', 'Sound Check', 'EQ - Off', 'Backlight Timer', 'Contrast']);
  choose(ipod, 'EQ - Off');
  assert.equal(titleOf(current(ipod)), 'EQ');
  choose(ipod, 'Jazz');
  assert.ok(labels(ipod).includes('EQ - Jazz'));
});

test('About has the six rows of the photo, and none looks selected', () => {
  const ipod = at('1.2', new Date(), 'About');
  assert.deepEqual(labels(ipod).slice(1), ['Songs', 'Capacity', 'Available', 'Version', 'S/N']);
  assert.equal(inked(ipod, 0, 18, 0, 125), 0);
  press(ipod, 'select');
  assert.equal(current(ipod).id, 'about', 'Select does nothing here');
});

test('the calendar opens today; the wheel moves by days and the skip buttons by months', () => {
  const ipod = at('1.2', new Date(2002, 0, 31), 'Extras', 'Calendar');
  assert.equal(titleOf(current(ipod)), 'Jan 2002');
  press(ipod, 'next');
  assert.equal(current(ipod).day.toDateString(), new Date(2002, 1, 28).toDateString());
  turn(ipod, 1);
  assert.equal(titleOf(current(ipod)), 'Mar 2002');
  press(ipod, 'previous');
  press(ipod, 'previous');
  press(ipod, 'previous');
  assert.equal(titleOf(current(ipod)), 'Dec 2001');
  assert.equal(current(ipod).day.getDate(), 1);
});

test('a month that spans six weeks fits on the screen', () => {
  const ipod = at('1.2', new Date(2002, 5, 30), 'Extras', 'Calendar');
  assert.ok(inked(ipod, 4, 110, 24, 123) > 200, 'the 30th is selected in the sixth row');
  assert.equal(inked(ipod, 0, 125, WIDTH - 1, HEIGHT - 1), 0);
});

test('the clock shows midnight and noon as 12, and changes each second', () => {
  const time = (...clock) => draw(at('1.2', new Date(2002, 0, 1, ...clock), 'Extras', 'Clock')).join('');
  assert.equal(time(0, 0, 0), time(12, 0, 0));
  assert.notEqual(time(9, 41, 5), time(9, 41, 6));
});

test('contact cards and help fit their lines', () => {
  for (const card of ['Sample', 'Instructions']) {
    for (const { label, value, bold } of rowsOf(at('1.1', new Date(), 'Contacts', card))) {
      assert.ok((bold ? measure(label) : measure(label, LIGHT)) + (value ? measure(value, LIGHT) + 4 : 0) <= 148, label);
    }
  }
});

test('Backlight in the menu turns the light on and off, also with a timer', () => {
  const ipod = createIpod('1.3');
  ipod.settings.backlight = '10 Seconds';
  turn(ipod, 4);
  hold(ipod, 0.1, 'select');
  assert.equal(ipod.lit, true);
  hold(ipod, 0.1, 'select');
  assert.equal(ipod.lit, false);
});

test('Shuffle Songs plays every song in a new order', () => {
  const ipod = createIpod('1.5');
  choose(ipod, 'Shuffle Songs');
  assert.equal(current(ipod).id, 'nowPlaying');
  assert.equal(ipod.settings.shuffle, 'Songs');
  assert.ok(ipod.queue.list.length > 20);
});

test('a long name starts at the margin, then scrolls', () => {
  const ipod = playing('1.2');
  ipod.queue.list = [{ ...nowPlaying(ipod), title: 'A Song Name That Is Much Too Long to Fit' }];
  ipod.queue.seconds = 10;
  const name = () => draw(ipod).slice(38 * WIDTH, 50 * WIDTH).join('');
  const still = name();
  tick(ipod, 1);
  assert.equal(name(), still);
  tick(ipod, 2);
  assert.notEqual(name(), still);
});

test('since 1.2 the cable blocks the controls until it is out; before, it only charges', () => {
  const ipod = playing('1.2');
  setCable(ipod, true);
  assert.equal(cableMessage(ipod).text, 'Do not disconnect');
  assert.equal(isAudible(ipod), false);
  hold(ipod, 0.1, 'select');
  assert.equal(current(ipod).id, 'nowPlaying');
  tick(ipod, 300);
  assert.equal(cableMessage(ipod).text, 'OK to disconnect');
  assert.equal(draw(ipod).length, WIDTH * HEIGHT);
  hold(ipod, 0.1, 'menu'); // takes the cable out
  assert.equal(ipod.cable, null);
  assert.ok(ipod.booting > 0);
  tick(ipod, 2);
  assert.equal(current(ipod).id, 'main');

  const old = createIpod('1.0');
  setCable(old, true);
  hold(old, 0.1, 'select');
  assert.equal(current(old).id, 'playlists');
  setCable(old, false);
  assert.equal(old.booting, 0);
});

test('Now Playing is laid out symmetrically, lower in 1.1 and 1.2 than in 1.3 and 1.5', () => {
  const edges = (pixels, y) => {
    const columns = [...pixels.slice(y * WIDTH, (y + 1) * WIDTH)].flatMap((shade, x) => (shade ? [x] : []));
    return [columns[0], columns.at(-1)];
  };
  for (const [version, bar] of [['1.1', 99], ['1.2', 99], ['1.3', 94], ['1.5', 94]]) {
    const pixels = draw(playing(version));
    const [left, right] = edges(pixels, bar + 4);
    assert.deepEqual([left, right], [7, 150], version);
    assert.equal(edges(pixels, bar - 2)[0], undefined, `${version}: nothing touches the bar`);
  }
});

test('Repeat shows its icon beside the shuffle icon, without touching it', () => {
  const ipod = playing('1.5');
  const icons = () => draw(ipod).filter((shade, i) => shade && i / WIDTH >= 20 && i / WIDTH < 32 && i % WIDTH >= 120).length;
  Object.assign(ipod.settings, { shuffle: 'Off', repeat: 'Off' });
  assert.equal(icons(), 0);
  ipod.settings.repeat = 'All';
  const repeat = icons();
  ipod.settings.shuffle = 'Songs';
  const both = icons();
  ipod.settings.repeat = 'Off';
  assert.ok(repeat > 0);
  assert.equal(both, repeat + icons());
});

test('1.5 lists Audiobooks under Music, and Clock first in Extras', () => {
  const ipod = createIpod('1.5');
  choose(ipod, 'Music');
  assert.equal(labels(ipod).at(-1), 'Audiobooks');
  press(ipod, 'menu');
  choose(ipod, 'Extras');
  assert.deepEqual(labels(ipod), ['Clock', 'Contacts', 'Calendar', 'Game']);
});

test('a long title stays clear of the play icon and the charging battery', () => {
  for (const version of ['1.0', '1.5']) {
    const ipod = playing(version);
    ipod.battery = { level: 0.5, charging: true };
    const bar = (title) => {
      current(ipod).title = title;
      return draw(ipod).slice(0, 16 * WIDTH);
    };
    const empty = bar('');
    const added = [...bar('Songs From The Longest Playlist Name Ever')].flatMap((shade, i) => (shade !== empty[i] ? [i % WIDTH] : []));
    assert.ok(Math.min(...added) > 20 && Math.max(...added) < 133, `${version}: ${Math.min(...added)} to ${Math.max(...added)}`);
    assert.ok(added.length > 100);
  }
});

test('1.1: the main menu shows its first row again when the last song ends', () => {
  for (const through of [[], ['About']]) {
    const ipod = playing('1.1');
    press(ipod, 'menu');
    press(ipod, 'menu');
    turn(ipod, 6);
    assert.equal(current(ipod).top, 1);
    through.forEach((label) => choose(ipod, label));
    while (ipod.queue) press(ipod, 'next');
    through.forEach(() => press(ipod, 'menu'));
    assert.equal(current(ipod).id, 'main');
    assert.equal(current(ipod).top, 0);
  }
});

// Last, because it replaces the songs for the whole file.
test('another library replaces the songs, and a playlist that is still to be fetched plays once it is here', async () => {
  const song = { title: 'New', artist: 'Someone', album: 'Album', seconds: 100 };
  const late = [];
  late.load = async () => { late.push(song); };
  const ipod = playing('1.0');
  changeLibrary(ipod, { albumOrder: [song], songs: [song], artists: [['Someone', [song]]], playlists: [['Late', late], ['Empty', []]], available: '1 GB' });
  assert.equal(ipod.queue, null);
  assert.equal(current(ipod).id, 'main');
  choose(ipod, 'Playlists');
  assert.deepEqual(labels(ipod), ['Late', 'Empty']);
  turn(ipod, 1);
  press(ipod, 'play');
  assert.equal(ipod.queue, null);
  turn(ipod, -1);
  press(ipod, 'play');
  await new Promise((done) => setImmediate(done));
  assert.equal(nowPlaying(ipod), song);
  press(ipod, 'menu');
  press(ipod, 'menu');
  choose(ipod, 'Songs');
  assert.deepEqual(labels(ipod), ['New']);
});

test('Simulator is the last row of Settings in every version, and asks the page for what only it can do', () => {
  for (const version of Object.keys(RELEASES)) {
    const ipod = createIpod(version);
    choose(ipod, 'Settings');
    assert.equal(labels(ipod).at(-1), 'Simulator');
  }
  const ipod = createIpod();
  const ask = (...path) => {
    path.forEach((label) => choose(ipod, label));
    const { request } = ipod.simulator;
    ipod.simulator.request = null;
    return request;
  };
  choose(ipod, 'Settings');
  assert.deepEqual(ask('Simulator', 'Size', 'Fill Screen'), { size: 'Fill Screen' });
  assert.deepEqual(ask('View', 'Back'), { view: 'Back' });
  assert.deepEqual(ask('Copy Values'), { copy: true });
  assert.ok(!labels(ipod).includes('Spotify'));
  assert.ok(!labels(ipod).includes('Tilt')); // nothing to tilt
  ipod.simulator.tilt = true;
  choose(ipod, 'Tilt');
  assert.equal(ipod.simulator.tilt, false);
  ipod.simulator.spotify = { connected: false, note: 'A note that is long enough to need two lines.' };
  assert.deepEqual(ask('Spotify', 'Connect'), { spotify: true });
  assert.deepEqual(ask('My Own App'), { ownApp: true });
  assert.equal(draw(ipod).length, WIDTH * HEIGHT);
  press(ipod, 'menu');
  ipod.simulator.size = 'Fill Screen'; // the page has done it, and the view is now locked
  assert.ok(!labels(ipod).includes('View'));
});

test('the wheel changes a value on the Simulator page within its range, and Reset Values restores it', () => {
  const ipod = createIpod();
  ['Settings', 'Simulator', 'Wheel', 'Turn per Row'].forEach((label) => choose(ipod, label));
  const usual = tuning.countsPerRow;
  turn(ipod, 2);
  assert.equal(tuning.countsPerRow, usual + 2);
  turn(ipod, -100);
  assert.equal(tuning.countsPerRow, 1);
  assert.equal(draw(ipod).length, WIDTH * HEIGHT);
  press(ipod, 'select');
  press(ipod, 'menu');
  choose(ipod, 'Reset Values');
  assert.equal(tuning.countsPerRow, usual);
});

test('picking a software version on the Simulator page restarts the iPod with it and keeps the page\'s own settings', () => {
  const ipod = createIpod();
  ipod.simulator.size = 'Large';
  ['Settings', 'Simulator', 'Software', '1.5'].forEach((label) => choose(ipod, label));
  assert.ok(ipod.booting > 0);
  assert.equal(ipod.version, '1.5');
  assert.equal(ipod.simulator.size, 'Large');
});

test('accents are drawn clear of the letter, and do not move the ones after it', () => {
  for (const font of [CHICAGO, CHICAGO_LATER, LIGHT]) {
    const drawn = (text) => {
      const ink = [];
      eachPixel(text, font, (x, y) => ink.push(`${x},${y}`));
      return ink.sort().join(' ');
    };
    for (const char of 'éóáíŸúñöýÉÚÍäãêÂÁçåžşęőūăż') {
      const base = char.normalize('NFD')[0];
      assert.notEqual(drawn(char), drawn(base), char);
      assert.equal(drawn(char.normalize('NFD')), drawn(char), char);
      assert.equal(measure(`${char}n`, font), measure(`${base}n`, font), char);
      eachPixel(char, font, (x, y) => assert.ok(y >= -4 && y < 12, `${char}: ${y}`)); // stays in its row
    }
    for (const char of 'øØłŁßæÆœŒ¿¡–—') assert.notEqual(drawn(char), drawn('?'), char);
    assert.equal(drawn('ế'), drawn('e')); // two accents are too many
    assert.equal(drawn('x\u0301'), drawn('x'));
  }
});
