import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { runNode } from './testing/run-node';

jest.setTimeout(60_000); // the build, and 15 models' modules twice, in Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const tmp = mkdtempSync(join(tmpdir(), 'player-spotify-'));

const site = (name: string) => readFileSync(join(root, name), 'utf8').replace(/\?v=[0-9a-f]+/g, '');

let page = '';
let modules: Record<string, string> = {};

/** Every script element of the page, as a browser ends them: at the first closing tag. */
const scripts = () =>
  [...page.matchAll(/<script([^>]*)>(.*?)<\/script>/gs)].map(([, attributes = '', text = '']) => ({
    attributes: attributes.trim(),
    text,
  }));

beforeAll(() => {
  const out = join(tmp, 'player.html');
  const built = runNode(
    `
      const { script, root, out } = JSON.parse(process.argv[1]);
      const { default: build } = await import(script);
      build({ root, out });
    `,
    { script, root, out },
  );
  expect(built.stderr).toBe('');
  page = readFileSync(out, 'utf8');
  const json = scripts().find(({ attributes }) => attributes.includes('id="modules"'));
  modules = JSON.parse(json?.text ?? '{}');
});

/**
 * The names and the texts in a script that have "Spotify" in them. Comments are neither, so they are
 * not looked at.
 */
function spotifyIn(code: string) {
  const found: string[] = [];
  const look = (node: ts.Node) => {
    const text =
      ts.isIdentifier(node) ||
      ts.isPrivateIdentifier(node) ||
      ts.isStringLiteralLike(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddleOrTemplateTail(node) ||
      ts.isRegularExpressionLiteral(node)
        ? node.text
        : '';
    if (/spotify/i.test(text)) found.push(text);
    ts.forEachChild(node, look);
  };
  look(ts.createSourceFile('page.js', code, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS));
  return found;
}

describe('the built page', () => {
  test('has no address of Spotify', () => {
    expect(page).not.toMatch(/spotify\.(com|net)|scdn\.co|spotify:/i);
  });

  test('has no client ID of Spotify', () => {
    const [, id = ''] = /CLIENT_ID = '([^']+)'/.exec(site('spotify.js')) ?? [];
    expect(id).toHaveLength(32);
    expect(page).not.toContain(id);
  });

  test('names no own-app.html and no SPOTIFY_LOGO', () => {
    expect(page).not.toContain('own-app');
    expect(page).not.toContain('SPOTIFY_LOGO');
  });

  test('has no link from the song, and nothing that connects', () => {
    expect(page).not.toMatch(/<a\b[^>]*\bid="song"/);
    expect(page).not.toContain('Open this song');
    expect(page).not.toMatch(/linkSong|songLink|connectSpotify/);
  });

  test('has no "Spotify" in its markup or its styles', () => {
    const markup = page
      .replace(/(<script\b[^>]*>).*?(<\/script>)/gs, '$1$2')
      .replace(/<!--.*?-->/gs, '')
      .replace(/\/\*.*?\*\//gs, '');
    expect(markup).toContain('<style');
    expect(markup).not.toMatch(/spotify/i);
  });

  test('has no "Spotify" in its scripts, but as the name of the replaced module', () => {
    const code = [
      ...scripts()
        .filter(({ attributes }) => !attributes.includes('id="modules"'))
        .map(({ text }) => text),
      ...Object.values(modules),
    ];
    expect(code.length).toBeGreaterThan(20);
    expect(spotifyIn("const a = 'Spotify'; // Spotify")).toEqual(['Spotify']);
    // isSpotify is a name in the site's sound.js, which is in the page for the notes of the tunes
    // alone. A name never shows.
    expect([...new Set(code.flatMap(spotifyIn))].sort()).toEqual(['./spotify.js', 'isSpotify']);
  });

  // The logo goes as a range of the file, which must not take more with it than the logo.
  test("takes only the logo's rows, and the line that draws it, out of screen.js", () => {
    const lines = site('screen.js').split('\n');
    const first = lines.findIndex((line) => line.startsWith('export const SPOTIFY_LOGO'));
    const last = lines.indexOf('];', first);
    const rows = lines.slice(first + 1, last);
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.filter((line) => !/^ *'[.#]+',$/.test(line))).toEqual([]);
    const kept = lines.filter(
      (line, index) => (index < first - 1 || index > last) && !line.includes('SPOTIFY_LOGO'),
    );
    expect(modules['screen.js']).toBe(kept.join('\n'));
  });
});

