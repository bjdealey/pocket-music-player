import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import * as Sentry from '@sentry/react-native';
import { act, screen } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, Platform, Text, useColorScheme } from 'react-native';
import type { WebViewProps } from 'react-native-webview';
import { readPage } from '../page/boot';
import { COLORS } from './colors';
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
  addBreadcrumb: jest.fn(),
}));
jest.mock('../factory/report', () => ({ startReport: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

const mockShowsButtons = jest.fn<() => boolean>();
jest.mock('../page/controller', () => ({
  controller: {
    fromApp: () => Promise.resolve({}),
    connect: () => () => {},
    hear: () => {},
    switches: { subscribe: () => () => {} },
    showsButtons: () => mockShowsButtons(),
  },
}));
jest.mock('../page/sensors', () => ({
  createSensors: () => ({ hear: () => {}, stop: () => {} }),
}));
const mockWebView = jest.fn<(props: WebViewProps) => void>();
jest.mock('react-native-webview', () => ({
  WebView: (props: WebViewProps) => {
    mockWebView(props);
    return null;
  },
}));

const SONG = 'Now Playing, A Song, An Artist, playing';

const flat = (style: unknown): Record<string, unknown> =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

const announced = () =>
  jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls.map(([text]) => text);

/** In a stack, as the app has it: the player stays behind "Your music". */
const show = () =>
  renderRouter({
    _layout: () => <Stack />,
    index: Player,
    music: () => <Text>Another screen</Text>,
  });

const pass = (ms: number) => act(() => jest.advanceTimersByTime(ms));

/** The page sends a message, as `window.ReactNativeWebView.postMessage` does. */
async function post(message: object) {
  await act(() => {
    mockWebView.mock.lastCall?.[0].onMessage?.({
      nativeEvent: { data: JSON.stringify({ v: 1, ...message }) },
    } as never);
  });
}

/** The page says what its screen says, and the text is let stand. */
async function say(text: string) {
  await post({ type: 'said', text });
  await pass(1000);
}

const said = () => screen.getByTestId('said');

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(readPage).mockResolvedValue('<title>the page</title><script></script>');
  jest.mocked(useColorScheme).mockReturnValue('light');
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  mockShowsButtons.mockReturnValue(true);
});

describe('what the player’s screen says', () => {
  test('is not shown or read without the buttons', async () => {
    mockShowsButtons.mockReturnValue(false);
    await show();
    await say(SONG);
    expect(screen.queryByTestId('said')).toBeNull();
    expect(screen.queryByText(SONG)).toBeNull();
    expect(announced()).toEqual([]);
  });

  test('is shown above the buttons with a screen reader on', async () => {
    mockShowsButtons.mockReturnValue(false);
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
    await show();
    await say(SONG);
    expect(said()).toHaveTextContent(SONG);
    const [, above, below] = screen.getByTestId('player').children;
    expect(above).toContainElement(said());
    expect(below).toBe(screen.getByTestId('buttons'));
  });

  test('is there when the buttons come, also if it was said before', async () => {
    mockShowsButtons.mockReturnValue(false);
    await show();
    await say(SONG);
    const listener = jest
      .mocked(AccessibilityInfo.addEventListener)
      .mock.calls.findLast(([name]) => (name as string) === 'screenReaderChanged')?.[1];
    await act(() => (listener as (on: boolean) => void)(true));
    await pass(1000);
    expect(said()).toHaveTextContent(SONG);
    expect(announced()).toEqual([SONG]);
  });

  test('is announced on iOS at each change, and once', async () => {
    await show();
    await say('Music, Playlists');
    await say('Music, Artists');
    await say('Music, Artists');
    expect(said()).toHaveTextContent('Music, Artists');
    expect(announced()).toEqual(['Music, Playlists', 'Music, Artists']);
  });

  test('is a live region on Android, which reads it by itself', async () => {
    const platform = jest.replaceProperty(Platform, 'OS', 'android');
    await show();
    // There before the first text, so that Android hears that one change too.
    expect(said().props.accessibilityLiveRegion).toBe('polite');
    await say(SONG);
    expect(said()).toHaveTextContent(SONG);
    expect(announced()).toEqual([]);
    platform.restore();
  });

  test('of a quick turn of the wheel is the last row, and not each one', async () => {
    await show();
    await say('Music, Playlists');
    for (const row of ['Artists', 'Albums', 'Songs']) {
      await post({ type: 'said', text: `Music, ${row}` });
      await pass(100);
      expect(said()).toHaveTextContent('Music, Playlists');
    }
    await pass(1000);
    expect(said()).toHaveTextContent('Music, Songs');
    expect(announced()).toEqual(['Music, Playlists', 'Music, Songs']);
  });

  test('is not announced while another screen is in front', async () => {
    await show();
    await say('Music, Playlists');
    await act(() => router.navigate('/music'));
    await say(SONG);
    // Still there, behind, and up to date.
    expect(screen.getByTestId('said', { includeHiddenElements: true })).toHaveTextContent(SONG);
    expect(announced()).toEqual(['Music, Playlists']);
  });

  test('of a page that is lost goes with it', async () => {
    await show();
    await say(SONG);
    await act(() => mockWebView.mock.lastCall?.[0].onRenderProcessGone?.({} as never));
    await pass(1000);
    expect(said()).not.toHaveTextContent(SONG);
    expect(announced()).toEqual([SONG]);
  });

  test('grows with the text and scrolls, with nothing cut off', async () => {
    await show();
    await say(SONG);
    expect(said().props.allowFontScaling).not.toBe(false);
    expect(said().props.maxFontSizeMultiplier).toBeUndefined();
    expect(said().props.numberOfLines).toBeUndefined();
    expect(flat(said().props.style).height).toBeUndefined();
    // As high as its text, and no higher than leaves room for the buttons.
    expect(flat(screen.getByTestId('said-scroll').props.style)).toMatchObject({
      flexGrow: 0,
      flexShrink: 1,
      maxHeight: '25%',
    });
  });

  test.each(['light', 'dark'] as const)('stands out in %s mode (WCAG 2.2 AA)', async (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await show();
    await say(SONG);
    const text = flat(said().props.style).color;
    expect(contrast(text, COLORS[scheme].background)).toBeGreaterThanOrEqual(4.5);
  });

  test('is never logged or reported, since it has song names', async () => {
    const methods = ['debug', 'error', 'info', 'log', 'trace', 'warn'] as const;
    const logs = methods.map((method) => jest.spyOn(console, method));
    await show();
    await say(SONG);
    for (const log of logs) expect(log).not.toHaveBeenCalled();
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
    expect(Sentry.addBreadcrumb).not.toHaveBeenCalled();
    expect(Sentry.setTag).not.toHaveBeenCalled();
    for (const log of logs) log.mockRestore();
  });
});
