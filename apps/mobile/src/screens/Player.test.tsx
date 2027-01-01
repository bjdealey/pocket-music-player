import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { FromApp, SongId } from '@pocket-music-player/shared';
import * as Sentry from '@sentry/react-native';
import { act, fireEvent, isHiddenFromAccessibility, screen } from '@testing-library/react-native';
import { setStringAsync } from 'expo-clipboard';
import { renderRouter } from 'expo-router/testing-library';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AccessibilityInfo,
  AppState,
  type AppStateStatus,
  BackHandler,
  Linking,
  Platform,
  useColorScheme,
} from 'react-native';
import type { WebViewProps } from 'react-native-webview';
import { readPage, withData } from '../page/boot';
import { hearScript } from '../page/json';
import { contrast } from './contrast';
import { Player } from './Player';

jest.mock('../page/boot', () => ({
  ...jest.requireActual<typeof import('../page/boot')>('../page/boot'),
  readPage: jest.fn(),
}));
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  wrap: jest.fn((root) => root),
  setTag: jest.fn(),
  captureMessage: jest.fn(),
}));
jest.mock('../factory/report', () => ({ startReport: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

/** The app's music, which lives outside the screen. Its own tests are in page/controller.test.ts. */
const mockConnect = jest.fn<(run: (script: string) => void) => () => void>();
const mockDisconnect = jest.fn();
const mockHear = jest.fn();
const mockFromApp = jest.fn<() => Promise<FromApp>>();
const mockSwitches = { feel: true, buttons: false };
jest.mock('../page/controller', () => ({
  controller: {
    fromApp: () => mockFromApp(),
    connect: (run: (script: string) => void) => mockConnect(run),
    hear: (message: unknown) => mockHear(message),
    // "Your music", which some tests here open, reads them too.
    switches: { subscribe: () => () => {}, get: () => mockSwitches, load: () => {} },
    showsButtons: () => false,
  },
}));
/** The phone's sensors, which have their own tests in page/sensors.test.ts. */
const mockSensors = { hear: jest.fn(), stop: jest.fn() };
const mockCreateSensors = jest.fn<(run: (script: string) => void) => typeof mockSensors>();
jest.mock('../page/sensors', () => ({
  createSensors: (run: (script: string) => void) => mockCreateSensors(run),
}));
/** The props of the web view as the screen last rendered it. */
const mockWebView = jest.fn<(props: WebViewProps) => void>();
/** What the screen has the web view run. */
const mockInject = jest.fn<(script: string) => void>();
// The real one needs the phone's native part.
jest.mock('react-native-webview', () => ({
  WebView: (props: WebViewProps & { ref?: import('react').Ref<unknown> }) => {
    mockWebView(props);
    const { createElement: element, useImperativeHandle } =
      jest.requireActual<typeof import('react')>('react');
    const { View } = jest.requireActual<typeof import('react-native')>('react-native');
    useImperativeHandle(props.ref, () => ({ injectJavaScript: mockInject }));
    return element(View, { testID: 'web-view' });
  },
}));

const PAGE = '<!doctype html><title>the player page</title><script></script>';
const FROM_APP: FromApp = {
  library: { own: false, songs: [], recent: [], available: '12.3 GB' },
  site: null,
  saved: null,
  place: null,
  now: null,
};
const BASE_URL = 'https://player.invalid/';

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(readPage).mockResolvedValue(PAGE);
  jest.mocked(useColorScheme).mockReturnValue('light');
  mockConnect.mockReturnValue(mockDisconnect);
  mockFromApp.mockResolvedValue(FROM_APP);
  mockCreateSensors.mockReturnValue(mockSensors);
  jest.mocked(setStringAsync).mockResolvedValue(true);
});

/** The screen as the one route of a router, which it asks of as it does in the app. */
const show = () => renderRouter({ index: Player });

function webView(): WebViewProps {
  const props = mockWebView.mock.lastCall?.[0];
  if (!props) throw new Error('no web view was rendered');
  return props;
}

/** The page sends a message, as `window.ReactNativeWebView.postMessage` does. */
async function post(data: string) {
  await act(() => {
    webView().onMessage?.({ nativeEvent: { data } } as never);
  });
}

const message = (type: string, more: object = {}) => JSON.stringify({ v: 1, type, ...more });

const flat = (style: unknown): Record<string, unknown> =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

describe('the page', () => {
  test('is in a web view, from its text, with a base address of its own', async () => {
    await show();
    expect(webView().source).toEqual({ html: withData(PAGE, FROM_APP), baseUrl: BASE_URL });
    expect(screen.getByTestId('player')).toContainElement(
      screen.getByTestId('web-view', { includeHiddenElements: true }),
    );
  });

  test('starts with what the app gives it, the library among it', async () => {
    await show();
    const { html } = webView().source as { html: string };
    const data = /<script type="application\/json" id="from-app">(.*)<\/script>/.exec(html);
    expect(JSON.parse(data?.[1] ?? '')).toEqual(FROM_APP);
  });

  test('has no web view before the library is read', async () => {
    mockFromApp.mockReturnValue(new Promise(() => {}));
    await show();
    expect(mockWebView).not.toHaveBeenCalled();
  });

  test('has no web view before the text is read', async () => {
    jest.mocked(readPage).mockReturnValue(new Promise(() => {}));
    await show();
    expect(screen.getByTestId('player')).toBeTruthy();
    expect(mockWebView).not.toHaveBeenCalled();
  });

  test('a page that can’t be read is reported by a code, without the error', async () => {
    jest.mocked(readPage).mockRejectedValue(new Error('file:///music/A Song.mp3'));
    await show();
    // Read and tried again, and given up: none of it with the error's text.
    expect(jest.mocked(Sentry.captureMessage).mock.calls.map(([text]) => text)).toEqual([
      'Problem read-failed (other)',
      'Page failed (lost)',
      'Page failed (gave-up)',
    ]);
    expect(mockWebView).not.toHaveBeenCalled();
  });

  test('a phone that can’t tell of a screen reader is reported, and gets no buttons', async () => {
    jest
      .mocked(AccessibilityInfo.isScreenReaderEnabled)
      .mockRejectedValueOnce(new Error('file:///music/A Song.mp3'));
    await show();
    expect(jest.mocked(Sentry.captureMessage).mock.calls.map(([text]) => text)).toEqual([
      'Problem accessibility-failed (other)',
    ]);
    expect(screen.queryByTestId('buttons')).toBeNull();
  });
});

describe('the screen', () => {
  test('is inside the safe area', async () => {
    await show();
    expect(screen.getByTestId('player').type).toBe('RNCSafeAreaView');
  });

  test.each([
    ['light', 0],
    ['dark', 1],
  ] as const)('has the page’s background in %s mode', async (scheme, which) => {
    const site = readFileSync(join(__dirname, '..', '..', '..', '..', 'index.html'), 'utf8');
    const colors = /body \{[^}]*background: light-dark\((#\w+), (#\w+)\)/.exec(site)?.slice(1);
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await show();
    expect(colors?.[which]).toBeTruthy();
    expect(flat(screen.getByTestId('player').props.style).backgroundColor).toBe(colors?.[which]);
    // Until the page has drawn, the screen's color shows through the web view.
    expect(flat(webView().style).backgroundColor).toBe('transparent');
  });

  test('keeps the web view from screen readers, and nothing else', async () => {
    await show();
    await post(message('ready'));
    const view = screen.getByTestId('web-view', { includeHiddenElements: true });
    expect(isHiddenFromAccessibility(view)).toBe(true);
    // That is true with either system's prop alone, and the web view needs both: iOS's and Android's.
    expect(view.parent?.props).toMatchObject({
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
    });
    expect(isHiddenFromAccessibility(screen.getByTestId('player'))).toBe(false);
    expect(isHiddenFromAccessibility(screen.getByTestId('player-ready'))).toBe(false);
  });

  test('the route / has it, without a header', async () => {
    await renderRouter(join(__dirname, '..', 'app'));
    expect(screen.getByTestId('player')).toBeTruthy();
    const headers = screen.container.queryAll(({ type }) => type === 'RNSScreenStackHeaderConfig');
    expect(headers.map(({ props }) => props.hidden)).toEqual([true]);
  });
});

describe('"Your music"', () => {
  const button = () => screen.getByRole('button', { name: 'Your music' });

  test('is a button below the player', async () => {
    await show();
    await post(message('ready'));
    const [player, below] = screen.getByTestId('player').children;
    expect(player).toContainElement(
      screen.getByTestId('web-view', { includeHiddenElements: true }),
    );
    expect(below).toBe(button());
    expect(button()).toBe(screen.getByTestId('open-music'));
    expect(isHiddenFromAccessibility(button())).toBe(false);
  });

  test('is 48 high, and its text can grow', async () => {
    await show();
    expect(flat(button().props.style).minHeight).toBeGreaterThanOrEqual(48);
    expect(flat(button().props.style).height).toBeUndefined();
    expect(screen.getByText('Your music').props.numberOfLines).toBeUndefined();
  });

  test.each(['light', 'dark'] as const)('stands out in %s mode', async (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await show();
    const { color } = flat(screen.getByText('Your music').props.style);
    const behind = flat(button().props.style).backgroundColor;
    expect(contrast(color, behind)).toBeGreaterThanOrEqual(4.5);
  });

  test('opens the route /music, and the screen leads back to the player', async () => {
    const router = await renderRouter(join(__dirname, '..', 'app'));
    await fireEvent.press(button());
    expect(router.getPathname()).toBe('/music');
    expect(screen.getByTestId('music')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to player' }));
    expect(router.getPathname()).toBe('/');
    expect(screen.queryByTestId('music')).toBeNull();
    expect(screen.getByTestId('player')).toBeTruthy();
  });

  test('the route /music, opened by itself, leads to the player too', async () => {
    const router = await renderRouter(join(__dirname, '..', 'app'), { initialUrl: '/music' });
    await fireEvent.press(screen.getByRole('button', { name: 'Back to player' }));
    expect(router.getPathname()).toBe('/');
    expect(screen.getByTestId('player')).toBeTruthy();
  });
});

describe('Fill Screen', () => {
  const size = (full: boolean) => post(message('size', { full }));
  const button = () => screen.queryByTestId('open-music');
  const edges = () => screen.getByTestId('player').props.edges as Record<string, string>;
  const all = (mode: string) => ({ top: mode, right: mode, bottom: mode, left: mode });
  /** What each screen of the stack, the one in front last, asks of the status bar. */
  const statusBars = () =>
    screen.container
      .queryAll(({ type }) => type === 'RNSScreen')
      .map(({ props }) => ({
        hidden: props.statusBarHidden ?? false,
        style: props.statusBarStyle,
      }));
  const hidden = () => statusBars().map((bar) => bar.hidden);
  // The app's own routes, whose stack the system asks about the status bar.
  const app = () => renderRouter(join(__dirname, '..', 'app'));

  test('is not there until the page says so', async () => {
    await app();
    await post(message('ready'));
    expect(button()).toBeTruthy();
    expect(hidden()).toEqual([false]);
    expect(edges()).toEqual(all('additive'));
  });

  test('hides the app’s bar and the status bar, and gives the player the whole screen', async () => {
    await app();
    await size(true);
    expect(button()).toBeNull();
    expect(hidden()).toEqual([true]);
    expect(edges()).toEqual(all('off'));
    expect(screen.getByTestId('web-view', { includeHiddenElements: true })).toBeTruthy();
  });

  test('at any other size nothing covers the model', async () => {
    await app();
    await size(true);
    await size(false);
    expect(button()).toBeTruthy();
    expect(hidden()).toEqual([false]);
    expect(edges()).toEqual(all('additive'));
    // The button is below the web view, not over it.
    const [player, below] = screen.getByTestId('player').children;
    expect(player).toContainElement(
      screen.getByTestId('web-view', { includeHiddenElements: true }),
    );
    expect(below).toBe(button());
  });

  test('keeps the page as it is: its web view is not made again', async () => {
    await app();
    const view = screen.getByTestId('web-view', { includeHiddenElements: true });
    await size(true);
    await size(false);
    expect(screen.getByTestId('web-view', { includeHiddenElements: true })).toBe(view);
  });

  test('leaves the status bar to "Your music" while that is in front', async () => {
    const router = await app();
    await size(true);
    expect(hidden()).toEqual([true]);
    await post(message('yourMusic'));
    expect(router.getPathname()).toBe('/music');
    // The system asks the screen in front.
    expect(hidden()).toEqual([true, false]);
    await fireEvent.press(screen.getByRole('button', { name: 'Back to player' }));
    expect(router.getPathname()).toBe('/');
    expect(hidden()).toEqual([true]);
  });

  // With any screen's status bar set, Android gives a screen that says no style white icons.
  test.each([
    ['light', 'dark'],
    ['dark', 'light'],
  ] as const)('in %s mode every screen has %s icons on it', async (scheme, style) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await app();
    await post(message('yourMusic'));
    expect(statusBars().map((bar) => bar.style)).toEqual([style, style]);
  });
});

describe('the player’s row "Your Music"', () => {
  test('opens "Your music", once however often it is chosen', async () => {
    const router = await renderRouter(join(__dirname, '..', 'app'));
    await post(message('yourMusic'));
    await post(message('yourMusic'));
    expect(router.getPathname()).toBe('/music');
    expect(screen.getByTestId('music')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to player' }));
    expect(router.getPathname()).toBe('/');
    expect(screen.queryByTestId('music')).toBeNull();
  });
});

// GitHub's emulator, without a graphics chip, can take over 10 s to draw a frame that has the web
// view, and Android then closes the app (#156).
describe('"Your music" in front of the player', () => {
  const environment = process.env.EXPO_PUBLIC_ENVIRONMENT;

  afterEach(() => {
    jest.restoreAllMocks();
    if (environment === undefined) delete process.env.EXPO_PUBLIC_ENVIRONMENT;
    else process.env.EXPO_PUBLIC_ENVIRONMENT = environment;
  });

  async function appOn(os: 'android' | 'ios', name: string) {
    jest.replaceProperty(Platform, 'OS', os);
    process.env.EXPO_PUBLIC_ENVIRONMENT = name;
    const router = await renderRouter(join(__dirname, '..', 'app'));
    await post(message('ready'));
    return router;
  }

  /** What holds the web view. */
  const model = () => screen.getByTestId('model', { includeHiddenElements: true });
  const webViewElement = () => screen.getByTestId('web-view', { includeHiddenElements: true });
  const button = () => screen.getByTestId('open-music', { includeHiddenElements: true });
  const back = () => fireEvent.press(screen.getByRole('button', { name: 'Back to player' }));
  const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
  /** What the page was sent about its drawing: on or off. */
  const toldOfDrawing = () =>
    mockInject.mock.calls.flatMap(([script]) => {
      if (script === hearScript({ type: 'drawing', on: false })) return ['off'];
      return script === hearScript({ type: 'drawing', on: true }) ? ['on'] : [];
    });
  const ways = [
    ['the button', () => fireEvent.press(button())],
    ['the player’s row', () => post(message('yourMusic'))],
  ] as const;

  test.each(ways)(
    'is not drawn in a preview build on Android, opened by %s, until the player is back',
    async (_, open) => {
      const router = await appOn('android', 'preview');
      const view = webViewElement();
      expect(flat(model().props.style).opacity).toBeUndefined();

      await open();
      await post(message('drawingStopped'));
      expect(router.getPathname()).toBe('/music');
      expect(flat(model().props.style).opacity).toBe(0);
      // It is the same web view, as large as before: the page is not loaded or laid out anew.
      expect(model()).toContainElement(view);
      expect(flat(model().props.style)).toMatchObject({ flex: 1, minHeight: '30%' });
      expect(flat(model().props.style).display).toBeUndefined();

      await back();
      expect(router.getPathname()).toBe('/');
      expect(flat(model().props.style).opacity).toBeUndefined();
      expect(webViewElement()).toBe(view);

      await open();
      await post(message('drawingStopped'));
      expect(flat(model().props.style).opacity).toBe(0);
    },
  );

  test.each([
    ['a production build on Android', 'android', 'production'],
    ['a preview build on iOS', 'ios', 'preview'],
    ['a production build on iOS', 'ios', 'production'],
  ] as const)('is drawn as ever in %s', async (_, os, name) => {
    const router = await appOn(os, name);
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    for (const [, open] of ways) {
      await open();
      // At once: nothing is waited for.
      expect(router.getPathname()).toBe('/music');
      expect(flat(model().props.style).opacity).toBeUndefined();
      // An answer that nobody asked for changes nothing.
      await post(message('drawingStopped'));
      await back();
      expect(router.getPathname()).toBe('/');
    }
    expect(toldOfDrawing()).toEqual([]);
    expect(log).not.toHaveBeenCalled();
  });

  /** The device's log, from here on. */
  const deviceLog = () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    return () => log.mock.calls.map((line) => line.join(' '));
  };
  const TOLD = 'drawing: page told to stop';
  const STOPPED = 'drawing: page stopped';
  const OPENED = 'drawing: "Your music" opened';
  const AGAIN = 'drawing: page told to start again';

  test.each(ways)(
    'waits in a preview build on Android for the page to stop drawing, opened by %s',
    async (_, open) => {
      const router = await appOn('android', 'preview');
      const lines = deviceLog();

      await open();
      expect(toldOfDrawing()).toEqual(['off']);
      expect(router.getPathname()).toBe('/');
      expect(flat(model().props.style).opacity).toBeUndefined();
      expect(lines()).toEqual([TOLD]);

      await post(message('drawingStopped'));
      expect(router.getPathname()).toBe('/music');
      expect(lines()).toEqual([TOLD, STOPPED, OPENED]);

      await back();
      expect(toldOfDrawing()).toEqual(['off', 'on']);
      expect(lines()).toEqual([TOLD, STOPPED, OPENED, AGAIN]);
    },
  );

  test('opens after 2 seconds without an answer, and a late one opens nothing', async () => {
    const router = await appOn('android', 'preview');
    const lines = deviceLog();
    await fireEvent.press(button());
    await pass(1999);
    expect(router.getPathname()).toBe('/');
    await pass(1);
    expect(router.getPathname()).toBe('/music');
    expect(lines()).toEqual([TOLD, OPENED]);

    // The log still says when the page stopped.
    await post(message('drawingStopped'));
    expect(lines()).toEqual([TOLD, OPENED, STOPPED]);
    await back();
    expect(router.getPathname()).toBe('/');
    expect(toldOfDrawing()).toEqual(['off', 'on']);
  });

  test('opens one screen however often it is asked for in the meantime', async () => {
    const router = await appOn('android', 'preview');
    await fireEvent.press(button());
    await fireEvent.press(button());
    await post(message('yourMusic'));
    expect(toldOfDrawing()).toEqual(['off']);
    await post(message('drawingStopped'));
    await post(message('drawingStopped'));
    await pass(10_000);
    expect(router.getPathname()).toBe('/music');
    await back();
    expect(router.getPathname()).toBe('/');
    expect(screen.queryByTestId('music')).toBeNull();
  });

  test('a page that is still loading doesn’t keep the screen shut, and is told again', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    process.env.EXPO_PUBLIC_ENVIRONMENT = 'preview';
    const router = await renderRouter(join(__dirname, '..', 'app'));
    await fireEvent.press(button());
    await pass(2000);
    expect(router.getPathname()).toBe('/music');
    // Only now does it hear the app, which it has missed.
    await post(message('ready'));
    expect(toldOfDrawing()).toEqual(['off', 'off']);
  });

  test('a page loaded anew behind "Your music" is told to stop too', async () => {
    await appOn('android', 'preview');
    await fireEvent.press(button());
    await post(message('drawingStopped'));
    mockInject.mockClear();
    await act(() => webView().onRenderProcessGone?.({ nativeEvent: {} } as never));
    await post(message('ready'));
    expect(toldOfDrawing()).toEqual(['off']);
  });

  /** From here on, the page's text is read only when the function given back is called. */
  function holdTheRead() {
    let read: (text: string) => void = () => {};
    jest.mocked(readPage).mockReturnValue(
      new Promise((resolve) => {
        read = resolve;
      }),
    );
    return () => act(() => read(PAGE));
  }

  test('a page not there yet at the first start is told to stop once it is ready', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    process.env.EXPO_PUBLIC_ENVIRONMENT = 'preview';
    const read = holdTheRead();
    const router = await renderRouter(join(__dirname, '..', 'app'));
    await fireEvent.press(button());
    // At once: there is no page to wait for.
    expect(router.getPathname()).toBe('/music');
    expect(mockWebView).not.toHaveBeenCalled();

    await read();
    await post(message('ready'));
    expect(toldOfDrawing()).toEqual(['off']);
  });

  test('a next page not there yet after a loss is told to stop once it is ready', async () => {
    const router = await appOn('android', 'preview');
    const read = holdTheRead();
    await act(() => webView().onRenderProcessGone?.({ nativeEvent: {} } as never));
    expect(screen.queryByTestId('web-view', { includeHiddenElements: true })).toBeNull();
    await fireEvent.press(button());
    expect(router.getPathname()).toBe('/music');

    await read();
    await post(message('ready'));
    expect(toldOfDrawing()).toEqual(['off']);
  });

  test('a player back in front before its page is there leaves the page to draw', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    process.env.EXPO_PUBLIC_ENVIRONMENT = 'preview';
    const read = holdTheRead();
    const router = await renderRouter(join(__dirname, '..', 'app'));
    const lines = deviceLog();
    await fireEvent.press(button());
    await back();
    expect(router.getPathname()).toBe('/');

    await read();
    await post(message('ready'));
    expect(toldOfDrawing()).toEqual([]);
    // No page was told to stop, so none is said to start again.
    expect(lines()).toEqual([OPENED, 'drawing: page ready']);
  });

  test('opens at once when the player can’t start: there is no page to tell', async () => {
    const router = await appOn('android', 'preview');
    for (let n = 0; n < 2; n += 1) {
      await act(() => webView().onRenderProcessGone?.({ nativeEvent: {} } as never));
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Your music' }));
    expect(router.getPathname()).toBe('/music');
    expect(toldOfDrawing()).toEqual([]);
  });

  test('waits no more once the screen is gone', async () => {
    await appOn('android', 'preview');
    const lines = deviceLog();
    await fireEvent.press(button());
    await act(() => screen.unmount());
    await pass(10_000);
    expect(lines()).toEqual([TOLD]);
  });

  /** A finger comes down on the button and stays, as the start of a tap does. */
  const touch = () =>
    act(() => {
      button().props.onResponderGrant({ nativeEvent: { timestamp: 0 }, persist: () => {} });
    });

  // Any change of what is on the screen has Android draw a frame, with the web view in it.
  test('a touch on the button changes nothing in a preview build on Android', async () => {
    await appOn('android', 'preview');
    const before = flat(button().props.style);
    await touch();
    expect(flat(button().props.style)).toEqual(before);
  });

  test.each([
    ['a production build on Android', 'android', 'production'],
    ['a preview build on iOS', 'ios', 'preview'],
  ] as const)('a touch on the button shows in %s', async (_, os, name) => {
    await appOn(os, name);
    await touch();
    expect(flat(button().props.style).opacity).toBe(0.6);
  });
});

describe('Copy Values', () => {
  const text = '{\n  "countsPerRow": 4\n}';

  test('puts the page’s text on the clipboard', async () => {
    await show();
    await post(message('copy', { text }));
    expect(jest.mocked(setStringAsync).mock.calls).toEqual([[text]]);
  });

  test('a clipboard that refuses is reported by a code, without the text', async () => {
    jest.mocked(setStringAsync).mockRejectedValue(new Error(text));
    await show();
    await post(message('copy', { text }));
    expect(jest.mocked(Sentry.captureMessage).mock.calls.map(([sent]) => sent)).toEqual([
      'Problem write-failed (other)',
    ]);
  });
});

describe('player-ready', () => {
  test('is there once the page has said ready, and not before', async () => {
    await show();
    expect(screen.queryByTestId('player-ready')).toBeNull();
    await post(message('said', { text: 'Music' }));
    expect(screen.queryByTestId('player-ready')).toBeNull();
    await post(message('ready'));
    expect(screen.getByTestId('player-ready').type).toBe('View');
  });

  const environment = process.env.EXPO_PUBLIC_ENVIRONMENT;

  afterEach(() => {
    jest.restoreAllMocks();
    if (environment === undefined) delete process.env.EXPO_PUBLIC_ENVIRONMENT;
    else process.env.EXPO_PUBLIC_ENVIRONMENT = environment;
  });

  async function appOn(os: 'android' | 'ios', name: string) {
    jest.replaceProperty(Platform, 'OS', os);
    process.env.EXPO_PUBLIC_ENVIRONMENT = name;
    await show();
  }
  const marker = () => screen.queryByTestId('player-ready');
  const drawn = () => post(message('firstDrawing', { done: true }));

  test.each(['android', 'ios'] as const)(
    'in a preview build on %s is there only once the model is drawn',
    async (os) => {
      await appOn(os, 'preview');
      await post(message('firstDrawing', { done: false }));
      await post(message('ready'));
      expect(marker()).toBeNull();
      await drawn();
      expect(marker()).not.toBeNull();
    },
  );

  test('in a preview build is not there for a drawn model before ready', async () => {
    await appOn('android', 'preview');
    await drawn();
    expect(marker()).toBeNull();
    await post(message('ready'));
    expect(marker()).not.toBeNull();
  });

  test('in a preview build is there at ready once the page has no 3D graphics', async () => {
    await appOn('android', 'preview');
    await post(message('ready'));
    await post(message('failed', { reason: 'graphics' }));
    expect(marker()).not.toBeNull();
  });

  test('in a preview build waits for the model of a new page', async () => {
    await appOn('android', 'preview');
    await post(message('ready'));
    await drawn();
    await act(() => webView().onRenderProcessGone?.({ nativeEvent: {} } as never));
    await post(message('ready'));
    expect(marker()).toBeNull();
    await drawn();
    expect(marker()).not.toBeNull();
  });

  test.each([
    ['android', 'production'],
    ['ios', 'production'],
  ] as const)('on %s, a build for %s does not wait for the model', async (os, name) => {
    await appOn(os, name);
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    await post(message('ready'));
    expect(marker()).not.toBeNull();
    expect(log).not.toHaveBeenCalled();
  });

  test('a preview build on Android logs when the page is ready and the model drawn', async () => {
    await appOn('android', 'preview');
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    await post(message('firstDrawing', { done: false }));
    await post(message('ready'));
    await drawn();
    expect(log.mock.calls).toEqual([
      ['drawing: first drawing of the model begins'],
      ['drawing: page ready'],
      ['drawing: first drawing of the model ends'],
    ]);
  });
});

describe('Android’s Back', () => {
  /** Who listens for Back, in the order in which each began to. */
  let listeners: (() => boolean | null | undefined)[];
  let exitApp: jest.Spied<typeof BackHandler.exitApp>;

  beforeEach(() => {
    listeners = [];
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, listener) => {
      const heard = () => listener({} as never);
      listeners.push(heard);
      return { remove: () => void (listeners = listeners.filter((other) => other !== heard)) };
    });
    exitApp = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => {});
    AppState.currentState = 'active';
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  /** As React Native does: the last to listen first, and if none takes it, the system's own. */
  const back = () =>
    act(() => {
      if (!listeners.toReversed().some((listener) => listener())) BackHandler.exitApp();
    });
  const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
  const app = () => renderRouter(join(__dirname, '..', 'app'));
  /** What the page was sent. */
  const sent = () => mockInject.mock.calls.map(([script]) => script);
  const pressOfMenu = (down: boolean) =>
    hearScript({ type: 'press', button: 'menu', down, back: true });

  test('leaves the app as the system does until the page is ready', async () => {
    await app();
    await back();
    expect(exitApp).toHaveBeenCalledTimes(1);
    expect(sent()).toEqual([]);
  });

  test('on the player is a press of Menu, down and up', async () => {
    await app();
    await post(message('ready'));
    await back();
    expect(sent()).toEqual([pressOfMenu(true), pressOfMenu(false)]);
    await post(message('noise', { name: 'menuDown', heard: true, felt: true }));
    await pass(5_000);
    expect(exitApp).not.toHaveBeenCalled();
  });

  test('on the main menu leaves the app once the page says atHome, and keeps the music', async () => {
    await app();
    await post(message('ready'));
    await back();
    expect(exitApp).not.toHaveBeenCalled();
    await post(message('atHome'));
    expect(exitApp).toHaveBeenCalledTimes(1);
    expect(mockDisconnect).not.toHaveBeenCalled();
    expect(screen.getByTestId('web-view', { includeHiddenElements: true })).toBeTruthy();
  });

  test('leaves the app when the page does not answer within a second', async () => {
    await app();
    await post(message('ready'));
    await back();
    await pass(999);
    expect(exitApp).not.toHaveBeenCalled();
    await pass(1);
    expect(exitApp).toHaveBeenCalledTimes(1);
  });

  test('on another screen goes back as usual, and waits for the page no more', async () => {
    const router = await app();
    await post(message('ready'));
    await back();
    // By the app's own way there: a message of the page would itself end the waiting.
    await act(() => fireEvent.press(screen.getByTestId('open-music')));
    expect(router.getPathname()).toBe('/music');
    await pass(5_000);
    expect(exitApp).not.toHaveBeenCalled();
    mockInject.mockClear();
    await back();
    expect(router.getPathname()).toBe('/');
    expect(sent()).toEqual([]);
    expect(exitApp).not.toHaveBeenCalled();
    // On the player again, it is the player's.
    await back();
    expect(sent()).toEqual([pressOfMenu(true), pressOfMenu(false)]);
  });

  test('leaves the app as the system does once the player can’t start', async () => {
    await app();
    await post(message('ready'));
    await act(() => webView().onRenderProcessGone?.({ nativeEvent: {} } as never));
    await act(() => webView().onRenderProcessGone?.({ nativeEvent: {} } as never));
    mockInject.mockClear();
    await back();
    expect(exitApp).toHaveBeenCalledTimes(1);
    expect(sent()).toEqual([]);
  });
});

