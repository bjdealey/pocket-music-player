// "The player can't start" (spec/SPEC.md, R1.9 and "Key screens"): the screen itself, how the player
// comes to it and leaves it, and how a preview build rehearses it.
import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { FromApp } from '@pocket-music-player/shared';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { join } from 'node:path';
import { createElement } from 'react';
import { AccessibilityInfo, AppState, useColorScheme } from 'react-native';
import type { WebViewProps } from 'react-native-webview';
import { readPage } from '../page/boot';
import { failsAsRehearsed } from '../page/rehearsal';
import { contrast } from './contrast';
import { PlayerFailed } from './PlayerFailed';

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
// "Your music", which these tests go to, without the phone's files.
jest.mock('expo-file-system', () => jest.requireActual('../library/fakeFiles'));
jest.mock('../library/pick', () => ({ pickFiles: jest.fn() }));
const mockSongs: readonly never[] = [];
jest.mock('../library/library', () => ({
  library: {
    start: () => Promise.resolve(),
    isRead: () => true,
    songs: () => mockSongs,
    subscribe: () => () => {},
  },
}));
/** The app's music, which lives outside the screens. */
const mockFromApp = jest.fn<() => Promise<FromApp>>();
const mockDisconnect = jest.fn();
const mockHear = jest.fn();
const mockSwitches = { feel: true, buttons: false };
jest.mock('../page/controller', () => ({
  controller: {
    fromApp: () => mockFromApp(),
    connect: () => mockDisconnect,
    hear: (message: unknown) => mockHear(message),
    // "Your music" reads them too.
    switches: { subscribe: () => () => {}, get: () => mockSwitches, load: () => {} },
    showsButtons: () => false,
  },
}));
jest.mock('../page/sensors', () => ({
  createSensors: () => ({ hear: jest.fn(), stop: jest.fn() }),
}));
/** The props of the web view as it was last rendered. */
const mockWebView = jest.fn<(props: WebViewProps) => void>();
jest.mock('react-native-webview', () => ({
  WebView: (props: WebViewProps) => {
    mockWebView(props);
    const { createElement: element } = jest.requireActual<typeof import('react')>('react');
    const { View } = jest.requireActual<typeof import('react-native')>('react-native');
    return element(View, { testID: 'web-view' });
  },
}));

const environment = process.env.EXPO_PUBLIC_ENVIRONMENT;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(readPage).mockResolvedValue('<!doctype html><script></script>');
  jest.mocked(useColorScheme).mockReturnValue('light');
  mockFromApp.mockResolvedValue({
    library: { own: false, songs: [], recent: [], available: '12.3 GB' },
    site: null,
    saved: null,
    place: null,
    now: null,
  });
  AppState.currentState = 'active';
});

afterEach(() => {
  if (environment === undefined) delete process.env.EXPO_PUBLIC_ENVIRONMENT;
  else process.env.EXPO_PUBLIC_ENVIRONMENT = environment;
});

const flat = (style: unknown): Record<string, unknown> =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

const tryAgain = () => screen.getByRole('button', { name: 'Try again' });
const yourMusic = () => screen.getByRole('button', { name: 'Your music' });
const title = () => screen.getByRole('header', { name: 'The player can’t start' });
const SENTENCE = 'It was tried twice and didn’t start. Music that is playing goes on.';

