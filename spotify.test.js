import test from 'node:test';
import assert from 'node:assert/strict';
import { createFollower, loadLibrary, resume, signOut, songsOf } from './spotify.js?v=bdd9e40557';

const settle = () => new Promise((done) => setImmediate(done));

// Follows an iPod with a stand-in for Spotify's player. Its clock is moved by hand.
function setUp({ refuse } = {}) {
  let time = 0;
  const told = [], changes = [], problems = [];
  const player = Object.fromEntries(['pause', 'resume', 'seek', 'setVolume'].map((name) => [name, async (...values) => { told.push([name, ...values].join(' ')); }]));
  const start = async (song, seconds) => { told.push(`start ${song.title} ${seconds}`); if (refuse) throw new Error(refuse); };
  const follower = createFollower({ player, start, onChange: (playing) => changes.push(playing), onProblem: (text) => problems.push(text), now: () => time });
  const update = (song, seconds, audible = true, volume = 50) => follower.update({ song, seconds, audible, volume });
  const hear = (paused, seconds) => follower.hear({ paused, position: seconds * 1000 });
  const news = () => told.splice(0).filter((line) => !line.startsWith('setVolume'));
  return { update, hear, follower, news, told, changes, problems, wait: (seconds) => { time += seconds * 1000; } };
}
const [one, two] = ['One', 'Two'].map((title) => ({ title, seconds: 200, uri: `spotify:track:${title}` }));
function playing(options) {
  const it = setUp(options);
  it.update(one, 0);
  it.hear(false, 0);
  it.update(one, 0);
  it.news();
  it.wait(10);
  return it;
}

test('a song makes the iPod wait until Spotify plays it, even while the iPod itself counts as waiting', () => {
  const it = setUp();
  assert.equal(it.update(one, 0), true);
  assert.equal(it.update(one, 0, false), true);
  assert.deepEqual(it.news(), ['start One 0']);
  it.hear(false, 0);
  assert.equal(it.update(one, 0), false);
  assert.deepEqual(it.news(), []);
});

test('pausing, going on and seeking are passed to Spotify once', async () => {
  const it = playing();
  it.update(one, 10, false);
  it.update(one, 10, false);
  assert.deepEqual(it.news(), ['pause']);
  it.update(one, 10);
  it.update(one, 10);
  assert.deepEqual(it.news(), ['resume']);
  it.wait(5);
  it.update(one, 60);
  assert.deepEqual(it.news(), ['seek 60000']);
  it.update(one, 60, false);
  it.update(one, 90);
  await settle();
  assert.deepEqual(it.news(), ['pause', 'seek 90000', 'resume']);
});

test('skipping starts the next song, and skipping while one loads forgets the first', () => {
  const it = playing();
  assert.equal(it.update(two, 0), true);
  assert.deepEqual(it.news(), ['start Two 0']);
  assert.equal(it.update(one, 0, false), false);
  assert.equal(it.update(one, 0), true);
  assert.deepEqual(it.news(), ['pause', 'start One 0']);
});

test('a pause from another device pauses the iPod, but the end of a song does not', () => {
  const it = playing();
  it.hear(true, 10);
  it.update(one, 10);
  assert.deepEqual([it.changes, it.news()], [[false], []]);
  const soon = playing(); // right after a command, when reports may still be about the time before it
  soon.update(one, 60);
  soon.hear(true, 60);
  soon.update(one, 60);
  assert.deepEqual(soon.changes, []);
  soon.wait(2);
  soon.update(one, 62);
  assert.deepEqual(soon.changes, [false]);
  const end = playing();
  end.wait(188);
  end.hear(true, 0);
  assert.equal(end.update(one, 198.5), false);
  assert.deepEqual([end.changes, end.news()], [[], []]);
  assert.equal(end.update(one, 0), true); // Repeat One
  assert.deepEqual(end.news(), ['start One 0']);
});

test('a refusal, or silence, pauses the iPod and says why', async () => {
  const refused = setUp({ refuse: 'No.' });
  refused.update(one, 0);
  await settle();
  assert.deepEqual([refused.changes, refused.problems], [[false], ['No.']]);
  const silent = setUp();
  silent.update(one, 0);
  silent.wait(16);
  assert.equal(silent.update(one, 0), false);
  assert.deepEqual(silent.changes, [false]);
});

test('only songs that Spotify can play are listed', () => {
  const track = { type: 'track', name: 'Song', uri: 'u', duration_ms: 61500, artists: [{ name: 'A' }, { name: 'B' }], album: { name: 'L' }, external_urls: { spotify: 'https://x' } };
  const entries = [{ track }, { item: track }, { item: null }, null, { item: { ...track, is_local: true } }, { item: { ...track, type: 'episode' } }, { item: { ...track, is_playable: false } }];
  const song = { title: 'Song', artist: 'A, B', mainArtist: 'A', album: 'L', seconds: 61.5, uri: 'u', link: 'https://x' };
  assert.deepEqual(songsOf(entries), [song, song]);
  const images = [640, 300, 64].map((width) => ({ width, url: `${width}` }));
  assert.equal(songsOf([{ item: { ...track, album: { name: 'L', images } } }])[0].cover, '300');
  assert.equal(songsOf([{ item: { ...track, album: { name: 'L', images: images.slice(2) } } }])[0].cover, '64');
});

test('the library is asked for once an hour, kept when Spotify says to wait, and forgotten on signing out', async (t) => {
  const kept = new Map([['ipod-1g-spotify', JSON.stringify({ access: 'a', refresh: 'r', until: 9e15 })]]);
  const stand = (name, value) => { const old = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { value, configurable: true }); t.after(() => (old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name])); };
  stand('localStorage', { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) });
  stand('location', { search: '' });
  t.mock.timers.enable({ apis: ['Date'], now: 1e12 });
  let asked = 0, limited = false;
  const track = { type: 'track', name: 'One', uri: 'u', duration_ms: 1000, artists: [{ name: 'Ann' }], album: { name: 'A' }, external_urls: { spotify: 's' } };
  stand('fetch', async (address) => {
    asked++;
    if (limited) return new Response('', { status: 429, headers: { 'Retry-After': '7200' } });
    return Response.json({ items: address.includes('playlists') ? [{ id: 'p', name: 'Trip', images: [] }] : [{ track }], next: null });
  });
  const load = async () => { const { songs, playlists } = await loadLibrary(() => {}); return [songs.map(({ title }) => title), playlists.map(([name]) => name)]; };
  await resume();
  assert.deepEqual(await load(), [['One'], ['Trip']]);
  assert.deepEqual(await load(), [['One'], ['Trip']]);
  assert.equal(asked, 2);

  limited = true;
  t.mock.timers.tick(3600001);
  assert.deepEqual(await load(), [['One'], ['Trip']]);
  const before = asked;
  assert.ok(before > 2);
  assert.deepEqual(await load(), [['One'], ['Trip']]);
  assert.equal(asked, before); // it does not ask again before the time Spotify gave

  kept.delete('ipod-1g-spotify-library');
  await assert.rejects(load(), /asks to wait until/);
  assert.equal(asked, before);
  signOut();
  assert.equal(kept.size, 0);
});
