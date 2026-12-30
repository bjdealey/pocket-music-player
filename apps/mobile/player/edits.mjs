// @ts-check
// The changes made to the site's code while the page is built. The site's files stay as they are.
// `find` has to be in its file exactly once, or the build stops and names it. Write `find` as the
// text is without the ?v= parts.

/**
 * @typedef {object} Edit
 * @property {string} file a file of the site's root: index.html or a module
 * @property {string} find
 * @property {string} put
 * @property {string} why
 */

/** @type {readonly Edit[]} */
export default [
  {
    file: 'brands.js',
    find: 'export async function loadSongs() {}',
    // Silent for now: with no songs from here, library.js uses the invented ones.
    put: 'export async function loadSongs() {\n  return undefined; // none yet\n}',
    why: 'the library will come from the app here',
  },
  {
    file: 'index.html',
    find: "document.querySelector('script[type=module]')",
    put: "document.querySelector('script[data-host]')",
    why: "a model change starts the site's script from the text in the page",
  },
];
