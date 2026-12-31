// The covers of one's own songs, with the site's real modules as the built page has them: what a
// song with a cover asks of the app, and what the site's covers.js makes of the answer. See
// spec/interfaces.md, "The bridge".
import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { type FromApp, readFromPage, readToPage } from '../../../packages/shared/src/bridge';
import type { PageLibrary, SongId } from '../../../packages/shared/src/songs';
import { runNode } from './testing/run-node';

jest.setTimeout(30_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;
const out = join(mkdtempSync(join(tmpdir(), 'player-covers-')), 'player.html');

beforeAll(() => {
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

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;

/** Three songs of one's own, in three albums. The last has no cover. */
const LIBRARY: PageLibrary = {
  own: true,
  songs: [1, 2, 3].map((n) => ({
    id: uuid(n),
    title: `Own ${n}`,
    artist: 'Singer',
    mainArtist: 'Singer',
    album: `Record ${n}`,
    seconds: 200,
    hasCover: n < 3,
  })),
  recent: [uuid(3), uuid(2), uuid(1)],
  available: '12.3 GB',
};

const PICTURE = 'data:image/jpeg;base64,/9j/4AAQ';

/** What a run has to hand: the player, its songs, the app's answers and what the app was sent. */
const PLAYER = `
  const { PICTURE } = globalThis.given;
  let ip = await page.module('ipod.js');
  let lib = await page.module('library.js');
  let covers = await page.module('covers.js');
  const song = (n) => lib.library.albumOrder[n - 1];
  const hear = (message) => globalThis.hear({ v: 1, ...message });
  const answer = (ask, data = PICTURE) => hear({ type: 'cover', ask, data });
  let read = 0;
  /** What was asked of the app since the last look. */
  const asked = () => {
    const news = (globalThis.posted ?? []).slice(read).filter(({ type }) => type === 'cover');
    read = globalThis.posted?.length ?? 0;
    return news.map(({ v, type, ...message }) => message);
  };
  /** How a promise ended, or 'waiting' while it hasn't. */
  const watch = (promise) => {
    const seen = { end: 'waiting' };
    promise.then((data) => { seen.end = data; }, () => { seen.end = 'failed'; });
    return seen;
  };
  const settle = () => new Promise((resolve) => setImmediate(resolve));
`;

/** Starts the built page with this library, runs \`body\`, and returns what that returns. */
function run<T>(body: string): T {
  const fromApp: FromApp = { library: LIBRARY, site: null, saved: null, place: null, now: null };
  const ran = runNode(
    `
      const { harness, options, given } = JSON.parse(process.argv[1]);
      globalThis.given = given;
      const { openPage } = await import(harness);
      const page = await openPage(options);
      ${PLAYER}
      const result = await (async () => { ${body} })();
      process.stdout.write(JSON.stringify({ result, posted: globalThis.posted ?? [], warnings: page.warnings }));
    `,
    { harness, options: { out, fromApp }, given: { PICTURE, library: LIBRARY } },
  );
  expect(ran.stderr).toBe('');
  const { result, posted, warnings } = JSON.parse(ran.stdout) as {
    result: T;
    posted: unknown[];
    warnings: string[];
  };
  // The app drops what its check refuses.
  for (const message of posted) expect(readFromPage(JSON.stringify(message))).not.toBeNull();
  expect(warnings.filter((warning) => warning.startsWith('Uncaught'))).toEqual([]);
  return result;
}

test('the answer of these tests is one that the page takes', () => {
  expect(readToPage({ v: 1, type: 'cover', ask: 1, data: PICTURE })).not.toBeNull();
});

describe('a song of one’s own', () => {
  test('has a cover function if it has a cover, and none if not', () => {
    const got = run<string[]>(
      'return [1, 2, 3].map((n) => `${typeof song(n).cover} ${covers.hasCover(song(n))}`);',
    );
    expect(got).toEqual(['function true', 'function true', 'undefined false']);
  });

  test('asks with a new number each time, and takes the answer with that number', () => {
    const got = run<{ asked: object[]; ends: string[][] }>(`
      asked();
      const first = watch(song(1).cover());
      const second = watch(song(2).cover());
      const sent = asked();
      const ends = [];
      const look = async () => { await settle(); ends.push([first.end, second.end]); };
      await look();
      // A number that nobody waits for.
      answer(sent[1].ask + 1);
      await look();
      answer(sent[1].ask);
      await look();
      answer(sent[0].ask, 'data:image/jpeg;base64,AAAA');
      // The number has had its answer.
      answer(sent[0].ask, null);
      await look();
      watch(song(1).cover());
      return { asked: [...sent, ...asked()], ends };
    `);
    expect(got.asked).toEqual([
      { id: uuid(1), ask: 1 },
      { id: uuid(2), ask: 2 },
      { id: uuid(1), ask: 3 },
    ]);
    expect(got.ends).toEqual([
      ['waiting', 'waiting'],
      ['waiting', 'waiting'],
      ['waiting', PICTURE],
      ['data:image/jpeg;base64,AAAA', PICTURE],
    ]);
  });

  test('fails when the answer is null', () => {
    const got = run<string>(`
      const found = watch(song(1).cover());
      answer(asked().at(-1).ask, null);
      await settle();
      return found.end;
    `);
    expect(got).toBe('failed');
  });

  test('fails when no answer comes within 10 seconds, and a later one is dropped', () => {
    const got = run<{ waits: number[]; before: string; after: string; later: string }>(`
      const timers = [];
      globalThis.setTimeout = (code, ms) => timers.push({ code, ms });
      const found = watch(song(1).cover());
      // The player has timers of its own: the cover's are those set as it was asked.
      const own = [...timers];
      const { ask } = asked().at(-1);
      await settle();
      const before = found.end;
      const waits = own.map(({ ms }) => ms);
      own[0].code();
      await settle();
      const after = found.end;
      answer(ask);
      await settle();
      return { waits, before, after, later: found.end };
    `);
    expect(got).toEqual({ waits: [10_000], before: 'waiting', after: 'failed', later: 'failed' });
  });

  test('is still answered after a change of model', () => {
    const got = run<{ kept: boolean; end: string }>(`
      const before = globalThis.host;
      const kept = song(1);
      const found = watch(kept.cover());
      const { ask } = asked().at(-1);
      before.act(() => { before.ipod.simulator.request = { model: 'Nano 2' }; });
      await page.until(() => globalThis.host !== before, 20_000);
      lib = await page.module('library.js');
      answer(ask);
      await settle();
      return { kept: song(1) === kept, end: found.end };
    `);
    expect(got).toEqual({ kept: true, end: PICTURE });
  });

  test('has a cover function in a library that comes later', () => {
    const got = run<{ asked: object[] }>(`
      hear({ type: 'library', library: globalThis.given.library });
      asked();
      watch(song(2).cover());
      return { asked: asked() };
    `);
    expect(got.asked).toEqual([{ id: uuid(2), ask: 1 }]);
  });
});

describe('the site’s covers.js', () => {
  /** In place of a browser's pictures: every one is 4 by 4, of the color of its address. */
  const PICTURES = `
    const loaded = [];
    globalThis.Image = class {
      width = 4;
      height = 4;
      async decode() { loaded.push(this.src); }
    };
    const createElement = document.createElement;
    document.createElement = (tag) => {
      const element = createElement(tag);
      element.getContext = () => ({
        fillRect() {},
        drawImage() {},
        getImageData: (x, y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4).fill(7) }),
      });
      return element;
    };
  `;

  test('shows the picture once the app has answered', () => {
    const got = run<{
      first: null;
      asks: number;
      loaded: string[];
      pixels: number;
      color: number[];
    }>(`
      ${PICTURES}
      asked();
      const first = covers.coverOf(song(1), 8);
      covers.coverOf(song(1), 8);
      const sent = asked();
      answer(sent[0].ask);
      await settle();
      const pixels = covers.coverOf(song(1), 8);
      return { first, asks: sent.length, loaded, pixels: pixels.length, color: [...pixels[0]] };
    `);
    expect(got).toEqual({ first: null, asks: 1, loaded: [PICTURE], pixels: 64, color: [7, 7, 7] });
  });

  test('shows what it shows without one when the answer is null', () => {
    const got = run<{ first: null; then: string; loaded: string[] }>(`
      ${PICTURES}
      const first = covers.coverOf(song(1), 8);
      answer(asked().at(-1).ask, null);
      await settle();
      return { first, then: String(covers.coverOf(song(1), 8)), loaded };
    `);
    expect(got).toEqual({ first: null, then: 'undefined', loaded: [] });
  });

  test('asks nothing for a song without a cover', () => {
    const got = run<{ cover: string; asked: object[] }>(`
      asked();
      const cover = String(covers.coverOf(song(3), 8));
      return { cover, asked: asked() };
    `);
    expect(got).toEqual({ cover: 'undefined', asked: [] });
  });

  test('has one song of each album with a cover for the pictures beside the menus', () => {
    expect(run<string[]>('return ip.songsWithCovers().map(({ id }) => id);')).toEqual([
      uuid(1),
      uuid(2),
    ]);
  });
});