describe('Settings, Simulator', () => {
  type Seen = { model: string; rows: string[][]; filled: string[][]; picture: string };

  /** What the Simulator page of each model has, from the modules in `folder(model)`. */
  function simulatorPages(files: Record<string, string>, kind: string): Seen[] {
    const folder = join(tmp, kind);
    const { length } = modelsOfSite();
    for (let index = 0; index < length; index += 1) {
      const own = join(folder, String(index));
      mkdirSync(own, { recursive: true });
      writeFileSync(join(own, 'package.json'), '{ "type": "module" }');
      for (const [name, code] of Object.entries(files)) writeFileSync(join(own, name), code);
    }
    const ran = runNode(
      `
        const { createHash } = await import('node:crypto');
        const { folder, models, isSite } = JSON.parse(process.argv[1]);
        let model;
        Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => JSON.stringify({ model }), setItem() {} } });
        Math.random = () => 0.5;
        const seen = [];
        for (const [index, name] of models.entries()) {
          model = name;
          const load = (file) => import(folder + index + '/' + file);
          const generation = await load('generation.js');
          const { createIpod, rowsOf } = await load('ipod.js');
          const { draw } = await load(generation.HAS_COLOR ? 'screen5.js' : 'screen.js');
          const ipod = createIpod();
          ipod.now = () => new Date(0);
          ipod.simulator.tilt = true; // so that the row is there
          const rows = () => rowsOf(ipod, { id: 'simulator' }).map(({ label, value }) => [label, String(value ?? '')]);
          ipod.stack.push({ id: 'simulator', selected: 0, top: 0 });
          const picture = createHash('sha256').update(new Uint8Array(draw(ipod).buffer)).digest('hex');
          const shown = rows();
          ipod.simulator.size = 'Fill Screen';
          seen.push({ model: String(generation.SHOWN), rows: shown, filled: rows(), picture });
        }
        process.stdout.write(JSON.stringify(seen));
      `,
      { folder: `${pathToFileURL(folder).href}/`, models: modelsOfSite() },
    );
    expect(ran.stderr).toBe('');
    return JSON.parse(ran.stdout);
  }

  function modelsOfSite(): (number | string)[] {
    const [, list = ''] = /export const MODELS = \[([^\]]*)\]/.exec(site('generation.js')) ?? [];
    return JSON.parse(`[${list.replaceAll("'", '"')}]`);
  }

  test('is as the site’s, with "Your Music" where Spotify was, on all 15 models', () => {
    const siteFiles = Object.fromEntries(
      readdirSync(root)
        .filter((name) => name.endsWith('.js') && !name.endsWith('.test.js'))
        .map((name) => [name, site(name)]),
    );
    // The site's own list with the one change, so that the pictures of the page can be compared too.
    const spotify = "      ...(ipod.simulator.spotify ? [link('spotify')] : []),\n";
    expect(siteFiles['ipod.js']).toContain(spotify);
    const own = simulatorPages(
      {
        ...siteFiles,
        'ipod.js': (siteFiles['ipod.js'] ?? '').replace(
          spotify,
          "      { label: 'Your Music', request: 'yourMusic' },\n",
        ),
      },
      'site',
    );
    const built = simulatorPages(modules, 'built');

    expect(new Set(own.map(({ model }) => model)).size).toBe(15);
    for (const { rows, filled } of built) {
      for (const list of [rows, filled]) {
        expect(list.map(([label]) => label)).toContain('Your Music');
        expect(list.map(([label]) => label)).not.toContain('Spotify');
      }
    }
    expect(built).toEqual(own);
  });
});
