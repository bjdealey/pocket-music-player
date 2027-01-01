import { beforeAll, describe, expect, jest, test } from '@jest/globals';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runNode } from './testing/run-node';

jest.setTimeout(30_000); // the build and each start of the page are Node processes of their own

const root = join(__dirname, '..', '..', '..');
const script = pathToFileURL(join(__dirname, '..', 'scripts', 'build-player.mjs')).href;
const tmp = mkdtempSync(join(tmpdir(), 'player-start-'));
const out = join(tmp, 'player.html');

let page = '';
let modules: Record<string, string> = {};
let host = '';
let loader = '';
/** The scripts that a browser runs by itself and that are no modules, in their order. */
let classic: string[] = [];

/** Every script element of the page, as a browser ends them: at the first closing tag. */
const scripts = () =>
  [...page.matchAll(/<script([^>]*)>(.*?)<\/script>/gs)].map(([, attributes = '', text = '']) => ({
    attributes: attributes.trim(),
    text,
  }));
/** The page's HTML without what is in its scripts and style sheets. */
const markup = () => page.replace(/(<(script|style)\b[^>]*>).*?(<\/\2>)/gs, '$1$3');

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
  page = readFileSync(out, 'utf8');
  const all = scripts();
  const textOf = (attributes: string) =>
    all.find((found) => found.attributes === attributes)?.text ?? '';
  modules = JSON.parse(textOf('type="application/json" id="modules"') || '{}');
  host = textOf('type="text/plain" data-host');
  classic = all.filter(({ attributes }) => attributes === '').map(({ text }) => text);
  [loader = ''] = classic;
});

