import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { readToPage, type ToPage } from '@pocket-music-player/shared';
import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import type { WebViewProps } from 'react-native-webview';
import { readPage } from '../page/boot';
import { Buttons } from './Buttons';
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

const mockShowsButtons = jest.fn<() => boolean>();
/** Whoever listens to the switches. */
const mockHearers = new Set<() => void>();
const mockSubscribe = (hear: () => void) => {
  mockHearers.add(hear);
  return () => mockHearers.delete(hear);
};
jest.mock('../page/controller', () => ({
  controller: {
    switches: { subscribe: (hear: () => void) => mockSubscribe(hear) },
    fromApp: () => Promise.resolve({}),
    connect: () => () => {},
    hear: () => {},
    showsButtons: () => mockShowsButtons(),
  },
}));
jest.mock('../page/sensors', () => ({
  createSensors: () => ({ hear: () => {}, stop: () => {} }),
}));
const mockWebView = jest.fn<(props: WebViewProps) => void>();
const mockInject = jest.fn<(script: string) => void>();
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

const NAMES = [
  'Up',
  'Down',
  'Select',
  'Menu',
  'Previous',
  'Play or pause',
  'Next',
  'Volume up',
  'Volume down',
];

const PRESSED = [
  ['Select', 'select'],
  ['Menu', 'menu'],
  ['Previous', 'previous'],
  ['Play or pause', 'play'],
  ['Next', 'next'],
] as const;

const STEPPED = [
  ['Up', { type: 'turn', rows: -1 }],
  ['Down', { type: 'turn', rows: 1 }],
  ['Volume up', { type: 'volume', steps: 1 }],
  ['Volume down', { type: 'volume', steps: -1 }],
] as const;

const send = jest.fn<(message: ToPage) => void>();
const sent = () => send.mock.calls.map(([message]) => message);
const down = (button: string) => ({ type: 'press', button, down: true });
const up = (button: string) => ({ type: 'press', button, down: false });

const flat = (style: unknown): Record<string, unknown> =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

const button = (name: string) => screen.getByRole('button', { name });

/** A tap of a finger, and the moment after it in which the button comes up. */
async function tapOn(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.press(button(name));
  await act(() => jest.advanceTimersByTime(200));
}

beforeEach(() => {
  jest.useFakeTimers(); // for the times of a touch
  jest.clearAllMocks();
  jest.mocked(readPage).mockResolvedValue('<title>the page</title><script></script>');
  jest.mocked(useColorScheme).mockReturnValue('light');
  jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(false);
  mockShowsButtons.mockReturnValue(false);
});

