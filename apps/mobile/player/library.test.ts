// The listener's own songs on the player, with the site's real modules as the built page has them:
// the library at the start, what the player keeps when songs come and go, and after a change of
// model. 5,000 songs, on a color and a gray model. See spec/interfaces.md, "Songs" and "Who decides".
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type FromApp, readFromPage } from '../../../packages/shared/src/bridge';
import { pageLibrary } from '../../../packages/shared/src/library';
import type { SongId } from '../../../packages/shared/src/songs';
import type { StoredSong } from '../../../packages/shared/src/stored';
import { runNode } from './testing/run-node';

jest.setTimeout(60_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;
const folder = mkdtempSync(join(tmpdir(), 'player-library-'));
const out = join(folder, 'player.html');
const file = join(folder, 'library.json'); // too long for a command line
const few = join(folder, 'few.json');

const uuid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}` as SongId;
const GENRES = ['Jazz', 'Rock', 'Folk'];

/** Albums of ten songs by 100 artists, added one after the other. The first is by many. */
const STORED: StoredSong[] = Array.from({ length: 5000 }, (_, n) => {
  const album = Math.floor(n / 10);
  return {
    id: uuid(n),
    file: `music/${uuid(n)}.mp3`,
    name: `${n}.mp3`,
    bytes: 1,
    hash: String(n),
    addedAt: n,
    // In another order than the albums.
    title: `Song ${String((n * 7919) % 5000).padStart(4, '0')}`,
    artist: album === 0 ? `Guest ${n}` : `Artist ${String(album % 100).padStart(2, '0')}`,
    albumArtist: album === 0 ? 'Various Artists' : '',
    album: `Album ${String(album).padStart(3, '0')}`,
    genre: GENRES[n % 3],
    composer: `Composer ${n % 7}`,
    track: (n % 10) + 1,
    seconds: 200,
  };
});
const LIBRARY = pageLibrary(STORED, '12.3 GB');

beforeAll(() => {
  writeFileSync(file, JSON.stringify(LIBRARY));
  writeFileSync(few, JSON.stringify(pageLibrary(STORED.slice(0, 40), '12.3 GB')));
  const built = runNode(
    `
      const { script, root, out } = JSON.parse(process.argv[1]);
      const { default: build } = await import(script);
      build({ root, out });
    `,
    { script, root, out },
  );
  expect(built.stderr).toBe('');
});

/** What a run has to hand: the player, the app's library and messages, and what holds songs. */
const PLAYER = `
  let { host } = globalThis;
  let { ipod } = host;
  let ip = await page.module('ipod.js');
  let lib = await page.module('library.js');
  /** The modules and the player of the run that a change of model has started. */
  const changeModel = async (model) => {
    const before = globalThis.host;
    before.act(() => { before.ipod.simulator.request = { model }; });
    await page.until(() => globalThis.host !== before, 20_000);
    ({ host } = globalThis);
    ({ ipod } = host);
    ip = await page.module('ipod.js');
    lib = await page.module('library.js');
  };

  const hear = (message) => globalThis.hear({ v: 1, ...message });
  const take = (library) => hear({ type: 'library', library });
  const none = { own: false, songs: [], recent: [], available: '12.3 GB' };
  /** The library sent, less the songs of these IDs. */
  const without = (...ids) => {
    const gone = new Set(ids);
    return {
      ...sent,
      songs: sent.songs.filter(({ id }) => !gone.has(id)),
      recent: sent.recent.filter((id) => !gone.has(id)),
    };
  };

  let read = 0;
  /** The types of what the app was told of the player since the last look: not of its screen. */
  const told = () => {
    const news = (globalThis.posted ?? []).slice(read);
    read = globalThis.posted?.length ?? 0;
    return news.map(({ type }) => type).filter((type) => !['ready', 'invented', 'said'].includes(type));
  };

  const idOf = (song) => song.id ?? 'demo:' + lib.library.albumOrder.indexOf(song);
  const ids = (songs) => songs.map(idOf);
  const nth = (n) => lib.library.albumOrder[n];
  const press = (button) => {
    host.down(button);
    host.up(button);
  };
  const show = (screen) => host.act(() => ipod.stack.push({ selected: 0, top: 0, ...screen }));
  /** Chooses a song in the list of all of them, as Select does. */
  const choose = (index) => {
    show({ id: 'list', title: 'Songs', songs: lib.library.songs });
    host.act(() => { ip.current(ipod).selected = index; });
    press('select');
  };
  /** Puts songs, by their places in the albums, wherever the player keeps any. */
  const keep = () => {
    ipod.onTheGo = [nth(1), nth(2), nth(3)];
    ipod.savedLists = [
      ['New Playlist 1', [nth(4), nth(2), nth(5)]],
      ['Genius: seed', [nth(6), nth(7)], nth(6)],
      ['Genius: other', [nth(8), nth(9)], nth(8)],
    ];
    ipod.ratings = new Map([[nth(1), 3], [nth(2), 5], [nth(5), 1]]);
    ipod.genius = { seed: nth(6), songs: [nth(6), nth(7)] };
  };
  const kept = () => ({
    onTheGo: ids(ipod.onTheGo),
    savedLists: ipod.savedLists.map(([name, songs, seed]) => [name, ids(songs), seed ? idOf(seed) : null]),
    ratings: [...ipod.ratings].map(([song, stars]) => [idOf(song), stars]),
    genius: ipod.genius ? [idOf(ipod.genius.seed), ids(ipod.genius.songs)] : null,
    // All of it is the songs of the library that is shown, and not old ones with the same IDs.
    current: [
      ...ipod.onTheGo,
      ...ipod.savedLists.flatMap(([, songs, seed]) => [...songs, ...(seed ? [seed] : [])]),
      ...ipod.ratings.keys(),
      ...(ipod.queue ? [...ipod.queue.list, ...ipod.queue.source] : []),
    ].every((song) => lib.library.albumOrder.includes(song)),
  });
  const queued = () =>
    ipod.queue && {
      list: ipod.queue.list.length,
      source: ipod.queue.source.length,
      index: ipod.queue.index,
      id: idOf(ipod.queue.list[ipod.queue.index]),
      seconds: ipod.queue.seconds,
      playing: ipod.queue.playing,
    };
  const pages = () => ipod.stack.map(({ id }) => id);
