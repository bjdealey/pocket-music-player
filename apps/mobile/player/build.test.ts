import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runNode } from './testing/run-node';

jest.setTimeout(30_000); // each build is a Node process of its own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const tmp = mkdtempSync(join(tmpdir(), 'player-page-'));

const BUILD = `
  const { script, root, out } = JSON.parse(process.argv[1]);
  const { default: build } = await import(script);
  build({ root, out });
`;
const build = (from: string, out: string) => runNode(BUILD, { script, root: from, out });

/** The site's own modules: every .js at the root but its tests. */
const siteModules = readdirSync(root)
  .filter((name) => name.endsWith('.js') && !name.endsWith('.test.js'))
  .sort();
const site = (name: string) => readFileSync(join(root, name), 'utf8');
const withoutVersions = (text: string) => text.replace(/\?v=[0-9a-f]+/g, '');

/** Every file at the root, by the hash of what is in it. */
const rootFiles = () =>
  Object.fromEntries(
    readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => [
        entry.name,
        createHash('sha256')
          .update(readFileSync(join(root, entry.name)))
          .digest('hex'),
      ]),
  );

let page = '';
let json = '';
let modules: Record<string, string> = {};
let before: Record<string, string> = {};
let after: Record<string, string> = {};

beforeAll(() => {
  const out = join(tmp, 'assets', 'player.html'); // its folder isn't there yet
  before = rootFiles();
  const built = build(root, out);
  after = rootFiles();
  expect(built.stderr).toBe('');
  page = readFileSync(out, 'utf8');
  json = /<script type="application\/json" id="modules">(.*?)<\/script>/s.exec(page)?.[1] ?? '';
  modules = JSON.parse(json);
});

describe('the page', () => {
  test('is built without a change to any site file', () => {
    expect(Object.keys(before)).toEqual(expect.arrayContaining(['index.html', ...siteModules]));
    expect(after).toEqual(before);
  });

  test('has no ?v= parts', () => {
    expect(site('index.html')).toMatch(/\?v=[0-9a-f]+/);
    expect(page).not.toMatch(/\?v=[0-9a-f]+/);
  });

  test('has no icon links', () => {
    expect(site('index.html')).toContain('rel="apple-touch-icon"');
    expect(page).not.toMatch(/<link\b[^>]*icon/);
  });

  test('has each picture in it as a data: address', () => {
    const wanted = [...site('index.html').matchAll(/url\(([\w-]+\.webp)\?v=[0-9a-f]+\)/g)].map(
      ([, name = '']) => readFileSync(join(root, name), 'base64'),
    );
    const got = [...page.matchAll(/url\(data:image\/webp;base64,([^)]*)\)/g)].map(
      ([, data]) => data,
    );
    expect(wanted.length).toBeGreaterThan(50);
    expect(got).toEqual(wanted);
    expect(page).not.toMatch(/url\((?!data:)[^)]*\.webp/);
  });

  test("keeps the site's script, after the modules", () => {
    const script = page.indexOf('<script type="text/plain" data-host>');
    expect(script).toBeGreaterThan(page.indexOf('id="modules"'));
  });
});

