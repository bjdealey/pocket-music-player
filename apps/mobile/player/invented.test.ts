import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFromPage } from '../../../packages/shared/src/bridge';
import { runNode } from './testing/run-node';

jest.setTimeout(30_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const harness = pathToFileURL(join(__dirname, 'testing', 'run-page.mjs')).href;
const out = join(mkdtempSync(join(tmpdir(), 'player-invented-')), 'player.html');

/** The site's models, as its generation.js has them. */
const MODELS = [
  ...[1, 2, 3, 'mini', 4, 'photo', 'mini2', 'nano'],
  ...[5, 'nano2', 6, 'nano3', 'nano4', 7, 'nano5'],
];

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

type Options = { stored?: string; modules?: Record<string, string> };

/** Starts the built page in the app, runs `body` with it as `page`, and returns what that returns. */
function open(body: string, options: Options = {}) {
  const ran = runNode(
    `
      const { harness, options } = JSON.parse(process.argv[1]);
      const { openPage } = await import(harness);
      const page = await openPage(options);
      const messages = () => page.events.map((event) => JSON.parse(event));
      const invented = () => messages().filter(({ type }) => type === 'invented');
      const result = await (async () => { ${body} })();
      process.stdout.write(JSON.stringify(result ?? null));
    `,
    { harness, options: { ...options, out, webView: true } },
  );
  expect(ran.stderr).toBe('');
  return JSON.parse(ran.stdout);
}

// Six covers take seconds to paint where many tests run at once.
const SENT = 'await page.until(() => invented().length > 0, 25_000);';

type Sent = {
  songs: { id: string; title: string; artist: string; album: string; seconds: number }[];
  covers: Record<string, string>;
};

describe('invented', () => {
  test('is sent once, after ready, and not again after a change of model', () => {
    const got = open(`
      const began = Date.now();
      ${SENT}
      const took = Date.now() - began;
      const before = globalThis.host;
      before.act(() => { before.ipod.simulator.request = { model: 'Nano 2' }; });
      await page.until(() => globalThis.host !== before);
      // Longer than it takes to make the message, for one that should not come.
      const end = Date.now() + 2 * took + 500;
      await page.until(() => Date.now() > end, 60_000);
      return messages().map(({ type }) => type);
    `);
    expect(got[0]).toBe('ready');
    expect(got.filter((type: string) => type === 'invented')).toHaveLength(1);
  });

  test('has the 23 songs as demo:0 and on, in album order', () => {
    const got = open(`
      ${SENT}
      const { library } = await page.module('library.js');
      return { sent: invented()[0].songs, site: library.albumOrder };
    `);
    const sent: Sent['songs'] = got.sent;
    expect(sent).toHaveLength(23);
    expect(sent.map(({ id }) => id)).toEqual(Array.from({ length: 23 }, (_, n) => `demo:${n}`));
    expect(
      sent.map(({ title, artist, album, seconds }) => [title, artist, album, seconds]),
    ).toEqual(
      got.site.map((song: Sent['songs'][number]) => [
        song.title,
        song.artist,
        song.album,
        song.seconds,
      ]),
    );
    expect([sent[0]?.title, sent[22]?.title]).toEqual(['Low Tide', 'Next Exit']);
  });

  test('has for each song the tune of 96 steps that the site plays', () => {
    const got = open(`
      ${SENT}
      const { library } = await page.module('library.js');
      const { notesAt, tuneOf } = await page.module('sound-site.js');
      const site = library.albumOrder.map((song) => {
        const tune = tuneOf(song);
        const notes = [];
        for (let step = 0; step < 96; step++) {
          for (const note of notesAt(tune, step)) notes.push({ step, ...note });
        }
        return { stepSeconds: tune.stepSeconds, steps: 96, notes };
      });
      return { sent: invented()[0].songs.map(({ tune }) => tune), site };
    `);
    expect(got.sent).toHaveLength(23);
    expect(got.sent).toEqual(got.site);
  });

  test('has one JPEG for each album, of the cover that the site paints', () => {
    const got = open(`
      ${SENT}
      const { createHash } = await import('node:crypto');
      const { library } = await page.module('library.js');
      const { coverOf } = await page.module('covers.js');
      const site = Object.fromEntries(library.albumOrder.map((song) => {
        const rgba = Uint8ClampedArray.from(coverOf(song, 200).flatMap(([r, g, b]) => [r, g, b, 255]));
        const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), createHash('sha256').update(rgba).digest()]);
        return [song.album, jpeg.toString('base64')];
      }));
      return { sent: invented()[0].covers, site };
    `);
    expect(Object.keys(got.sent)).toHaveLength(6);
    expect(new Set(Object.values(got.sent)).size).toBe(6);
    expect(got.sent).toEqual(got.site);
  });

  test("is of the site's songs also when the player has others", () => {
    const own = `
      export async function loadSongs() {
        const song = { title: 'Mine', artist: 'Me', album: 'Home', genre: 'Pop', composer: 'Me', seconds: 100 };
        return { albumOrder: [song], songs: [song], artists: [['Me', [song]]], playlists: [] };
      }`;
    const brands = readFileSync(join(root, 'brands.js'), 'utf8').replace(
      'export async function loadSongs() {}',
      () => own,
    );
    const got = open(
      `
        ${SENT}
        const { library } = await page.module('library.js');
        return {
          shown: library.albumOrder.map(({ title }) => title),
          sent: invented()[0].songs.map(({ title }) => title),
        };
      `,
      { modules: { 'brands.js': brands } },
    );
    expect(got.shown).toEqual(['Mine']);
    expect(got.sent).toHaveLength(23);
  });

  test.each(MODELS)('passes readFromPage as sent by model %s', (model) => {
    const got = open(
      `
        ${SENT}
        const { MODELS, SHOWN } = await page.module('generation.js');
        const sent = page.events.find((event) => JSON.parse(event).type === 'invented');
        return { sent, shown: SHOWN, models: MODELS };
      `,
      { stored: JSON.stringify({ model }) },
    );
    expect(got.models).toEqual(MODELS);
    expect(got.shown).toBe(model);
    const message = readFromPage(got.sent);
    expect(message?.type).toBe('invented');
    // The check leaves out what it does not know, so it must have lost nothing.
    expect(message).toEqual({ type: 'invented', ...withoutVersion(got.sent) });
  });
});

/** The songs and covers of a message as it was sent. */
function withoutVersion(sent: string) {
  const { songs, covers } = JSON.parse(sent) as Sent;
  return { songs, covers };
}

describe("the site's notes", () => {
  // The app renders 96 steps of a tune and plays them again and again.
  test('come round after 96 steps in every invented song', () => {
    const got = open(`
      const { library } = await page.module('library.js');
      const { notesAt, tuneOf } = await page.module('sound-site.js');
      const differ = [];
      for (const song of library.albumOrder) {
        const tune = tuneOf(song);
        const at = (step) => JSON.stringify(notesAt(tune, step));
        for (let step = 0; step * tune.stepSeconds < song.seconds; step++) {
          if (at(step) !== at(step + 96)) differ.push(song.title + ' at step ' + step);
        }
      }
      return { songs: library.albumOrder.length, differ };
    `);
    expect(got).toEqual({ songs: 23, differ: [] });
  });
});