describe('the buttons', () => {
  test('are the nine of the wheel, each with its role and name', async () => {
    await render(<Buttons send={send} />);
    const all = screen.getAllByRole('button');
    expect(all).toHaveLength(NAMES.length);
    NAMES.forEach((name, at) => expect(all[at]).toBe(button(name)));
  });

  test('are at least 48 high and wide, which is more than 44 pt', async () => {
    await render(<Buttons send={send} />);
    for (const name of NAMES) {
      const style = flat(button(name).props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(48);
      expect(style.minWidth).toBeGreaterThanOrEqual(48);
    }
  });

  test('grow with the text and wrap, and scroll when there is no more room', async () => {
    await render(<Buttons send={send} />);
    for (const name of NAMES) {
      const label = screen.getByText(name);
      expect(label.props.allowFontScaling).not.toBe(false);
      expect(label.props.maxFontSizeMultiplier).toBeUndefined();
      expect(label.props.numberOfLines).toBeUndefined();
      expect(flat(button(name).props.style).height).toBeUndefined();
    }
    const list = screen.getByTestId('buttons');
    expect(flat(list.props.contentContainerStyle)).toMatchObject({
      flexDirection: 'row',
      flexWrap: 'wrap',
    });
    // As high as its buttons, and no higher than what is left.
    expect(flat(list.props.style)).toMatchObject({ flexGrow: 0, flexShrink: 1 });
  });

  test.each(['light', 'dark'] as const)(
    'have text that stands out in %s mode (WCAG 2.2 AA)',
    async (scheme) => {
      jest.mocked(useColorScheme).mockReturnValue(scheme);
      await render(<Buttons send={send} />);
      for (const name of NAMES) {
        const ground = flat(button(name).props.style).backgroundColor as string;
        const text = flat(screen.getByText(name).props.style).color as string;
        expect(contrast(text, ground)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});

describe('a button of the wheel’s five', () => {
  test.each(PRESSED)('%s goes down and up with the finger', async (name, pressed) => {
    const user = userEvent.setup();
    await render(<Buttons send={send} />);
    await tapOn(user, name);
    expect(sent()).toEqual([down(pressed), up(pressed)]);
  });

  test('stays down for as long as the finger does', async () => {
    await render(<Buttons send={send} />);
    await fireEvent(button('Next'), 'responderGrant', touch('onResponderGrant'));
    await act(() => jest.advanceTimersByTime(5000));
    expect(sent()).toEqual([down('next')]);
    await fireEvent(button('Next'), 'responderRelease', touch('onResponderRelease'));
    expect(sent()).toEqual([down('next'), up('next')]);
  });

  test('is not pressed by a finger that goes on to scroll', async () => {
    await render(<Buttons send={send} />);
    await fireEvent(button('Next'), 'responderGrant', touch('onResponderGrant'));
    await act(() => jest.advanceTimersByTime(20));
    await fireEvent(button('Next'), 'responderTerminate', touch('onResponderTerminate'));
    await act(() => jest.advanceTimersByTime(1000));
    expect(sent()).toEqual([]);
  });

  test('is pressed twice by two quick taps', async () => {
    await render(<Buttons send={send} />);
    for (let tap = 0; tap < 2; tap += 1) {
      await touchDown('Next');
      await act(() => jest.advanceTimersByTime(60));
      await fireEvent(button('Next'), 'responderRelease', touch('onResponderRelease'));
      await act(() => jest.advanceTimersByTime(60));
    }
    await act(() => jest.advanceTimersByTime(1000));
    expect(sent()).toEqual([down('next'), up('next'), down('next'), up('next')]);
  });

  // React Native drops the release it still owes when the button is touched again.
  test('comes up when a quick tap is followed by a finger that scrolls', async () => {
    await render(<Buttons send={send} />);
    await touchDown('Next');
    await act(() => jest.advanceTimersByTime(60));
    await fireEvent(button('Next'), 'responderRelease', touch('onResponderRelease'));
    await act(() => jest.advanceTimersByTime(60));
    await touchDown('Next');
    await act(() => jest.advanceTimersByTime(20));
    await fireEvent(button('Next'), 'responderTerminate', touch('onResponderTerminate'));
    await act(() => jest.advanceTimersByTime(1000));
    expect(sent()).toEqual([down('next'), up('next')]);
  });

  test('comes up before it goes down again', async () => {
    await render(<Buttons send={send} />);
    await fireEvent(button('Next'), 'responderGrant', touch('onResponderGrant'));
    await act(() => jest.advanceTimersByTime(500));
    await fireEvent(button('Next'), 'accessibilityTap');
    expect(sent()).toEqual([down('next'), up('next'), down('next'), up('next')]);
  });

  test.each(PRESSED)('%s gives both on a double tap of VoiceOver', async (name, pressed) => {
    await render(<Buttons send={send} />);
    await fireEvent(button(name), 'accessibilityTap');
    expect(sent()).toEqual([down(pressed), up(pressed)]);
  });

  // TalkBack's double tap clicks the view, with no touch.
  test.each(PRESSED)('%s gives both on a double tap of TalkBack', async (name, pressed) => {
    await render(<Buttons send={send} />);
    await fireEvent(button(name), 'click', { nativeEvent: {} });
    expect(sent()).toEqual([down(pressed), up(pressed)]);
  });

  test('comes up when the buttons are taken away', async () => {
    const view = await render(<Buttons send={send} />);
    await fireEvent(button('Next'), 'responderGrant', touch('onResponderGrant'));
    await act(() => jest.advanceTimersByTime(500));
    await view.unmount();
    expect(sent()).toEqual([down('next'), up('next')]);
  });
});

describe('Up, Down and the volume', () => {
  test.each(STEPPED)('%s sends one step for a tap', async (name, message) => {
    const user = userEvent.setup();
    await render(<Buttons send={send} />);
    await tapOn(user, name);
    expect(sent()).toEqual([message]);
  });

  test.each(STEPPED)('%s sends one step for a screen reader’s click', async (name, message) => {
    await render(<Buttons send={send} />);
    await fireEvent(button(name), 'click', { nativeEvent: {} });
    expect(sent()).toEqual([message]);
  });
});

/** A finger comes down: React Native grants the button the touch, then tells of its start. */
async function touchDown(name: string) {
  await fireEvent(button(name), 'responderGrant', touch('onResponderGrant'));
  await fireEvent(button(name), 'touchStart', touch('onTouchStart'));
}

/** A touch as React Native's responder system hands it on. */
function touch(registrationName: string) {
  const point = { pageX: 0, pageY: 0, locationX: 0, locationY: 0, timestamp: Date.now() };
  return {
    nativeEvent: { ...point, touches: [], changedTouches: [] },
    currentTarget: { measure: () => {} },
    dispatchConfig: { registrationName },
    persist: () => {},
  };
}

describe('on the player', () => {
  const show = () => renderRouter({ index: Player });
  const shown = () => screen.queryByTestId('buttons');

  /** The page sends a message, as `window.ReactNativeWebView.postMessage` does. */
  async function post(message: object) {
    await act(() => {
      mockWebView.mock.lastCall?.[0].onMessage?.({
        nativeEvent: { data: JSON.stringify({ v: 1, ...message }) },
      } as never);
    });
  }

  /** What the app tells a screen reader's state by, once the screen listens. */
  async function screenReader(on: boolean) {
    const listeners = jest
      .mocked(AccessibilityInfo.addEventListener)
      .mock.calls.filter(([name]) => (name as string) === 'screenReaderChanged');
    await act(() => {
      (listeners.at(-1)?.[1] as (on: boolean) => void)(on);
    });
  }

  test('there are none without a screen reader or the switch', async () => {
    await show();
    expect(shown()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Select' })).toBeNull();
  });

  test('they are below the player, above "Your music", with a screen reader on', async () => {
    jest.mocked(AccessibilityInfo.isScreenReaderEnabled).mockResolvedValue(true);
    await show();
    const [player, above, below, last] = screen.getByTestId('player').children;
    expect(player).toContainElement(
      screen.getByTestId('web-view', { includeHiddenElements: true }),
    );
    expect(above).toContainElement(screen.getByTestId('said'));
    expect(below).toBe(screen.getByTestId('buttons'));
    expect(last).toBe(screen.getByTestId('open-music'));
    // The model keeps room of its own, however large the text is.
    expect(flat((player as { props: { style?: unknown } }).props.style).minHeight).toBeTruthy();
  });

  test('they come and go with the screen reader', async () => {
    await show();
    await screenReader(true);
    expect(shown()).toBeTruthy();
    await screenReader(false);
    expect(shown()).toBeNull();
  });

  test('they show when "Show buttons" is on', async () => {
    mockShowsButtons.mockReturnValue(true);
    await show();
    expect(shown()).toBeTruthy();
  });

  test('come and go as "Show buttons" is switched, while the player is open', async () => {
    await show();
    for (const on of [true, false]) {
      mockShowsButtons.mockReturnValue(on);
      await act(() => mockHearers.forEach((hear) => hear()));
      expect(Boolean(shown())).toBe(on);
    }
  });

  test('stay in Fill Screen, clear of the system’s bar', async () => {
    mockShowsButtons.mockReturnValue(true);
    await show();
    await post({ type: 'size', full: true });
    expect(shown()).toBeTruthy();
    expect(screen.queryByTestId('open-music')).toBeNull();
    expect(screen.getByTestId('player').props.edges).toMatchObject({ bottom: 'additive' });
  });

  test('send what the page understands', async () => {
    const user = userEvent.setup();
    mockShowsButtons.mockReturnValue(true);
    await show();
    await tapOn(user, 'Volume up');
    await tapOn(user, 'Menu');
    const messages = mockInject.mock.calls.map(([script]) => {
      const json = /^globalThis\.hear\?\.\((.*)\);true;$/.exec(script)?.[1] ?? 'null';
      return readToPage(JSON.parse(json));
    });
    expect(messages).toEqual([{ type: 'volume', steps: 1 }, down('menu'), up('menu')]);
  });
});