describe('the modules in the page', () => {
  test('are all of the root ones but the tests, by name, the site sound under another name, and ours', () => {
    const added = ['sound-site.js', 'bridge.js', 'host.js', 'invented.js'];
    expect(Object.keys(modules).sort()).toEqual([...siteModules, ...added].sort());
  });

  test("are the site's own, word for word, without the ?v= parts and but for the listed edits", () => {
    const replaced = ['afresh.js', 'brands.js', 'sound.js', 'spotify.js'];
    const listed = runNode(
      `
        const { list } = JSON.parse(process.argv[1]);
        process.stdout.write(JSON.stringify((await import(list)).default));
      `,
      { list: pathToFileURL(join(__dirname, 'edits.mjs')).href },
    );
    const edits: { file: string; find: string; put: string }[] = JSON.parse(listed.stdout);
    const edited = (name: string) =>
      edits
        .filter(({ file }) => file === name)
        .reduce(
          (text, { find, put }) => text.replace(find, () => put),
          withoutVersions(site(name)),
        );
    for (const name of siteModules.filter((module) => !replaced.includes(module))) {
      expect([name, modules[name]]).toEqual([name, edited(name)]);
    }
    expect(modules['sound-site.js']).toBe(withoutVersions(site('sound.js')));
  });

  test('have the edits made in them', () => {
    expect(site('brands.js')).toContain('export async function loadSongs() {}');
    expect(modules['brands.js']).not.toContain('export async function loadSongs() {}');
    expect(modules['brands.js']).toContain('return undefined; // none yet');
  });

  test('are written with no < that could end the script', () => {
    expect(json).toContain('\\u003c');
    expect(json).not.toContain('<');
  });

  test('import only modules that are in the page', () => {
    for (const code of Object.values(modules)) {
      for (const [name] of code.matchAll(/(?<=\bfrom ')\.\/[^']+(?=')/g)) {
        expect(Object.keys(modules)).toContain(name.slice(2));
      }
    }
  });

  test("replace four of the site's by silent ones with the same exports", () => {
    const folder = join(tmp, 'modules');
    mkdirSync(folder);
    writeFileSync(join(folder, 'package.json'), '{ "type": "module" }');
    for (const [name, code] of Object.entries(modules)) writeFileSync(join(folder, name), code);
    const loaded = runNode(
      `
        const { site, built } = JSON.parse(process.argv[1]);
        Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null, setItem() {} } });
        const names = ['afresh.js', 'brands.js', 'sound.js', 'spotify.js'];
        const load = (folder, name) => import(new URL(name, folder));
        const exportsOf = async (folder) =>
          Object.fromEntries(await Promise.all(names.map(async (name) => [name, Object.keys(await load(folder, name)).sort()])));
        const [brands, sound, siteSound, spotify, library] = await Promise.all(
          [[built, 'brands.js'], [built, 'sound.js'], [site, 'sound.js'], [built, 'spotify.js'], [built, 'library.js']].map(([folder, name]) => load(folder, name)),
        );
        const player = sound.createSound();
        player.changeCase(1);
        player.unlock();
        player.touch('hold', true);
        const song = { artist: 'Quiet Junction', title: 'Departures' };
        const tune = sound.tuneOf(song);
        console.log(JSON.stringify({
          site: await exportsOf(site),
          built: await exportsOf(built),
          ownSongs: (await brands.loadSongs()) ?? null,
          songs: library.library.songs.length,
          waits: player.update({ song, seconds: 0, audible: true, volume: 50, clicks: 1 }),
          tune: [tune, sound.notesAt(tune, 0)],
          siteTune: [siteSound.tuneOf(song), siteSound.notesAt(siteSound.tuneOf(song), 0)],
          clientId: spotify.CLIENT_ID,
          connected: await spotify.resume(),
        }));
      `,
      { site: `${pathToFileURL(root).href}/`, built: `${pathToFileURL(folder).href}/` },
    );
    expect(loaded.stderr).toBe('');
    const found = JSON.parse(loaded.stdout);
    expect(found.built).toEqual(found.site);
    expect(found.ownSongs).toBeNull();
    expect(found.songs).toBeGreaterThan(0); // the invented ones
    expect(found.waits).toBe(false);
    expect(found.tune).toEqual(found.siteTune);
    expect(found.clientId).toBe('');
    expect(found.connected).toBe(false);
    for (const name of ['afresh.js', 'sound.js', 'spotify.js']) {
      expect(modules[name]).not.toMatch(/https?:|\bfetch\(|AudioContext|new Audio/);
    }
  });
});

describe('the edits', () => {
  const find = 'export async function loadSongs() {}';

  /** A copy of what the page is made from, to change without touching the site. */
  function copyOfSite(name: string) {
    const folder = join(tmp, name);
    mkdirSync(folder);
    for (const file of readdirSync(root)) {
      if (/\.(html|js|webp)$/.test(file)) copyFileSync(join(root, file), join(folder, file));
    }
    return folder;
  }

  test('build a copy of the site as it is', () => {
    const out = join(tmp, 'copy.html');
    expect(build(copyOfSite('same'), out).stderr).toBe('');
    expect(readFileSync(out, 'utf8')).toBe(page);
  });

  test.each([
    ['is not there', 'gone', (text: string) => text.replace(find, '')],
    ['is there more than once', 'twice', (text: string) => `${text}${find}\n`],
  ])("stop the build when an edit's text %s", (problem, name, change) => {
    const folder = copyOfSite(name);
    writeFileSync(join(folder, 'brands.js'), change(site('brands.js')));
    const out = join(tmp, `${name}.html`);
    const built = build(folder, out);
    expect(built.status).not.toBe(0);
    expect(built.stderr).toContain(`brands.js: the text of an edit ${problem}`);
    expect(built.stderr).toContain(find);
    expect(existsSync(out)).toBe(false);
  });

  const APPLY = `
    const { script, files, edits } = JSON.parse(process.argv[1]);
    const { applyEdits } = await import(script);
    applyEdits(files, edits);
    console.log(JSON.stringify(files));
  `;

  test('put in what they put word for word, $ and all', () => {
    const put = "`$${a}` $$ $& $' $` $1";
    const applied = runNode(APPLY, {
      script,
      files: { 'a.js': 'one two three' },
      edits: [{ file: 'a.js', find: 'two', put, why: 'a test' }],
    });
    expect(JSON.parse(applied.stdout)['a.js']).toBe(`one ${put} three`);
  });

  test('stop the build at an edit of a file that the page does not have', () => {
    const applied = runNode(APPLY, {
      script,
      files: {},
      edits: [{ file: 'ipdo.js', find: 'two', put: '2', why: 'a test' }],
    });
    expect(applied.status).not.toBe(0);
    expect(applied.stderr).toContain('ipdo.js: the text of an edit is not there (a test)');
    expect(applied.stderr).toContain('two');
  });
});
