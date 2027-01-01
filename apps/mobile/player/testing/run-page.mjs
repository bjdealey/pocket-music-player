// Runs the built player page in Node, in place of a browser: the page's scripts in their order, on as
// much of a document as they ask for. The site's modules are the ones in the page. A canvas has no
// WebGL, as on a phone without 3D graphics, unless a test asks for `graphics`: then every canvas takes
// what is asked of it, and the page keeps a list of that. It is for tests, which start it in a
// process of its own (run-node.ts): it takes over that process's globals.
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

const SCRIPTS = /<script([^>]*)>([\s\S]*?)<\/script>/g;
const IMPORTED = /(?<=\bfrom ')[^']+(?=')/g;
const BUTTONS = ['menu', 'next', 'play', 'previous', 'select'];
const realTimeout = globalThis.setTimeout;

/**
 * A context of a canvas that takes any call and puts its name in `log`. `answers` is for those whose
 * result the page reads.
 */
function recording(kind, log, answers) {
  const ignore = () => {};
  return new Proxy(
    {},
    {
      get(_, name) {
        if (typeof name !== 'string' || name === 'then') return undefined;
        if (/^[A-Z][A-Z0-9_]*$/.test(name)) return name; // a constant of WebGL
        return (...given) => {
          log.push(`${kind}.${name}`);
          // What else is made, such as a gradient or a shader, takes what is done with it.
          return name in answers ? answers[name](...given) : { addColorStop: ignore };
        };
      },
      set: () => true,
    },
  );
}

const webgl = (log) =>
  recording('webgl', log, {
    getProgramParameter: () => true,
    isContextLost: () => false,
    getExtension: () => null,
    getAttribLocation: () => 0,
  });

const recordingDrawing = (canvas, log) =>
  recording('2d', log, {
    createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    getImageData: (left, top, width, height) => ({
      data: new Uint8ClampedArray(width * height * 4),
    }),
    measureText: () => ({ width: 1 }),
    // A copy: the page goes on writing to its own.
    putImageData(image) {
      canvas.pixels = image.data.slice();
    },
  });

/** An element that takes whatever the site's script does with one. */
function element(tag = 'div', graphics = null) {
  const classes = new Set();
  const attributes = new Map();
  const found = new Map();
  let parent;
  const self = {
    tag,
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
      toggle(name, force = !classes.has(name)) {
        if (force) classes.add(name);
        else classes.delete(name);
        return force;
      },
    },
    get className() {
      return [...classes].join(' ');
    },
    set className(names) {
      classes.clear();
      names
        .split(' ')
        .filter(Boolean)
        .forEach((name) => classes.add(name));
    },
    style: {
      setProperty(name, value) {
        this[name] = String(value);
      },
      getPropertyValue(name) {
        return this[name] ?? '';
      },
    },
    dataset: {},
    textContent: '',
    title: '',
    hidden: false,
    clientWidth: 390,
    offsetHeight: 800,
    setAttribute: (name, value) => attributes.set(name, String(value)),
    getAttribute: (name) => attributes.get(name) ?? null,
    removeAttribute: (name) => attributes.delete(name),
    querySelector(selector) {
      if (!found.has(selector)) found.set(selector, element('div', graphics));
      return found.get(selector);
    },
    get parentElement() {
      return (parent ??= element('div', graphics));
    },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 700 }),
    getContext(kind) {
      if (graphics) return kind === '2d' ? recordingDrawing(self, graphics) : webgl(graphics);
      return kind === '2d' ? drawing(self) : null;
    },
    // In place of a browser's encoder: the first bytes of the type, then a hash of the pixels put.
    toDataURL(type = 'image/png') {
      const start = type === 'image/jpeg' ? [0xff, 0xd8, 0xff] : [0x89, 0x50, 0x4e, 0x47];
      const hash = createHash('sha256').update(self.pixels ?? '');
      const bytes = Buffer.concat([Buffer.from(start), hash.digest()]);
      return `data:${type};base64,${bytes.toString('base64')}`;
    },
    addEventListener() {},
    append() {},
    remove() {},
    replaceWith() {},
    cloneNode: () => element(tag, graphics),
    setPointerCapture() {},
    closest: () => null,
    matches: () => false,
    animate: () => ({}),
  };
  return self;
}