`;

type Queued = {
  list: number;
  source: number;
  index: number;
  id: string;
  seconds: number;
  playing: boolean;
};
type Kept = {
  onTheGo: string[];
  savedLists: [string, string[], string | null][];
  ratings: [string, number][];
  genius: [string, string[]] | null;
  current: boolean;
};

type Start = { model: number | string; own?: boolean; now?: FromApp['now']; library?: string };

/** Starts the built page with the app's library, runs `body`, and returns what that returns. */
function run<T>(body: string, { model, own = true, now = null, library = file }: Start): T {
  const options = {
    out,
    fromApp: { site: JSON.stringify({ model }), saved: null, place: null, now },
  };
  const ran = runNode(
    `
      const { harness, options, file, isOwn } = JSON.parse(process.argv[1]);
      const { readFileSync } = await import('node:fs');
      const { openPage } = await import(harness);
      const sent = JSON.parse(readFileSync(file, 'utf8'));
      const start = isOwn ? sent : { own: false, songs: [], recent: [], available: '12.3 GB' };
      const page = await openPage({ ...options, fromApp: { ...options.fromApp, library: start } });
      ${PLAYER}
      const result = await (async () => { ${body} })();
      const warnings = page.warnings.filter((warning) => !warning.startsWith('3D model not shown'));
      process.stdout.write(JSON.stringify({ result, warnings, posted: globalThis.posted ?? [] }));
    `,
    { harness, options, file: library, isOwn: own },
  );
  expect(ran.stderr).toBe('');
  const { result, warnings, posted } = JSON.parse(ran.stdout) as {
    result: T;
    warnings: string[];
    posted: unknown[];
  };
  expect(warnings).toEqual([]);
  // The app drops what its check refuses.
  for (const message of posted) expect(readFromPage(JSON.stringify(message))).not.toBeNull();
  return result;
}

const byTitle = (a: { title: string }, b: { title: string }) => (a.title < b.title ? -1 : 1);

const MODELS = [
  ['gray', 4],
  ['color', 7],
] as const;

/** The IDs of these places in the albums. */
const at = (...places: number[]) => places.map((n) => LIBRARY.songs[n]!.id);

describe.each(MODELS)('on a %s model', (_, model) => {
  test("the site's library is made of the app's", () => {
    const got = run<{
      shape: string[];
      albumOrder: string[];
      titles: string[];
      various: string[];
      artists: string[];
      playlists: [string, string[]][];
      free: string;
      menus: Record<string, number>;
    }>(
      `
        const { albumOrder, songs, artists, playlists } = lib.library;
        const menus = {};
        for (const id of ['songs', 'artists', 'albums', 'genres', 'composers', 'playlists']) {
          show({ id });
          menus[id] = ip.rowsOf(ipod).length;
          press('menu');
        }
        show({ id: 'coverFlow' });
        choose(0);
        return {
          shape: Object.keys(lib.library).sort(),
          albumOrder: ids(albumOrder),
          titles: songs.map(({ title }) => title),
          various: ids(artists.find(([name]) => name === 'Various Artists')[1]),
          artists: artists.map(([name]) => name),
          playlists: playlists.map(([name, list]) => [name, ids(list)]),
          free: lib.freeSpace(),
          menus,
        };
      `,
      { model },
    );
    expect(got.shape).toEqual(
      ['albumOrder', 'artists', 'available', 'own', 'playlists', 'songs'].sort(),
    );
    expect(got.albumOrder).toEqual(LIBRARY.songs.map(({ id }) => id));
    expect(got.titles).toEqual(LIBRARY.songs.map(({ title }) => title).sort());
    // By the album's artist, so the guests of one album are under one name.
    expect(got.various).toEqual(
      LIBRARY.songs
        .filter(({ mainArtist }) => mainArtist === 'Various Artists')
        .map(({ id }) => id),
    );
    expect(got.various).toHaveLength(10);
    expect(got.artists).toHaveLength(101);
    expect(got.playlists).toEqual([['Recently Added', LIBRARY.recent]]);
    expect(got.playlists[0]![1][0]).toBe(uuid(4999));
    expect(got.free).toBe('12.3 GB');
    expect(got.menus).toMatchObject({ songs: 5000, artists: 101, albums: 500, genres: 3 });
    expect(got.menus.playlists).toBeGreaterThanOrEqual(1);
  });

  test("with no songs of one's own the invented ones show", () => {
    const got = run<{ songs: number; playlists: string[]; own: boolean }>(
      `
        const { albumOrder, playlists, own } = lib.library;
        return { songs: albumOrder.length, playlists: playlists.map(([name]) => name), own: Boolean(own) };
      `,
      { model, own: false },
    );
    expect(got).toEqual({
      songs: 23,
      playlists: ['Late Drive', 'Sunday Morning', 'Top Rated'],
      own: false,
    });
  });

  test("the app is told the invented songs also with songs of one's own", () => {
    const got = run<{ sent: number }>(
      `
        const invented = () => (globalThis.posted ?? []).find(({ type }) => type === 'invented');
        await page.until(invented, 25_000);
        return { sent: invented().songs.length };
      `,
      { model },
    );
    expect(got.sent).toBe(23);
  });

  test('after songs are removed, what was made on the player is kept, less those songs', () => {
    const got = run<{
      before: Queued;
      after: Queued;
      kept: Kept;
      pages: string[];
      news: string[];
      later: string[];
      songs: number;
    }>(
      `
        choose(10);
        keep();
        ipod.queue.seconds = 42;
        const before = queued();
        told();
        // One before the current song, one of each kept thing, and the seed of one playlist.
        const gone = [ids(lib.library.songs)[3], ...ids([nth(2), nth(8)])];
        take(without(...gone));
        const after = queued();
        const news = told();
        const result = { before, after, kept: kept(), pages: pages(), news, songs: lib.library.albumOrder.length };
        host.act();
        host.act();
        return { ...result, later: told() };
      `,
      { model },
    );
    const gone = [...new Set([...at(2, 8), [...LIBRARY.songs].sort(byTitle)[3]!.id])];
    const left = (...places: number[]) => at(...places).filter((id) => !gone.includes(id));
    expect(got.songs).toBe(5000 - gone.length);
    expect(got.after).toEqual({
      ...got.before,
      list: 5000 - gone.length,
      source: 5000 - gone.length,
      index: got.before.index - 1,
    });
    expect(got.kept).toEqual({
      onTheGo: left(1, 2, 3),
      savedLists: [
        ['New Playlist 1', left(4, 2, 5), null],
        ['Genius: seed', left(6, 7), at(6)[0]],
        ['Genius: other', left(8, 9), null], // its song is gone, so it can't be made anew
      ],
      ratings: [
        [at(1)[0], 3],
        [at(5)[0], 1],
      ],
      genius: [at(6)[0], left(6, 7)],
      current: true,
    });
    expect(got.pages).toEqual(['main']);
    // Nothing is sent while it is done, so no `save` of a half-made state, and nothing after it
    // about the music: the app knows.
    expect(got.news).toEqual([]);
    expect(got.later).toEqual([]);
  });

  test("when one's own songs go, or come, what was made on the player goes", () => {
    type Seen = { queue: Queued | null; kept: Kept; pages: string[]; playlists: string[] };
    const got = run<{ invented: Seen; own: Seen; news: string[] }>(
      `
        const seen = () => ({
          queue: queued(),
          kept: kept(),
          pages: pages(),
          playlists: lib.library.playlists.map(([name]) => name),
        });
        choose(10);
        keep();
        told();
        take(none);
        const invented = seen();
        choose(3);
        keep();
        told();
        take(sent);
        const back = seen();
        host.act();
        return { invented, own: back, news: told() };
      `,
      { model },
    );
    const empty = { onTheGo: [], savedLists: [], ratings: [], genius: null, current: true };
    expect(got.invented).toEqual({
      queue: null,
      kept: empty,
      pages: ['main'],
      playlists: ['Late Drive', 'Sunday Morning', 'Top Rated'],
    });
    expect(got.own).toEqual({
      queue: null,
      kept: empty,
      pages: ['main'],
      playlists: ['Recently Added'],
    });
    expect(got.news).toEqual([]);
  });

  test('after a change of model the songs are the same, and the queue goes on', () => {
    const got = run<{
      before: Queued;
      after: Queued;
      same: boolean[];
      kept: Kept;
      songs: number;
    }>(
      `
        take(without(...ids([nth(0)])));
        choose(10);
        keep();
        ipod.queue.seconds = 42;
        const before = queued();
        const { albumOrder, playlists } = lib.library;
        const { list } = ipod.queue;
        await changeModel(${model === 4 ? "'Nano 2'" : "'Fourth generation'"});
        return {
          before,
          after: queued(),
          same: [
            lib.library.albumOrder.every((song, n) => song === albumOrder[n]),
            lib.library.playlists === playlists,
            ipod.queue.list === list,
          ],
          kept: kept(),
          songs: lib.library.albumOrder.length,
        };
      `,
      { model },
    );
    expect(got.same).toEqual([true, true, true]);
    expect(got.songs).toBe(4999);
    expect(got.after).toMatchObject({ ...got.before, seconds: got.after.seconds });
    expect(got.after.seconds).toBeGreaterThanOrEqual(42);
    expect(got.kept.current).toBe(true);
    expect(got.kept.ratings).toHaveLength(3);
    expect(got.kept.savedLists).toHaveLength(3);
  });
});

describe('the queue when songs go', () => {
  test('is at the next song that is left if the current one went, and follows the app', () => {
    const got = run<{
      before: Queued;
      after: Queued;
      status: Queued;
      next: string;
      news: string[];
    }>(
      `
        choose(10);
        const before = queued();
        const next = idOf(ipod.queue.list[ipod.queue.index + 2]);
        ipod.queue.seconds = 42;
        told();
        take(without(...ids(ipod.queue.list.slice(ipod.queue.index, ipod.queue.index + 2))));
        const after = queued();
        hear({ type: 'status', seq: 1, index: after.index, id: after.id, seconds: 7, duration: 200, playing: true });
        return { before, after, status: queued(), next, news: told() };
      `,
      { model: 4 },
    );
    expect(got.after).toEqual({
      ...got.before,
      list: 4998,
      source: 4998,
      id: got.next,
      seconds: 0,
    });
    expect(got.status).toEqual({ ...got.after, seconds: 7 });
    expect(got.news).toEqual([]);
  });

  test('is at its first song if nothing is left after the current one', () => {
    const got = run<Queued>(
      `
        choose(4999);
        take(without(ids(ipod.queue.list)[4999]));
        return queued();
      `,
      { model: 4 },
    );
    expect(got).toMatchObject({ list: 4999, index: 0, seconds: 0 });
  });

  test('is over if all of its songs went', () => {
    const got = run<{ queue: Queued | null; rows: string[]; news: string[] }>(
      `
        show({ id: 'list', title: 'Album', songs: [nth(0), nth(1)] });
        press('select');
        told();
        take(without(...ids([nth(0), nth(1)])));
        const queue = queued();
        host.act();
        return { queue, rows: ip.rowsOf(ipod).map(({ label }) => label), news: told() };
      `,
      { model: 4 },
    );
    expect(got.queue).toBeNull();
    expect(got.rows).not.toContain('Now Playing');
    expect(got.news).toEqual([]);
  });

  test('stops a search for a place, and the music is heard again', () => {
    const got = run<{ kept: string[]; gone: string[] }>(
      `
        const scrub = () => {
          choose(10);
          press('select');
          host.act(() => ip.rotate(ipod, 40));
          if (!ipod.queue.scrubbing) throw new Error('No search for a place');
          told();
        };
        scrub();
        take(without(ids([nth(0)])[0]));
        host.act();
        const kept = told();
        scrub();
        take(without(idOf(ipod.queue.list[ipod.queue.index])));
        host.act();
        return { kept, gone: told() };
      `,
      { model: 4 },
    );
    // The place that was found is still to tell. Of a song that went there is nothing to tell.
    expect(got.kept).toEqual(['move', 'loudness']);
    expect(got.gone).toEqual(['loudness']);
  });

  test('does not leave the player waiting for the app if nothing is left', () => {
    const got = run<{ before: unknown; away: unknown }>(
      `
        show({ id: 'list', title: 'Album', songs: [nth(0)] });
        press('select');
        hear({ type: 'active', active: false });
        hear({ type: 'active', active: true });
        const before = globalThis.page.away;
        take(without(...ids([nth(0)])));
        return { before, away: globalThis.page.away };
      `,
      { model: 4 },
    );
    expect(got).toEqual({ before: 'waiting', away: false });
  });

  test('goes on when the invented songs are made anew, with what was made of them', () => {
    const got = run<{ before: [Queued, Kept]; after: [Queued, Kept]; anew: boolean }>(
      `
        choose(10);
        keep();
        const before = [queued(), kept()];
        const first = nth(0);
        take(none);
        return { before, after: [queued(), kept()], anew: nth(0) !== first };
      `,
      { model: 4, own: false },
    );
    expect(got.anew).toBe(true);
    expect(got.after).toEqual(got.before);
    expect(got.after[1].current).toBe(true);
    expect(got.after[1].onTheGo).toEqual(['demo:1', 'demo:2', 'demo:3']);
  });

  test('is taken from the app at the start', () => {
    const list = at(3, 1, 2);
    const got = run<{ queue: Queued; current: boolean }>(
      'return { queue: queued(), current: kept().current };',
      {
        model: 4,
        now: {
          status: { seq: 9, index: 1, id: list[1]!, seconds: 12, duration: 200, playing: false },
          list,
          source: list,
          sleepAt: null,
        },
      },
    );
    expect(got.queue).toMatchObject({ list: 3, index: 1, id: list[1], seconds: 12 });
    expect(got.current).toBe(true);
  });
});

/** The site's models, as its generation.js has them. */
const ALL = [
  1,
  2,
  3,
  'mini',
  4,
  'photo',
  'mini2',
  'nano',
  5,
  'nano2',
  6,
  'nano3',
  'nano4',
  7,
  'nano5',
];

/** What a run has to hand to draw the menus: `walk(true)`, and `drift` between presses. */
const WALK = `
  const realNow = performance.now.bind(performance);
  let stopped = 0;
  performance.now = () => realNow() + stopped;
  /** Lets what drifts beside a menu go by. */
  const drift = () => {
    for (let step = 0; step < 4; step += 1) {
      stopped += 250;
      host.act();
    }
  };
  let drawn = 0;
  /** Goes to every row of the page shown, and into the ones that lead to the music. */
  const walk = (deeper) => {
    const rows = ip.rowsOf(ipod);
    for (const [n, row] of rows.entries()) {
      host.act(() => { ip.current(ipod).selected = n; });
      drift();
      drawn += 1;
      if (deeper && ['music', 'playlists', 'artists', 'albums', 'songs', 'coverFlow'].includes(row.open?.id)) {
        press('select');
        drift();
        walk(row.open.id === 'music');
        press('menu');
        drift();
      }
      if (rows.length > 20) break; // one row of a long list will do
    }
  };
