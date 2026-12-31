import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { SongId, StoredSong } from '@pocket-music-player/shared';
import { render, screen } from '@testing-library/react-native';
import { createElement } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { contrast } from './contrast';
import { Music } from './Music';

let mockSongs: readonly StoredSong[] = [];
// The screen has "Add files" too (Adding.tsx), which these tests leave alone.
jest.mock('expo-file-system', () => jest.requireActual('../library/fakeFiles'));
jest.mock('../library/pick', () => ({ pickFiles: jest.fn() }));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));
// The screen's switches are Music.test.tsx's.
const mockSwitches = { feel: true, buttons: false };
jest.mock('../page/controller', () => ({
  controller: {
    switches: { get: () => mockSwitches, subscribe: () => () => {}, load: () => {} },
  },
}));
jest.mock('../library/library', () => ({
  library: {
    start: () => Promise.resolve(),
    isRead: () => true,
    songs: () => mockSongs,
    subscribe: () => () => {},
  },
}));

let mockExtra: Record<string, unknown> | undefined;
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: mockExtra };
    },
  },
}));

const DAY = 24 * 60 * 60 * 1000;
const BUILT = '2026-12-01T12:00:00.000Z';
const ENDS = /TestFlight build stops/;

/** The time is so many days after the build. */
function onDay(days: number) {
  jest.spyOn(Date, 'now').mockReturnValue(Date.parse(BUILT) + days * DAY);
}

const song: StoredSong = {
  id: 'song-1' as SongId,
  file: 'music/song-1.mp3',
  name: '1.mp3',
  bytes: 1_000_000,
  hash: '1',
  addedAt: 1,
  title: 'Title',
  artist: 'An Artist',
  albumArtist: '',
  album: 'An Album',
  seconds: 60,
};

const show = () => render(createElement(Music));

const flat = (style: unknown): Record<string, unknown> =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

beforeEach(() => {
  mockSongs = [];
  mockExtra = { builtAt: BUILT };
  onDay(0);
  jest.mocked(useColorScheme).mockReturnValue('light');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe.each([
  ['without own songs', []],
  ['with own songs', [song]],
])('what is kept and sent, %s', (_, songs: StoredSong[]) => {
  beforeEach(async () => {
    mockSongs = songs;
    await show();
  });

  test.each([
    ['that music and settings stay on the phone', /music and settings stay on this phone/],
    ['that there is no account', /There is no account/],
    ['what a crash report holds', /crash report.*what failed.*phone’s model/],
    ['that a report has no names of songs or files', /no names of songs or files/],
    ['that alarms ring only while the app is open', /Alarms ring only while the app is open/],
  ])('says %s', (_what, text) => {
    expect(screen.getByText(text)).toBeTruthy();
  });
});

describe('when a TestFlight build ends', () => {
  test.each([0, 74, 74.99])('is not said on day %d', async (day) => {
    onDay(day);
    await show();
    expect(screen.queryByText(ENDS)).toBeNull();
  });

  test.each([75, 90])('is said on day %d, with the date', async (day) => {
    onDay(day);
    await show();
    expect(
      screen.getByText('This TestFlight build stops after 90 days, on March 1, 2027.'),
    ).toBeTruthy();
  });

  test('is not said on Android', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    onDay(90);
    await show();
    expect(screen.queryByText(ENDS)).toBeNull();
  });

  test.each([
    ['nothing extra', undefined],
    ['no time', {}],
    ['a time that can’t be read', { builtAt: 'soon' }],
  ])('is not said by a build with %s', async (_, extra) => {
    mockExtra = extra;
    onDay(90);
    await show();
    expect(screen.queryByText(ENDS)).toBeNull();
  });
});

describe('for everyone', () => {
  beforeEach(async () => {
    mockSongs = [song];
    onDay(80);
  });

  test('all text can grow, scrolls, and is not cut off', async () => {
    await show();
    for (const text of [ENDS, /There is no account/]) {
      let node = screen.getByText(text);
      expect(node.props.numberOfLines).toBeUndefined();
      expect(node.props.maxFontSizeMultiplier).toBeUndefined();
      expect(node.props.allowFontScaling).not.toBe(false);
      let scrolls = false;
      while (node.parent) {
        expect(flat(node.props.style).height).toBeUndefined();
        expect(flat(node.props.style).maxHeight).toBeUndefined();
        node = node.parent;
        scrolls ||= node.type === 'RCTScrollView';
      }
      expect(scrolls).toBe(true);
    }
  });

  test.each(['light', 'dark'] as const)('the text stands out in %s mode', async (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await show();
    const background = flat(screen.getByTestId('music').props.style).backgroundColor;
    for (const text of [ENDS, /There is no account/]) {
      const { color } = flat(screen.getByText(text).props.style);
      expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