describe('messages of the page', () => {
  test('a bad one is dropped and counted', async () => {
    await show();
    await post('not JSON');
    await post(message('ready', { v: 2 }));
    await post(message('launch'));
    expect(screen.queryByTestId('player-ready')).toBeNull();
    expect(jest.mocked(Sentry.setTag).mock.calls).toEqual([
      ['dropped_messages', 1],
      ['dropped_messages', 2],
      ['dropped_messages', 3],
    ]);
  });

  test('a good one is not counted', async () => {
    await show();
    await post(message('ready'));
    await post(message('atHome'));
    expect(Sentry.setTag).not.toHaveBeenCalled();
  });

  test('nothing of a bad one is logged or sent', async () => {
    const methods = ['debug', 'error', 'info', 'log', 'trace', 'warn'] as const;
    const logs = methods.map((method) => jest.spyOn(console, method));
    await show();
    await post(message('said', { text: 7, song: 'A Song' }));
    for (const log of logs) expect(log).not.toHaveBeenCalled();
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
    expect(jest.mocked(Sentry.setTag).mock.calls).toEqual([['dropped_messages', 1]]);
    for (const log of logs) log.mockRestore();
  });
});

describe('the app’s music', () => {
  test('gets each good message of the page, and no bad one', async () => {
    await show();
    await post('not JSON');
    await post(message('ready'));
    await post(message('stop', { seq: 3 }));
    expect(mockHear.mock.calls).toEqual([[{ type: 'ready' }], [{ type: 'stop', seq: 3 }]]);
  });

  test('can have the page run a script, for as long as the screen is there', async () => {
    const view = await show();
    expect(mockConnect).toHaveBeenCalledTimes(1);
    mockConnect.mock.calls[0]?.[0]('globalThis.hear?.(1);true;');
    expect(mockInject.mock.calls).toEqual([['globalThis.hear?.(1);true;']]);
    expect(mockDisconnect).not.toHaveBeenCalled();
    await view.unmount();
    expect(mockDisconnect).toHaveBeenCalledTimes(1);
  });
});

