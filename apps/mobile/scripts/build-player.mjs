// @ts-check
// Makes the player page from the site's files: one HTML file with the fronts' pictures in it and the
// modules as JSON. It only reads the site. See spec/interfaces.md, "The page".
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import edits from '../player/edits.mjs';

const OURS = join(import.meta.dirname, '..', 'player');
/** The site's modules that player/ has one of its own for, by the same name. */
const REPLACED = ['afresh.js', 'sound.js', 'spotify.js'];
const VERSIONS = /\?v=[0-9a-f]+/g;
const ICON_LINKS = /[ \t]*<link rel="(?:apple-touch-)?icon"[^>]*>\r?\n?/g; // the app has its own icon
const PICTURES = /url\(([\w-]+\.webp)\)/g;
const SCRIPT = '<script type="module">';

/**
 * Makes each edit in the text of its file. The text it looks for has to be there exactly once, so
 * that a change to the site can't leave an edit undone, or done in the wrong place.
 * @param {Record<string, string>} files by name
 * @param {readonly import('../player/edits.mjs').Edit[]} list
 */
export function applyEdits(files, list) {
  for (const { file, find, put, why } of list) {
    const text = files[file];
    const at = text?.indexOf(find) ?? -1;
    if (text === undefined || at < 0 || text.indexOf(find, at + 1) >= 0) {
      const problem = at < 0 ? 'is not there' : 'is there more than once';
      throw new Error(`${file}: the text of an edit ${problem} (${why}):\n${find}`);
    }
    files[file] = text.replace(find, () => put); // as a string, `put` would have its $ read
  }
}

/** JSON that can stand in a script element: nothing in it can end the element. */
const asData = (/** @type {unknown} */ value) =>
  JSON.stringify(value).replace(
    /[<\u2028\u2029]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );

/**
 * @param {object} paths
 * @param {string} paths.root the folder of the site, which is only read
 * @param {string} paths.out the HTML file to write
 */
export default function build({ root, out }) {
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
  for (const name of REPLACED) modules[name] = readFileSync(join(OURS, name), 'utf8');

  const page = {
    'index.html': html
      .replace(ICON_LINKS, '')
      .replace(
        PICTURES,
        (_, name) => `url(data:image/webp;base64,${readFileSync(join(root, name), 'base64')})`,
      ),
  };
  const data = `<script type="application/json" id="modules">${asData(modules)}</script>\n`;
  applyEdits(page, [
    { file: 'index.html', find: SCRIPT, put: data + SCRIPT, why: 'the modules go before it' },
  ]);

  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, page['index.html']);
}