const drawing = (canvas) => ({
  createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }),
  putImageData(image) {
    canvas.pixels = image.data;
  },
  drawImage() {},
});

/**
 * Starts the page as a browser would, and returns once its own scripts have run.
 * @param {object} options
 * @param {string} options.out the built page
 * @param {unknown} [options.fromApp] what the app puts into the page. A string goes in as it is.
 * @param {string} [options.stored] what localStorage already holds as `ipod-1g`
 * @param {boolean} [options.webView] whether there is a ReactNativeWebView to send to
 * @param {boolean} [options.reducedMotion] whether the system asks for less motion
 * @param {Record<string, string>} [options.modules] other code for some of the page's modules
 * @param {boolean} [options.graphics] whether canvases have WebGL, and `page.graphics` lists the calls
 */
export async function openPage({
  out,
  fromApp,
  stored,
  webView = false,
  reducedMotion = false,
  modules: changed = {},
  graphics = false,
}) {
  let html = readFileSync(out, 'utf8');
  if (fromApp !== undefined) {
    const json = typeof fromApp === 'string' ? fromApp : JSON.stringify(fromApp);
    // Before every other script, as the app does it.
    html = html.replace(
      '<script',
      () => `<script type="application/json" id="from-app">${json}</script>\n<script`,
    );
  }
  const scripts = [...html.matchAll(SCRIPTS)].map(([, attributes = '', text = '']) => ({
    attributes,
    text,
    textContent: text,
  }));
  const byId = (id) => scripts.findIndex((script) => script.attributes.includes(`id="${id}"`));
  const modulesScript = scripts[byId('modules')];
  const modules = { ...JSON.parse(modulesScript.textContent), ...changed };
  modulesScript.textContent = JSON.stringify(modules);

  const page = {
    /** What the app was sent, as text, and whatever a test's own code adds. */
    events: [],
    warnings: [],
    reloads: 0,
    modules,
    /** With `graphics`: each call of a canvas's context, as `webgl.drawArrays` or `2d.fillRect`. */
    graphics: [],
  };
  const calls = graphics ? page.graphics : null;
  const create = (tag = 'div') => element(tag, calls);

  // A browser's parser: a script finds only what is before it, until the whole page is there.
  let parsed = 0;
  let listeners = [];
  const dispatch = (event) => {
    for (const { type, listener } of listeners) if (type === event.type) listener(event);
  };
  const listen = (type, listener, options) => {
    const entry = { type, listener };
    listeners.push(entry);
    options?.signal?.addEventListener('abort', () => {
      listeners = listeners.filter((other) => other !== entry);
    });
  };
  // What a browser would report to the window instead of ending.
  const run = (code) => {
    try {
      return code();
    } catch (error) {
      page.warnings.push(`Uncaught: ${error.message}`);
      dispatch({ type: 'error', error });
    }
  };

  let elements;
  let lists; // what querySelectorAll finds
  let main;
  const newDocument = () => {
    elements = new Map();
    const buttons = BUTTONS.map((name) => {
      const button = create('button');
      button.dataset.button = name;
      return button;
    });
    const caption = create('p');
    elements.set('.caption', caption);
    lists = new Map([
      ['[data-button]', buttons],
      ['.caption', [caption]],
    ]);
    main = create('main');
    main.replaceWith = newDocument; // a change of model starts from a new copy of the page
  };
  newDocument();
  const select = (selector) => {
    if (selector === 'main') return main;
    if (selector === 'script[data-host]') {
      return scripts.find((script) => script.attributes.includes('data-host')) ?? null;
    }
    if (!elements.has(selector)) elements.set(selector, create());
    return elements.get(selector);
  };

  const storage = new Map(stored === undefined ? [] : [['ipod-1g', stored]]);
  page.stored = () => storage.get('ipod-1g') ?? null;

  const folder = mkdtempSync(join(tmpdir(), 'player-run-'));
  const made = [];
  const globals = {
    window: globalThis,
    document: {
      title: 'Music player',
      documentElement: create('html'),
      body: create('body'),
      fullscreenElement: null,
      querySelector: select,
      querySelectorAll: (selector) => lists.get(selector) ?? [],
      createElement: create,
      getElementById: (id) => (byId(id) >= 0 && byId(id) < parsed ? scripts[byId(id)] : null),
      addEventListener: listen,
    },
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
    navigator: { maxTouchPoints: 0 },
    screen: {},
    location: {
      hostname: 'player.invalid',
      reload: () => (page.reloads += 1),
      assign() {},
    },
    innerWidth: 390,
    innerHeight: 800,
    devicePixelRatio: 2,
    scrollX: 0,
    scrollY: 0,
    matchMedia: (query) => ({ matches: reducedMotion && query.includes('reduced-motion') }),
    getComputedStyle: () => ({ filter: 'none' }),
    addEventListener: listen,
    dispatchEvent: dispatch,
    // Timers that don't keep the process alive: the player's clock goes on for as long as a test asks.
    setTimeout: (code, ms) => realTimeout(() => run(code), ms).unref(),
    requestAnimationFrame: (code) =>
      realTimeout(() => run(() => code(performance.now())), 16).unref(),
    cancelAnimationFrame: clearTimeout,
    // Node imports no blob: addresses, so files stand in for them.
    Blob: class {
      constructor(parts) {
        this.code = parts.join('');
      }
    },
    events: page.events,
    ...(graphics && { Path2D: class {} }),
    ...(webView && {
      ReactNativeWebView: { postMessage: (text) => page.events.push(text) },
    }),
  };
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { value, writable: true, configurable: true });
  }
  URL.createObjectURL = (blob) => {
    const file = join(folder, `${made.length}.mjs`);
    writeFileSync(file, blob.code);
    const address = pathToFileURL(file).href;
    made.push({ address, code: blob.code });
    return address;
  };
  console.warn = (...parts) => page.warnings.push(parts.join(' '));
  const { emitWarning } = process;
  process.emitWarning = (warning, ...rest) => {
    if (!String(warning).includes('USE_MAIN_CONTEXT_DEFAULT_LOADER')) {
      emitWarning.call(process, warning, ...rest);
    }
  };

  /** The module of this name that the run now on the page has. */
  page.module = (name) => {
    const bare = (code) => code.replace(IMPORTED, '');
    const found = made.findLast(({ code }) => bare(code) === bare(modules[name]));
    return import(found.address);
  };
  /** Waits until `check` is true, while the player's clock goes on. */
  page.until = async (check, ms = 5000) => {
    const end = Date.now() + ms;
    while (!check()) {
      if (Date.now() > end) throw new Error(`Never came: ${check}`);
      await new Promise((resolve) => realTimeout(resolve, 5));
    }
  };

  for (const [index, { attributes, text }] of scripts.entries()) {
    if (attributes.trim() !== '') continue; // data, and the text that page.js starts
    parsed = index;
    run(() =>
      vm.runInThisContext(text, {
        // The script's own address, or Node takes what it imports for the program it was started with.
        filename: pathToFileURL(join(folder, `script-${index}.js`)).href,
        importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
      }),
    );
  }
  parsed = scripts.length;
  // The page's start gives a promise for its end, which a browser does not look at.
  await Promise.all(
    listeners
      .filter(({ type }) => type === 'DOMContentLoaded')
      .map(({ listener }) => run(() => listener({ type: 'DOMContentLoaded' }))),
  );
  return page;
}
