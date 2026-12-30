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
    put: "<script type=\"module\">\n  import {} from './host.js';\n  import {} from './invented.js';",
    why: 'the app is heard, and told the invented songs, by modules of ours, made anew at each start',
  },
  {
    file: 'library.js',
    find: 'function invented() {',
    put: 'export function invented() {',
    why: 'the app is told the invented songs, also when the library shown is another',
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
  {
    file: 'index.html',
    find: 'const passed = (now - last) / 1000;',
    put: 'const passed = Math.min((now - last) / 1000, 0.25);',
    why: 'a gap is one short step: it ends no song, switches nothing off and moves no page or game',
  },
  {
    file: 'ipod.js',
    find: '  queue.wait = buffer.length ? REFILL_SECONDS : SPIN_UP_SECONDS;\n',
    put: '',
    why: 'the phone has no disk to wait for: a song starts at once',
  },
  {
    file: 'ipod.js',
    find: 'queue.seconds += seconds - waited;\n  if (queue.seconds >= nowPlaying(ipod).seconds) finishSong(ipod);',
    put: 'queue.seconds = Math.min(queue.seconds + seconds - waited, nowPlaying(ipod).seconds);',
    why: "a song's time stops at its end: the app's audio says which song comes next",
  },
  {
    file: 'ipod.js',
    find: 'if (ipod.sleepLeft && (ipod.sleepLeft -= seconds) <= 0) return powerOff(ipod);',
    put: 'if (ipod.sleepLeft) ipod.sleepLeft = Math.max(ipod.sleepLeft - seconds, 0);',
    why: "the Sleep Timer is the app's to fire: the page only counts down",
  },
];
