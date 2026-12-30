/**
 * The tests of what is sent run Sentry's own code. These conditions pick its CommonJS build, which
 * Jest can load.
 *
 * @jest-environment-options {"customExportConditions": ["require", "default"]}
 */
import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import * as Sentry from '@sentry/react-native';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { reportProblem } from './report';
import { initSentry } from './sentry';

const DSN = 'https://key@example.com/1';

// Everything of Sentry's is real but `init`, so that the tests can see what it was given. Its
// intervals never end, so the clock is a fake one, which moves by itself and keeps no worker alive.
jest.mock('@sentry/react-native', () => {
  jest.useFakeTimers({ advanceTimers: true });
  return { ...jest.requireActual<typeof Sentry>('@sentry/react-native'), init: jest.fn() };
});
const real = jest.requireActual<typeof Sentry>('@sentry/react-native');

beforeEach(() => {
  jest.clearAllMocks();
});

test('starts nothing without a DSN', () => {
  initSentry({ dsn: '' });
  expect(Sentry.init).not.toHaveBeenCalled();
});

test('starts Sentry with the DSN', () => {
  initSentry({ dsn: DSN });
  expect(Sentry.init).toHaveBeenCalledWith(expect.objectContaining({ dsn: DSN }));
});

test('turns off personal data, pictures of the screen and every breadcrumb', () => {
  initSentry({ dsn: DSN });
  expect(Sentry.init).toHaveBeenCalledWith(
    expect.objectContaining({
      sendDefaultPii: false,
      attachScreenshot: false,
      attachViewHierarchy: false,
      maxBreadcrumbs: 0,
      // The native part collects its own.
      enableAutoBreadcrumbTracking: false,
      enableNetworkBreadcrumbs: false,
      enableNetworkEventBreadcrumbs: false,
    }),
  );
});

describe('what is sent', () => {
  let envelopes: unknown[] = [];
  afterEach(async () => {
    await real.close();
  });

  /** Starts Sentry's own code as initSentry asks, with a transport that keeps what it is given. */
  function start() {
    envelopes = [];
    initSentry({ dsn: DSN });
    real.init({
      ...jest.mocked(Sentry.init).mock.calls[0]?.[0],
      transport: () => ({
        send: (envelope) => {
          envelopes.push(envelope);
          return Promise.resolve({});
        },
        flush: () => Promise.resolve(true),
      }),
    });
  }

  async function sent(): Promise<string> {
    await real.flush();
    expect(envelopes.length).toBeGreaterThan(0);
    return JSON.stringify(envelopes);
  }

  test.each([
    '/…/music/My Song.mp3',
    'file:///data/user/0/com.example/cache/My%20Song.mp3',
    'content://media/external/audio/My Song',
    '/var/mobile/Containers/Data/Application/1/Library/Caches/My Song.mp3',
    '/data/user/0/com.example/files/My Song.mp3',
    '/storage/emulated/0/Download/My Song.mp3',
    'covers/My Song.jpg',
  ])('has nothing of an error about %s', async (path) => {
    start();

    real.captureException(new TypeError(`Cannot open ${path}`));

    const event = await sent();
    expect(event).not.toMatch(/My(%20| )Song/);
    expect(event).toContain('"type":"TypeError","value":"Hidden: it could name a file"');
  });

  test('has nothing of an error whose cause names a file, nor of the cause', async () => {
    start();
    const cause = new Error('No such file: /…/music/My Song.mp3');

    real.captureException(new Error('The tags of My Song could not be read', { cause }));

    expect(await sent()).not.toContain('My Song');
  });

  test('has no name from a line of a message that passes for a line of the stack', async () => {
    start();

    real.captureException(new Error('Cannot open /…/music/x.mp3\n    at My Song (/x/y.js:1:2)'));

    expect(await sent()).not.toContain('My Song');
  });

  test('has nothing of a message that names a file', async () => {
    start();

    real.captureMessage('Cannot open /…/music/My Song.mp3');

    expect(await sent()).not.toContain('My Song');
  });

  test('has nothing of what a thrown object holds', async () => {
    start();

    real.captureException({ title: 'My Song', uri: 'file:///x/My%20Song.mp3' });

    expect(await sent()).not.toMatch(/My(%20| )Song/);
  });

  test('keeps the text of an error that names no file', async () => {
    start();

    real.captureException(new TypeError('undefined is not a function'));

    expect(await sent()).toContain('"value":"undefined is not a function"');
  });

  test('has the code of a reported problem, and the kind of file', async () => {
    start();

    reportProblem({ code: 'read-failed', format: 'mp3' });

    expect(await sent()).toContain('Problem read-failed (mp3)');
  });

  test('has no line of the console, screen, request or touch', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    start();
    console.log('Playing My Song');
    for (const category of ['console', 'navigation', 'xhr', 'fetch', 'touch']) {
      real.addBreadcrumb({ category, message: 'My Song' });
    }

    real.captureException(new Error('boom'));

    const event = await sent();
    expect(event).not.toContain('My Song');
    expect(event).not.toContain('"breadcrumbs"');
  });
});

/** What the code of a file would connect with: a call that opens a connection, or a web address. */
function connections(code: string): string[] {
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node) && /^(?:fetch|XMLHttpRequest|WebSocket)$/.test(node.text)) {
      found.push(node.text);
    } else if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
      const addresses = node.text.match(/\b(?:https?|wss?|ftp):\/\/[^\s'"`]*/gi) ?? [];
      found.push(...addresses.filter((address) => address !== 'https://player.invalid/'));
    } else if (ts.isJsxText(node)) {
      found.push(...(node.text.match(/\b(?:https?|wss?|ftp):\/\/\S*/gi) ?? []));
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile('code.tsx', code, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX));
  return found;
}

test('finds what would connect to something', () => {
  const code = `
    // https://example.com/in-a-comment is not code
    void fetch('x');
    new globalThis.XMLHttpRequest();
    new WebSocket(\`wss://example.com/\${id}\`);
    const page = { baseUrl: 'https://player.invalid/', help: 'http://example.com' };
  `;

  expect(connections(code)).toEqual([
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'wss://example.com/',
    'http://example.com',
  ]);
});

test("the app's own code connects to nothing", () => {
  const folders = [__dirname, join(__dirname, '../../../packages/shared/src')];
  const files = folders.flatMap((folder) =>
    readdirSync(folder, { recursive: true, encoding: 'utf8' })
      .filter((name) => /\.[cm]?[jt]sx?$/.test(name) && !/\.test\.[jt]sx?$/.test(name))
      .map((name) => join(folder, name)),
  );

  const found = files.flatMap((file) =>
    connections(readFileSync(file, 'utf8')).map((what) => `${file}: ${what}`),
  );

  expect(files).toContain(join(__dirname, 'sentry.ts'));
  expect(files).toContain(join(__dirname, '../../../packages/shared/src/index.ts'));
  expect(found).toEqual([]);
});