describe('the built page', () => {
  test('is at most 7 MB', () => {
    expect(statSync(out).size).toBeLessThanOrEqual(7_000_000);
  });

  test('has no http or https address', () => {
    expect(page.match(/https?:[^\s'"`)<]*/gi)).toBeNull();
  });

  // Its address is https://player.invalid/, so a name of a file would be an https address too.
  test('names no file to load', () => {
    expect(markup()).not.toMatch(/\s(src|srcset|href|action|poster|data)\s*=|<(link|base)\b/i);
    const styles = [...page.matchAll(/<style\b[^>]*>(.*?)<\/style>/gs)].map(([, css]) => css);
    expect(styles.length).toBeGreaterThan(0);
    expect(styles.join('')).not.toMatch(/url\((?!data:)|@import/);
  });

  test("has the content policy as the head's first tag, with a hash for each inline script", () => {
    // What a browser would run: not the data, and not the text that page.js starts.
    const inline = scripts().filter(
      ({ attributes }) => attributes === '' || attributes === 'type="module"',
    );
    expect(inline).toHaveLength(2); // the head's, and page.js
    const hashes = inline.map(
      ({ text }) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`,
    );
    const policy = /<head>\s*<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(
      page,
    )?.[1];
    expect(policy?.split('; ')).toEqual([
      "default-src 'none'",
      `script-src blob: ${hashes.join(' ')}`,
      "style-src 'unsafe-inline'",
      'img-src data: blob:',
    ]);
  });

  test('has no script in an attribute, which the policy would not run', () => {
    expect(markup()).not.toMatch(/\son[a-z]+\s*=|javascript:/i);
  });
});

describe("the site's script in the page", () => {
  test('is text that no browser runs by itself, after the modules', () => {
    const [, site = ''] =
      /<script type="module">(.*?)<\/script>/s.exec(
        readFileSync(join(root, 'index.html'), 'utf8'),
      ) ?? [];
    const unchanged = site
      .replace(/\?v=[0-9a-f]+/g, '')
      .replace(', spotify: null, spotifyPressed: null', '') // an edit takes it out
      .split('\n')
      .slice(0, 30);
    expect(host).toContain(unchanged.join('\n'));
    expect(page.indexOf('data-host>')).toBeGreaterThan(page.indexOf('id="modules"'));
  });

  test('is started again from the text in the page when the model changes', () => {
    expect(host).toContain("document.querySelector('script[data-host]').textContent");
    expect(host).not.toContain('script[type=module]');
  });

  test('imports only modules that are in the page', () => {
    const names = [...host.matchAll(/(?<=\bfrom ')\.\/[^']+(?=')/g)].map(([name]) => name.slice(2));
    expect(names.length).toBeGreaterThan(10);
    expect(Object.keys(modules)).toEqual(expect.arrayContaining(names));
  });

  test("is started by page.js, which is in the page word for word, before the site's first script", () => {
    expect(loader).toBe(`\n${readFileSync(join(__dirname, 'page.js'), 'utf8')}`);
    expect(classic).toHaveLength(2);
    expect(readFileSync(join(root, 'index.html'), 'utf8')).toContain(
      `<script>${classic[1]}</script>`,
    );
  });
});

/**
 * Starts the page's script as a browser would: with the page's own page.js, in a process of its own
 * that has only as much of a document as page.js asks for. Then runs `after`, and returns what it
 * prints. Node imports no blob: addresses, so data: ones, no two alike, stand in for them.
 */
function start(
  page: { modules: Record<string, string>; host: string },
  after: string,
  { oldSystem = false } = {},
) {
  // In a file: the site's modules are too long for a command line.
  const input = join(tmp, 'start.json');
  writeFileSync(input, JSON.stringify({ loader, ...page, oldSystem }));
  const started = runNode(
    `
      const { readFileSync } = await import('node:fs');
      const { input } = JSON.parse(process.argv[1]);
      const { loader, modules, host, oldSystem } = JSON.parse(readFileSync(input, 'utf8'));
      const address = (code) => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
      let made = 0;
      globalThis.Blob = class { constructor(parts) { this.code = parts.join(''); } };
      URL.createObjectURL = (blob) => address(blob.code + '\\n//' + ++made);
      let parsed;
      globalThis.document = {
        getElementById: (id) => (id === 'modules' ? { textContent: JSON.stringify(modules) } : null),
        querySelector: (selector) => (selector === 'script[data-host]' ? { textContent: host } : null),
        addEventListener: (type, listener) => { parsed = listener; },
      };
      globalThis.addEventListener = () => {};
      Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => null, setItem() {} } });
      if (oldSystem) delete Map.groupBy;
      globalThis.ran = [];
      await import(address(loader));
      await parsed(); // as when the whole page is there
      ${after}
    `,
    { input },
  );
  expect(started.stderr).toBe('');
  return JSON.parse(started.stdout);
}

describe('page.js', () => {
  const shared = {
    modules: {
      'shared.js': "globalThis.ran.push('shared'); export const thing = {};",
      'a.js': "import { thing } from './shared.js';\nexport const a = thing;",
      'b.js': "import { thing } from './shared.js';\nexport const b = thing;",
    },
    host: [
      "import { a } from './a.js';",
      "import { b } from './b.js';",
      "globalThis.ran.push(a === b ? 'one' : 'two');",
    ].join('\n'),
  };

  test('runs each module once in a start', () => {
    expect(start(shared, 'console.log(JSON.stringify(globalThis.ran));')).toEqual([
      'shared',
      'one',
    ]);
  });

  test("makes every module anew for a model change, through the page's afresh.js", () => {
    const ran = start(
      shared,
      `
        const { loadAfresh } = await import(address(${JSON.stringify(modules['afresh.js'])}));
        await import(await loadAfresh(host));
        console.log(JSON.stringify(globalThis.ran));
      `,
    );
    expect(ran).toEqual(['shared', 'one', 'shared', 'one']);
  });

  const grouping = {
    modules: {},
    host: `
      const groups = Map.groupBy(new Set([1, 2, 3, 4, 5]), (number, index) => [number % 2, index < 9].join());
      globalThis.groups = [...groups];
      globalThis.own = String(Map.groupBy).includes('[native code]');
    `,
  };
  const GROUPS = 'console.log(JSON.stringify({ groups: globalThis.groups, own: globalThis.own }));';

  test('adds Map.groupBy where it is missing, before the modules run', () => {
    expect(start(grouping, GROUPS, { oldSystem: true })).toEqual({
      groups: [
        ['1,true', [1, 3, 5]],
        ['0,true', [2, 4]],
      ],
      own: false,
    });
  });

  test("keeps the browser's own Map.groupBy", () => {
    expect(start(grouping, GROUPS).own).toBe(true);
  });

  test("groups the site's songs on a system without Map.groupBy as on one with it", () => {
    const library = {
      modules,
      host: "import { library } from './library.js';\nglobalThis.library = library;",
    };
    const print = 'console.log(JSON.stringify(globalThis.library));';
    const got = start(library, print, { oldSystem: true });
    expect(got.artists.length).toBeGreaterThan(0);
    expect(got).toEqual(start(library, print));
  });
});

describe('assets/player.html', () => {
  const mobile = join(__dirname, '..');
  const made = () => readFileSync(join(mobile, 'assets', 'player.html'), 'utf8');

  // Jest's globalSetup, which is the script's default export, has made it before this test.
  test('is made where the app takes it from, when Jest starts', () => {
    expect(made()).toBe(page);
  });

  test.each(['postinstall', 'player:build'])('is made by %s', (name) => {
    const { scripts } = JSON.parse(readFileSync(join(mobile, 'package.json'), 'utf8'));
    const longAgo = new Date(0);
    utimesSync(join(mobile, 'assets', 'player.html'), longAgo, longAgo);
    const run = spawnSync(scripts[name], { cwd: mobile, shell: true, encoding: 'utf8' });
    expect(run.stderr).toBe('');
    expect(statSync(join(mobile, 'assets', 'player.html')).mtime).not.toEqual(longAgo);
    expect(made()).toBe(page);
  });
});