describe('the screen', () => {
  const onTryAgain = jest.fn();
  const onYourMusic = jest.fn();
  const show = () => render(createElement(PlayerFailed, { onTryAgain, onYourMusic }));

  test('is inside the safe area, with a title, a sentence and two ways on', async () => {
    await show();
    expect(screen.getByTestId('player-failed').type).toBe('RNCSafeAreaView');
    expect(title()).toBeTruthy();
    expect(screen.getByText(SENTENCE)).toBeTruthy();
    expect(tryAgain()).toBe(screen.getByTestId('try-again'));
    expect(yourMusic()).toBe(screen.getByTestId('open-music'));
    await fireEvent.press(tryAgain());
    expect([onTryAgain.mock.calls.length, onYourMusic.mock.calls.length]).toEqual([1, 0]);
    await fireEvent.press(yourMusic());
    expect([onTryAgain.mock.calls.length, onYourMusic.mock.calls.length]).toEqual([1, 1]);
  });

  test('has its title first, where a screen reader starts', async () => {
    await show();
    const texts = screen.container.queryAll(({ type }) => type === 'Text');
    expect(texts[0]).toBe(title());
    const { calls } = jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock;
    expect(calls).toEqual([[expect.anything(), 'focus']]);
    // What it is sent to is the title, not another of the texts.
    expect(calls[0]?.[0]).toHaveProperty('props.children', 'The player can’t start');
  });

  test('has buttons that are 48 high and wide', async () => {
    await show();
    for (const button of [tryAgain(), yourMusic()]) {
      expect(flat(button.props.style).minHeight).toBeGreaterThanOrEqual(48);
      expect(flat(button.props.style).minWidth).toBeGreaterThanOrEqual(48);
    }
  });

  test('scrolls, its text can grow, and nothing is cut off', async () => {
    await show();
    const scroll = screen.container.queryAll(({ type }) => type === 'RCTScrollView');
    expect(scroll).toHaveLength(1);
    for (const part of [title(), screen.getByText(SENTENCE), tryAgain(), yourMusic()]) {
      expect(scroll[0]).toContainElement(part);
    }
    for (const { props } of screen.container.queryAll(() => true)) {
      expect(props.numberOfLines).toBeUndefined();
      expect(props.maxFontSizeMultiplier).toBeUndefined();
      expect(props.allowFontScaling).not.toBe(false);
      expect(flat(props.style).height).toBeUndefined();
      expect(flat(props.style).maxHeight).toBeUndefined();
    }
  });

  test.each(['light', 'dark'] as const)('has text that stands out in %s mode', async (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await show();
    const background = flat(screen.getByTestId('player-failed').props.style).backgroundColor;
    const texts = screen.container.queryAll(({ type }) => type === 'Text');
    expect(texts).toHaveLength(4);
    for (const { props, parent } of texts) {
      const behind = flat(parent?.props.style).backgroundColor ?? background;
      expect(contrast(flat(props.style).color, behind)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

const view = () => screen.queryByTestId('web-view', { includeHiddenElements: true });
const failedScreen = () => screen.queryByTestId('player-failed');
const app = () => renderRouter(join(__dirname, '..', 'app'));

function webView(): WebViewProps {
  const props = mockWebView.mock.lastCall?.[0];
  if (!props) throw new Error('no web view was rendered');
  return props;
}

const post = (type: string, more: object = {}) =>
  act(() => {
    webView().onMessage?.({
      nativeEvent: { data: JSON.stringify({ v: 1, type, ...more }) },
    } as never);
  });

/** The page's process ends. */
const end = () => act(() => webView().onRenderProcessGone?.({ nativeEvent: {} } as never));

async function failTwice() {
  await end();
  await end();
}

describe('in the player', () => {
  test('comes after the second failure, and the music goes on', async () => {
    await app();
    await end();
    expect(failedScreen()).toBeNull();
    await end();
    expect(failedScreen()).toBeTruthy();
    expect(view()).toBeNull();
    expect(mockHear).not.toHaveBeenCalled();
    expect(mockDisconnect).not.toHaveBeenCalled();
  });

  test('"Try again" loads the page and sets the count back', async () => {
    await app();
    await failTwice();
    await fireEvent.press(tryAgain());
    expect(failedScreen()).toBeNull();
    expect(view()).toBeTruthy();
    expect(mockFromApp).toHaveBeenCalledTimes(3);
    // The page is again loaded once more before the screen comes back.
    await end();
    expect(failedScreen()).toBeNull();
    expect(view()).toBeTruthy();
    await end();
    expect(failedScreen()).toBeTruthy();
  });

  test('after "Try again", a page that starts is the player', async () => {
    await app();
    await failTwice();
    await fireEvent.press(tryAgain());
    await post('ready');
    expect(screen.getByTestId('player-ready')).toBeTruthy();
  });

  test('"Your music" opens it, and the way back leads here again', async () => {
    const router = await app();
    await failTwice();
    await fireEvent.press(yourMusic());
    expect(router.getPathname()).toBe('/music');
    await fireEvent.press(screen.getByRole('button', { name: 'Back to player' }));
    expect(router.getPathname()).toBe('/');
    expect(failedScreen()).toBeTruthy();
  });

  test('a player that filled the screen gives the status bar back', async () => {
    await app();
    await post('size', { full: true });
    await failTwice();
    const hidden = screen.container
      .queryAll(({ type }) => type === 'RNSScreen')
      .map(({ props }) => props.statusBarHidden ?? false);
    expect(hidden).toEqual([false]);
  });
});

describe('a rehearsed failed start, in a preview build', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_ENVIRONMENT = 'preview';
  });

  const rehearse = () =>
    fireEvent.press(screen.getByRole('button', { name: 'Rehearse a failed start' }));

  test('leads from "Your music" to this screen, and "Try again" to the player', async () => {
    const router = await app();
    await post('ready');
    await post('yourMusic');
    await rehearse();
    expect(router.getPathname()).toBe('/');
    expect(failedScreen()).toBeTruthy();
    expect(view()).toBeNull();
    // The first page, and the two that were to fail.
    expect(mockFromApp).toHaveBeenCalledTimes(3);
    await fireEvent.press(tryAgain());
    await post('ready');
    // A preview build waits for the new page's model too.
    expect(screen.queryByTestId('player-ready')).toBeNull();
    await post('firstDrawing', { done: true });
    expect(screen.getByTestId('player-ready')).toBeTruthy();
    expect(failsAsRehearsed()).toBe(false);
  });

  test('works where the app was opened at "Your music"', async () => {
    await renderRouter(join(__dirname, '..', 'app'), { initialUrl: '/music' });
    await rehearse();
    expect(failedScreen()).toBeTruthy();
    expect(mockWebView).not.toHaveBeenCalled();
    await fireEvent.press(tryAgain());
    expect(view()).toBeTruthy();
  });

  test('can be rehearsed again', async () => {
    await app();
    for (let time = 0; time < 2; time++) {
      await post('ready');
      await post('yourMusic');
      await rehearse();
      expect(failedScreen()).toBeTruthy();
      await fireEvent.press(tryAgain());
      expect(view()).toBeTruthy();
    }
  });
});