`;

// The site's own songs have covers on every album, and one's own have none yet: each model draws that.
test.each(ALL)('model %s draws its menus and a song of one’s own that has no cover', (model) => {
  const got = run<number>(
    `
      ${WALK}
      walk(true);
      choose(10);
      drift();
      press('menu');
      drift();
      return drawn;
    `,
    { model, library: few },
  );
  expect(got).toBeGreaterThan(3);
});

/**
 * Albums that a file's tag may name: names that every object answers to, and one of the site's own.
 * The site looks its painted covers up by the album's name.
 */
const ODD_ALBUMS = ['constructor', '__proto__', 'toString', 'valueOf', 'Second Shift'];

test.each([7, 'photo', 'nano5'])(
  'model %s draws albums named like what every object has, and paints them no cover',
  (model) => {
    const odd = join(folder, 'odd.json');
    const stored = STORED.slice(0, 50).map((song, n) => ({
      ...song,
      album: ODD_ALBUMS[Math.floor(n / 10)]!,
    }));
    writeFileSync(odd, JSON.stringify(pageLibrary(stored, '12.3 GB')));
    const got = run<{ albums: string[]; covered: number; withCovers: number }>(
      `
        ${WALK}
        const { hasCover } = await page.module('covers.js');
        walk(true);
        const albums = [];
        // Now Playing with a song of each.
        for (const album of new Set(lib.library.albumOrder.map((song) => song.album))) {
          choose(lib.library.songs.findIndex((song) => song.album === album));
          drift();
          albums.push(ip.nowPlaying(ipod).album);
          press('menu');
          drift();
        }
        return {
          albums: albums.sort(),
          covered: lib.library.albumOrder.filter(hasCover).length,
          withCovers: ip.songsWithCovers().length,
        };
      `,
      { model, library: odd },
    );
    expect(got).toEqual({ albums: [...ODD_ALBUMS].sort(), covered: 0, withCovers: 0 });
  },
);
