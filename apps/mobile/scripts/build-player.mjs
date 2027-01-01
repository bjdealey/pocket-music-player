// @ts-check
// Makes the player page from the site's files: one HTML file with the fronts' pictures in it, the
// modules as JSON, page.js to start them and a content policy that lets nothing be loaded from a
// network. It only reads the site. See spec/interfaces.md, "The page".
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join } from 'node:path';
import edits from '../player/edits.mjs';

const OURS = join(import.meta.dirname, '..', 'player');
const SITE = join(import.meta.dirname, '..', '..', '..');
/** The messages between the page and the app, and their checks: the app's own file. */
const BRIDGE = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'packages',
  'shared',
  'src',
  'bridge.ts',
);
/** Where the app takes the page from. git ignores it. */
const PAGE = join(import.meta.dirname, '..', 'assets', 'player.html');
/**
 * The modules that player/ has: one of its own for some of the site's, by the same name, and those
 * that the site hasn't got.
 */
const OWN = [
  'afresh.js',
  'asks.js',
  'controls.js',
  'drawn.js',
  'following.js',
  'host.js',
  'invented.js',
  'own-covers.js',
  'own-songs.js',
  'phone.js',
  'playing.js',
  'saved.js',
  'sound.js',
  'spotify.js',
  'still.js',
  'syncing.js',
];
const VERSIONS = /\?v=[0-9a-f]+/g;
const ICON_LINKS = /[ \t]*<link rel="(?:apple-touch-)?icon"[^>]*>\r?\n?/g; // the app has its own icon
const PICTURES = /url\(([\w-]+\.webp)\)/g;
const SCRIPT = '<script type="module">';
const FIRST_SCRIPT = '<script>'; // the site's, in the head
const SCRIPTS = /<script([^>]*)>([\s\S]*?)<\/script>/g;

/**
 * Makes each edit in the text of its file. The text it looks for has to be there exactly once, so
 * that a change to the site can't leave an edit undone, or done in the wrong place. With `to`, all
 * from there to the first `to` after it is replaced, both included.
 * @param {Record<string, string>} files by name
 * @param {readonly import('../player/edits.mjs').Edit[]} list
 */
export function applyEdits(files, list) {
  for (const { file, find, to, put, why } of list) {
    const text = files[file];
    const at = text?.indexOf(find) ?? -1;
    if (text === undefined || at < 0 || text.indexOf(find, at + 1) >= 0) {
      const problem = at < 0 ? 'is not there' : 'is there more than once';
      throw new Error(`${file}: the text of an edit ${problem} (${why}):\n${find}`);
    }
    let end = at + find.length;
    if (to !== undefined) {
      const last = text.indexOf(to, end);
      if (last < 0) throw new Error(`${file}: the end of an edit is not there (${why}):\n${to}`);
      end = last + to.length;
    }
    files[file] = text.slice(0, at) + put + text.slice(end);
  }
}

/** JSON that can stand in a script element: nothing in it can end the element. */
const asData = (/** @type {unknown} */ value) =>
  JSON.stringify(value).replace(
    /[<\u2028\u2029]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );

/**
 * Nothing from anywhere, but blob: modules, the page's own inline scripts by their hashes, inline
 * styles, and pictures in the page.
 * @param {string} html the page with all its scripts in it
 */
function policyFor(html) {
  const hashes = [...html.matchAll(SCRIPTS)]
    // A browser runs a script with no type and a module. Any other type is only text.
    .filter(([, attributes = '']) => !/\btype="(?!module")/.test(attributes))
    .map(([, , code = '']) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);
  return [
    "default-src 'none'",
    `script-src blob: ${hashes.join(' ')}`,
    "style-src 'unsafe-inline'",
    'img-src data: blob:',
  ].join('; ');
}

/** TypeScript as a browser can run it. */
function withoutTypes(/** @type {string} */ code) {
  // Node 22 calls this experimental, and would say so on stderr at each build.
  const { emitWarning } = process;
  process.emitWarning = () => {};
  try {
    return stripTypeScriptTypes(code);
  } finally {
    process.emitWarning = emitWarning;
  }
}

/**
 * Jest runs this as its globalSetup, and gives it its own settings, which have neither path.
 * @param {object} [paths]
 * @param {string} [paths.root] the folder of the site, which is only read
 * @param {string} [paths.out] the HTML file to write
 */
export default function build({ root = SITE, out = PAGE } = {}) {
  const read = (/** @type {string} */ name) =>
    readFileSync(join(root, name), 'utf8').replace(VERSIONS, '');
  const names = readdirSync(root)
    .filter((name) => name.endsWith('.js') && !name.endsWith('.test.js'))
    .sort();
  const files = Object.fromEntries(['index.html', ...names].map((name) => [name, read(name)]));
  applyEdits(files, edits);

  const { 'index.html': html = '', ...modules } = files;
  // The site's sound stays in the page under another name: ours takes the tunes' notes from it.
  modules['sound-site.js'] = modules['sound.js'] ?? '';
  for (const name of OWN) modules[name] = readFileSync(join(OURS, name), 'utf8');
  modules['bridge.js'] = withoutTypes(readFileSync(BRIDGE, 'utf8'));

  const page = {
    'index.html': html
      .replace(ICON_LINKS, '')
      .replace(
        PICTURES,
        (_, name) => `url(data:image/webp;base64,${readFileSync(join(root, name), 'base64')})`,
      ),
  };
  const data = `<script type="application/json" id="modules">${asData(modules)}</script>\n`;
  const loader = readFileSync(join(OURS, 'page.js'), 'utf8');
  applyEdits(page, [
    {
      file: 'index.html',
      find: SCRIPT,
      put: `${data}<script type="text/plain" data-host>`,
      why: "the modules go before the site's script, which stays text for page.js to start",
    },
    {
      file: 'index.html',
      find: FIRST_SCRIPT,
      put: `${FIRST_SCRIPT}\n${loader}</script>\n${FIRST_SCRIPT}`,
      why: "page.js puts the app's settings in place before the site's first script reads them",
    },
  ]);
  const policy = policyFor(page['index.html']);
  applyEdits(page, [
    {
      file: 'index.html',
      find: '<head>',
      put: `<head>\n<meta http-equiv="Content-Security-Policy" content="${policy}">`,
      why: 'the policy has to be the first tag, to hold for all that follows',
    },
  ]);

  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, page['index.html']);
}
