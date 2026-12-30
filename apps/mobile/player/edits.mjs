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
  {
    file: 'index.html',
    find: '<script type="module">',
    put: '<script type="module">\n  import {} from \'./host.js\';',
    why: 'the app is heard by a module of ours, made anew with the rest at each start',
  },
  {
    file: 'index.html',
    find: 'if (CLIENT_ID && !before) connectSpotify();',
    put: 'globalThis.host = { ipod, act, down, up, turnWheel, rotate, kept };',
    why: 'the running player is handed to the bridge, where Spotify would start',
  },
  {
    file: 'index.html',
    find: 'turnTo(before?.view.yaw ?? 0, before?.view.pitch ?? 0);\n  render();\n  paintScreen();',
    put: 'turnTo(before?.view.yaw ?? 0, before?.view.pitch ?? 0);\n  render();\n  paintScreen();\n  globalThis.page.ready();',
    why: 'the app is told that the software runs, before the model is drawn',
  },
  {
    file: 'index.html',
    find: "console.warn('3D model not shown:', error.message);",
    put: "console.warn('3D model not shown:', error.message);\n    globalThis.page.failed('graphics');",
    why: 'the app is told that there are no 3D graphics',
  },
  {
    file: 'index.html',
    find: "console.warn('Loading the page again:', error.message);\n      location.reload();",
    put: "console.warn('Loading the page again:', error.message);\n      globalThis.page.failed('script');",
    why: 'the page has no address to load again from: the app loads it',
  },
];