describe('the phone’s sensors', () => {
  test('get each good message of the page, and no bad one', async () => {
    await show();
    await post('not JSON');
    await post(message('ready'));
    expect(mockSensors.hear.mock.calls).toEqual([[{ type: 'ready' }]]);
  });

  test('can have the page run a script, and stop with the screen', async () => {
    const view = await show();
    expect(mockCreateSensors).toHaveBeenCalledTimes(1);
    mockCreateSensors.mock.calls[0]?.[0]('globalThis.hear?.(2);true;');
    expect(mockInject.mock.calls).toEqual([['globalThis.hear?.(2);true;']]);
    expect(mockSensors.stop).not.toHaveBeenCalled();
    await view.unmount();
    expect(mockSensors.stop).toHaveBeenCalledTimes(1);
  });
});

describe('the web view’s limits', () => {
  const OTHERS = [
    'http://player.invalid/',
    'http://example.com/',
    'https://example.com/',
    'https://player.invalid.example.com/',
    'https://player.invalid/own-app.html',
    'https://player.invalid/?next=https://example.com/',
    'file:///data/user/0/com.bjdealey.pocketmusicplayer/files/library.json',
    'intent://scan/#Intent;scheme=zxing;end',
    'tel:123',
    'about:blank',
    'data:text/html,<p>x</p>',
    'blob:https://player.invalid/0b7d',
    'javascript:alert(1)',
    'HTTPS://PLAYER.INVALID/',
  ];

  const mayLoad = (url: string) => webView().onShouldStartLoadWithRequest?.({ url } as never);

  test('it loads the page’s own address, which iOS asks about at the start', async () => {
    await show();
    expect(mayLoad(BASE_URL)).toBe(true);
  });

  test.each(OTHERS)('it refuses %s', async (url) => {
    await show();
    expect(mayLoad(url)).toBe(false);
  });

  // The library asks the system to open an address that its own list doesn't pass, before the
  // screen's handler is asked. So this is run with the library's own code.
  test('no address is handed to the system to open', async () => {
    const { createOnShouldStartLoadWithRequest } = jest.requireActual<{
      createOnShouldStartLoadWithRequest: (
        answer: (load: boolean, url: string) => void,
        originWhitelist: WebViewProps['originWhitelist'],
        handler: WebViewProps['onShouldStartLoadWithRequest'],
      ) => (event: { nativeEvent: { url: string } }) => void;
    }>('react-native-webview/lib/WebViewShared');
    const canOpen = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const answer = jest.fn<(load: boolean, url: string) => void>();
    await show();
    const { originWhitelist, onShouldStartLoadWithRequest } = webView();
    const ask = createOnShouldStartLoadWithRequest(
      answer,
      originWhitelist,
      onShouldStartLoadWithRequest,
    );
    for (const url of OTHERS) ask({ nativeEvent: { url } });
    expect(answer.mock.calls).toEqual(OTHERS.map((url) => [false, url]));
    expect(canOpen).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  // With a handler for new windows, the library hands it the address and loads nothing.
  test('a window that the page asks for is not opened', async () => {
    const open = jest.spyOn(Linking, 'openURL');
    await show();
    const { onOpenWindow } = webView();
    expect(onOpenWindow).toBeInstanceOf(Function);
    onOpenWindow?.({ nativeEvent: { targetUrl: 'https://example.com/' } } as never);
    expect(open).not.toHaveBeenCalled();
  });

  test('it has no access to files', async () => {
    await show();
    expect(webView()).toMatchObject({
      allowFileAccess: false,
      allowFileAccessFromFileURLs: false,
      allowUniversalAccessFromFileURLs: false,
    });
    expect(webView()).not.toHaveProperty('allowingReadAccessToURL');
  });

  test('the system’s text size doesn’t change the player’s screen', async () => {
    await show();
    expect(webView().textZoom).toBe(100);
  });
});

describe('a page that ends or doesn’t start', () => {
  const view = () => screen.getByTestId('web-view', { includeHiddenElements: true });
  const noView = () => screen.queryByTestId('web-view', { includeHiddenElements: true });
  /** The web view's process ends, as iOS tells it or as Android does. */
  const end = (how: 'onContentProcessDidTerminate' | 'onRenderProcessGone') =>
    act(() => webView()[how]?.({ nativeEvent: {} } as never));
  const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
  /** The system tells every listener of the app's state, the screen's among them. */
  const goTo = (state: AppStateStatus) =>
    act(() => {
      for (const [, hear] of jest.mocked(AppState.addEventListener).mock.calls) hear(state);
    });
  /** What the app's music gives a page that starts while it plays. */
  const SONG = 'demo:0' as SongId;
  const NOW: FromApp['now'] = {
    status: {
      seq: 7,
      index: 0,
      id: SONG,
      seconds: 42,
      duration: 180,
      playing: true,
    },
    list: [SONG],
    source: [SONG],
    sleepAt: null,
  };
  const given = () => (webView().source as { html: string }).html;
  /** What was sent to Sentry: each report's text and level. */
  const reported = () =>
    jest
      .mocked(Sentry.captureMessage)
      .mock.calls.map(([text, how]) => [text, (how as { level: string }).level]);
  const LOST = ['Page failed (lost)', 'warning'];

  beforeEach(() => {
    AppState.currentState = 'active';
  });

  test.each(['onContentProcessDidTerminate', 'onRenderProcessGone'] as const)(
    'on %s a new page is loaded, and given the music as it is',
    async (how) => {
      await show();
      const first = view();
      mockFromApp.mockResolvedValue({ ...FROM_APP, now: NOW });
      await end(how);
      expect(view()).not.toBe(first);
      expect(mockFromApp).toHaveBeenCalledTimes(2);
      expect(given()).toBe(withData(PAGE, { ...FROM_APP, now: NOW }));
      expect(reported()).toEqual([LOST]);
    },
  );

  test('the app’s music is asked nothing, and reaches the new page', async () => {
    await show();
    await post(message('ready'));
    mockHear.mockClear();
    await end('onRenderProcessGone');
    expect(mockHear).not.toHaveBeenCalled();
    expect(mockDisconnect).not.toHaveBeenCalled();
    expect(mockConnect).toHaveBeenCalledTimes(1);
    mockConnect.mock.calls[0]?.[0]('globalThis.hear?.(3);true;');
    expect(mockInject.mock.calls).toEqual([['globalThis.hear?.(3);true;']]);
  });

  test('a page that says it can’t start for its script is loaded again', async () => {
    await show();
    const first = view();
    await post(message('failed', { reason: 'script' }));
    expect(view()).not.toBe(first);
    expect(reported()).toEqual([['Page failed (script)', 'error'], LOST]);
  });

  test('one without 3D graphics stays', async () => {
    await show();
    await post(message('ready'));
    const first = view();
    await post(message('failed', { reason: 'graphics' }));
    expect(view()).toBe(first);
    expect(mockFromApp).toHaveBeenCalledTimes(1);
    expect(reported()).toEqual([['Page failed (graphics)', 'error']]);
  });

  test('20 seconds without ready load it again', async () => {
    await show();
    const first = view();
    await pass(19_000);
    expect(view()).toBe(first);
    await pass(1_000);
    expect(view()).not.toBe(first);
  });

  test('a page that has said ready is left as it is', async () => {
    await show();
    await post(message('ready'));
    const first = view();
    await pass(60_000);
    expect(view()).toBe(first);
  });

  test('after a second failure no page is loaded, and the way to the music stays', async () => {
    await show();
    await end('onRenderProcessGone');
    await pass(20_000);
    expect(noView()).toBeNull();
    await pass(60_000);
    await goTo('background');
    await goTo('active');
    expect(noView()).toBeNull();
    expect(mockFromApp).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Your music' })).toBeTruthy();
    expect(reported()).toEqual([LOST, ['Page failed (gave-up)', 'error']]);
  });

  test('a page that says ready sets the count back', async () => {
    await show();
    await end('onRenderProcessGone');
    await post(message('ready'));
    const second = view();
    await end('onRenderProcessGone');
    expect(view()).not.toBe(second);
  });

  test('one lost in the background is loaded when the app comes back', async () => {
    await show();
    await post(message('ready'));
    await goTo('background');
    await end('onContentProcessDidTerminate');
    expect(noView()).toBeNull();
    await pass(60_000);
    expect(mockFromApp).toHaveBeenCalledTimes(1);
    // The music has gone on meanwhile, and the new page gets it as it is by now.
    mockFromApp.mockResolvedValue({ ...FROM_APP, now: NOW });
    await goTo('active');
    expect(view()).toBeTruthy();
    expect(given()).toBe(withData(PAGE, { ...FROM_APP, now: NOW }));
  });

  test('has no player-ready until the new page says so', async () => {
    await show();
    await post(message('ready'));
    await end('onRenderProcessGone');
    expect(screen.queryByTestId('player-ready')).toBeNull();
    await post(message('ready'));
    expect(screen.getByTestId('player-ready')).toBeTruthy();
  });

  test('a player that filled the screen has its bar until the new page says its size', async () => {
    await show();
    await post(message('size', { full: true }));
    await end('onRenderProcessGone');
    expect(screen.getByRole('button', { name: 'Your music' })).toBeTruthy();
    await post(message('size', { full: true }));
    expect(screen.queryByTestId('open-music')).toBeNull();
  });

  test('messages of the page before are dropped', async () => {
    await show();
    const before = webView();
    await end('onRenderProcessGone');
    const second = view();
    jest.clearAllMocks();
    await act(() => {
      for (const data of [
        message('ready'),
        message('size', { full: true }),
        message('failed', { reason: 'script' }),
        message('stop', { seq: 3 }),
        'not JSON',
      ]) {
        before.onMessage?.({ nativeEvent: { data } } as never);
      }
      before.onRenderProcessGone?.({ nativeEvent: {} } as never);
    });
    expect(view()).toBe(second);
    expect(screen.queryByTestId('player-ready')).toBeNull();
    expect(screen.getByTestId('open-music')).toBeTruthy();
    expect(mockHear).not.toHaveBeenCalled();
    expect(mockSensors.hear).not.toHaveBeenCalled();
    expect(Sentry.setTag).not.toHaveBeenCalled();
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
    // The new page still has its 20 seconds, and no more.
    await pass(20_000);
    expect(noView()).toBeNull();
  });
});

describe('a start whose reading fails or never ends', () => {
  const noView = () => screen.queryByTestId('web-view', { includeHiddenElements: true });
  const cantStart = () => screen.queryByText('The player can’t start');
  const tryAgain = () => fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
  const reported = () => jest.mocked(Sentry.captureMessage).mock.calls.map(([text]) => text);
  const ERROR = new Error('file:///music/A Song.mp3');
  const NEVER = new Promise<never>(() => {});
  /** The two readings a start waits for. */
  const readings = [
    ['the page’s text', () => jest.mocked(readPage)],
    ['what it starts with', () => mockFromApp],
  ] as const;

  /** A reading that ends only when the test ends it. */
  function held<T>() {
    let resolve: (value: T) => void = () => {};
    let reject: (error: Error) => void = () => {};
    const promise = new Promise<T>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    return { promise, resolve, reject };
  }

  beforeEach(() => {
    AppState.currentState = 'active';
  });

  test.each(readings)('%s fails once: it is tried again, and shows', async (_, reading) => {
    reading().mockRejectedValueOnce(ERROR);
    await show();
    expect(noView()).not.toBeNull();
    expect(reading()).toHaveBeenCalledTimes(2);
    // Counted as a lost page, which the watch reports.
    expect(reported()).toContain('Page failed (lost)');
    expect(reported()).not.toContain('Page failed (gave-up)');
    await post(message('ready'));
    expect(screen.getByTestId('player-ready')).toBeTruthy();
    expect(mockDisconnect).not.toHaveBeenCalled();
  });

  test.each(readings)('%s fails twice: "Try again" starts the player', async (_, reading) => {
    reading().mockRejectedValueOnce(ERROR).mockRejectedValueOnce(ERROR);
    await show();
    expect(cantStart()).not.toBeNull();
    expect(noView()).toBeNull();
    expect(reading()).toHaveBeenCalledTimes(2);
    // The music goes on: the app's music is left as it is.
    expect(mockDisconnect).not.toHaveBeenCalled();
    expect(mockHear).not.toHaveBeenCalled();

    await tryAgain();
    expect(cantStart()).toBeNull();
    expect(noView()).not.toBeNull();
    await post(message('ready'));
    expect(screen.getByTestId('player-ready')).toBeTruthy();
  });

  test.each(readings)('%s never ends: it comes to "Try again"', async (_, reading) => {
    reading().mockReturnValueOnce(NEVER).mockReturnValueOnce(NEVER);
    await show();
    await pass(59_999);
    expect(reading()).toHaveBeenCalledTimes(1);
    await pass(1);
    expect(reading()).toHaveBeenCalledTimes(2);
    expect(cantStart()).toBeNull();
    await pass(60_000);
    expect(cantStart()).not.toBeNull();

    await tryAgain();
    expect(noView()).not.toBeNull();
  });

  test('a long reading that ends shows the player, which then has its 20 seconds', async () => {
    const read = held<FromApp>();
    mockFromApp.mockReturnValueOnce(read.promise);
    await show();
    await pass(59_000);
    await act(() => read.resolve(FROM_APP));
    const first = screen.getByTestId('web-view', { includeHiddenElements: true });
    await pass(19_999);
    expect(screen.getByTestId('web-view', { includeHiddenElements: true })).toBe(first);
    await pass(1);
    expect(screen.getByTestId('web-view', { includeHiddenElements: true })).not.toBe(first);
  });

  test('a failure of the reading for a page no longer watched is not counted', async () => {
    const first = held<FromApp>();
    mockFromApp.mockReturnValueOnce(first.promise).mockReturnValueOnce(NEVER);
    await show();
    // The first page is given up, and the second is being read.
    await pass(60_000);
    await act(() => first.reject(ERROR));
    expect(cantStart()).toBeNull();
    expect(mockFromApp).toHaveBeenCalledTimes(2);
  });

  test('a reading that ends for a page no longer watched leaves the new page there', async () => {
    const first = held<FromApp>();
    mockFromApp.mockReturnValueOnce(first.promise);
    await show();
    await pass(60_000);
    await post(message('ready'));
    const second = screen.getByTestId('web-view', { includeHiddenElements: true });
    await act(() => first.resolve(FROM_APP));
    expect(screen.getByTestId('web-view', { includeHiddenElements: true })).toBe(second);
    await pass(60_000);
    expect(screen.getByTestId('web-view', { includeHiddenElements: true })).toBe(second);
  });
});
