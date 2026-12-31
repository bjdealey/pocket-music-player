import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { SongId, StoredSong } from '@pocket-music-player/shared';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { createElement } from 'react';
import { useColorScheme } from 'react-native';
import { disk } from '../library/fakeFiles';
import { type AddResult, library } from '../library/library';
import { pickFiles } from '../library/pick';
import { closeAdding } from './Adding';
import { contrast } from './contrast';
import { Music } from './Music';

let mockSongs: readonly StoredSong[] = [];
let mockRead = true;
const mockListeners = new Set<() => void>();
jest.mock('expo-file-system', () => jest.requireActual('../library/fakeFiles'));
jest.mock('../library/pick', () => ({ pickFiles: jest.fn() }));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => {}),
  deactivateKeepAwake: jest.fn(async () => {}),
}));
jest.mock('../library/library', () => ({
  library: {
    add: jest.fn(),
    start: jest.fn(),
    isRead: () => mockRead,
    songs: () => mockSongs,
    subscribe: (hear: () => void) => {
      mockListeners.add(hear);
      return () => mockListeners.delete(hear);
    },
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockSongs = [];
  mockRead = true;
  mockListeners.clear();
  disk.reset();
  jest.mocked(library.start).mockResolvedValue(undefined);
  jest.mocked(useColorScheme).mockReturnValue('light');
});

let made = 0;
function song(more: Partial<StoredSong> = {}): StoredSong {
  made += 1;
  return {
    id: `song-${made}` as SongId,
    file: `music/song-${made}.mp3`,
    name: `${made}.mp3`,
    bytes: 1_000_000,
    hash: `${made}`,
    addedAt: made,
    title: `Title ${made}`,
    artist: 'An Artist',
    albumArtist: '',
    album: 'An Album',
    seconds: 60,
    ...more,
  };
}

async function show(songs: readonly StoredSong[] = []) {
  mockSongs = songs;
  await render(createElement(Music));
}

const titles = () => screen.queryAllByTestId('song-title').map(({ props }) => props.children);

const searchField = () => screen.getByLabelText('Search your music');

async function search(text: string) {
  await fireEvent.changeText(searchField(), text);
}

const flat = (style: unknown): Record<string, unknown> =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

const EMPTY = /invented songs play until you add some/;

describe('the rows', () => {
  test('have a title and an artist', async () => {
    await show([song({ title: 'First', artist: 'Ann' }), song({ title: 'Second', artist: 'Bo' })]);
    const [first, second] = screen.getAllByTestId('song-row');
    expect(within(first!).getByText('First')).toBeTruthy();
    expect(within(first!).getByText('Ann')).toBeTruthy();
    expect(within(second!).getByText('Second')).toBeTruthy();
    expect(within(second!).getByText('Bo')).toBeTruthy();
  });

  test('are each read out as one', async () => {
    await show([song()]);
    expect(screen.getByTestId('song-row').props.accessible).toBe(true);
  });

  test('name an artist that the file did not', async () => {
    await show([song({ artist: '' })]);
    expect(screen.getByText('Unknown Artist')).toBeTruthy();
  });

  test('say "Can\'t be played" where that is so, and only there', async () => {
    await show([song({ title: 'Broken', unplayable: true }), song({ title: 'Fine' })]);
    const [broken, fine] = screen.getAllByTestId('song-row');
    expect(within(broken!).getByText("Can't be played")).toBeTruthy();
    expect(within(fine!).queryByText("Can't be played")).toBeNull();
  });

  test('are in the order of their titles, by the site’s rule', async () => {
    await show(['Zebra', 'The Apple', 'émeute', '99', 'banana'].map((title) => song({ title })));
    expect(titles()).toEqual(['The Apple', 'banana', 'émeute', 'Zebra', '99']);
  });

  test('follow the library while the screen is open', async () => {
    await show([song({ title: 'Old' })]);
    mockSongs = [...mockSongs, song({ title: 'New' })];
    await act(() => mockListeners.forEach((hear) => hear()));
    expect(titles()).toEqual(['New', 'Old']);
  });

  test('of 5,000 songs are not all made at once', async () => {
    await show(Array.from({ length: 5000 }, (_, i) => song({ title: `Song ${10_000 + i}` })));
    const rows = screen.getAllByTestId('song-row').length;
    expect(rows).toBeGreaterThan(0);
    expect(rows).toBeLessThan(100);
    await search('song 14999');
    expect(titles()).toEqual(['Song 14999']);
  });
});

describe('search', () => {
  const SONGS = () => [
    song({ title: 'Déjà Vu', artist: 'Ann', album: 'Red' }),
    song({ title: 'Halo', artist: 'Beyoncé', album: 'Blue' }),
    song({ title: 'Plain', artist: 'Bo', album: 'Café Nights' }),
  ];

  test.each([
    ['the title', 'DEJA', ['Déjà Vu']],
    ['the artist', 'beyonce', ['Halo']],
    ['the album', 'CAFE n', ['Plain']],
    ['text with accents of its own', 'plaín', ['Plain']],
    ['a part of a word, with spaces around it', '  alo ', ['Halo']],
    ['nothing', '', ['Déjà Vu', 'Halo', 'Plain']],
  ])('looks in %s', async (_, text, found) => {
    await show(SONGS());
    await search(text);
    expect(titles()).toEqual(found);
    expect(screen.queryByText('No songs found')).toBeNull();
  });

  test('says when no song is found', async () => {
    await show(SONGS());
    await search('zzz');
    expect(titles()).toEqual([]);
    expect(screen.getByText('No songs found')).toBeTruthy();
  });

  // Each is looked in by itself.
  test('finds nothing across the title and the artist', async () => {
    await show(SONGS());
    await search('halo beyonce');
    expect(titles()).toEqual([]);
  });
});

describe('the space', () => {
  test.each([
    [[500_000], '1 song takes 500.0 KB'],
    [[4_000_000, 8_500_000], '2 songs take 12.5 MB'],
    [[999_999], '1 song takes 1.0 MB'],
    [[1_200_000_000, 34_000_000], '2 songs take 1.2 GB'],
  ])('of files of %j bytes is said', async (sizes, text) => {
    await show(sizes.map((bytes) => song({ bytes })));
    expect(screen.getByText(text)).toBeTruthy();
  });

  test('is that of all files, also while searching', async () => {
    await show([song({ title: 'One' }), song({ title: 'Two' })]);
    await search('one');
    expect(screen.getByText('2 songs take 2.0 MB')).toBeTruthy();
  });
});

describe('without own songs', () => {
  test('it says that the invented ones play until some are added', async () => {
    await show();
    expect(screen.getByText(EMPTY)).toBeTruthy();
    expect(screen.queryByLabelText('Search your music')).toBeNull();
    expect(screen.queryByText(/take/)).toBeNull();
    expect(screen.queryByText('No songs found')).toBeNull();
  });

  test('it does not say so before the library is read', async () => {
    jest.mocked(library.start).mockReturnValue(new Promise(() => {}));
    await show();
    expect(screen.queryByText(EMPTY)).toBeNull();
    expect(screen.getByText('Your music')).toBeTruthy();
  });

  test('it does not say so if the library can’t be read', async () => {
    mockRead = false;
    await show();
    expect(screen.queryByText(EMPTY)).toBeNull();
  });

  test('with own songs it does not say so', async () => {
    await show([song()]);
    expect(screen.queryByText(EMPTY)).toBeNull();
  });
});

const addFiles = () => screen.getByRole('button', { name: 'Add files' });

const PICKED = [{ uri: 'file:///picked/a.mp3', name: 'a.mp3', bytes: 1, isCopy: true }];

describe('"Add files"', () => {
  test('is there with and without own songs, and is 48 high', async () => {
    await show();
    expect(addFiles()).toBe(screen.getByTestId('add-files'));
    expect(flat(addFiles().props.style).minHeight).toBeGreaterThanOrEqual(48);
    expect(flat(addFiles().props.style).minWidth).toBeGreaterThanOrEqual(48);
    await act(() => screen.unmount());
    await show([song()]);
    expect(addFiles()).toBeTruthy();
  });

  test('can’t be tapped again while the picker is open', async () => {
    let leave = () => {};
    jest.mocked(pickFiles).mockReturnValue(
      new Promise((resolve) => {
        leave = () => resolve([]);
      }),
    );
    await show();
    await fireEvent.press(addFiles());
    expect(addFiles().props.accessibilityState).toEqual({ disabled: true });
    await act(async () => leave());
    expect(addFiles().props.accessibilityState).toEqual({ disabled: false });
    expect(screen.queryByTestId('adding')).toBeNull();
  });

  test('puts the adding on top, and keeps a screen reader off what is under it', async () => {
    let end: (result: AddResult) => void = () => {};
    jest.mocked(pickFiles).mockResolvedValue(PICKED);
    jest.mocked(library.add).mockReturnValue(
      new Promise((resolve) => {
        end = resolve;
      }),
    );
    await show([song()]);
    await fireEvent.press(addFiles());

    expect(screen.getByTestId('adding')).toBeTruthy();
    const under = screen.getByTestId('music', { includeHiddenElements: true });
    expect(under.props.accessibilityElementsHidden).toBe(true);
    expect(under.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(screen.queryByText('a.mp3')).toBeNull();

    await act(async () => end({ added: [], skipped: [], cancelled: false }));
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));

    expect(screen.queryByTestId('adding')).toBeNull();
    expect(screen.getByTestId('music').props.accessibilityElementsHidden).toBe(false);
  });

  test('says when the files can’t be had', async () => {
    jest.mocked(pickFiles).mockRejectedValue(new Error('secret name.mp3'));
    await show();
    expect(screen.queryByText(/couldn’t be added/)).toBeNull();
    await fireEvent.press(addFiles());
    expect(screen.getByText('The files couldn’t be added. Try again.')).toBeTruthy();
    expect(screen.queryByText(/secret/)).toBeNull();

    jest.mocked(pickFiles).mockResolvedValue([]);
    await fireEvent.press(addFiles());
    expect(screen.queryByText(/couldn’t be added/)).toBeNull();
    await act(() => closeAdding());
  });
});

describe('adding that was cut short', () => {
  const LINE = /Adding music was cut short/;
  const cutShort = () => disk.files.set('adding-unfinished', '');
  const close = () =>
    screen.getByRole('button', { name: 'Close the note that adding was cut short' });

  test('is said on the screen', async () => {
    cutShort();
    await show([song()]);
    expect(screen.getByText(LINE)).toBeTruthy();
    expect(flat(close().props.style).minHeight).toBeGreaterThanOrEqual(48);
    expect(flat(close().props.style).minWidth).toBeGreaterThanOrEqual(48);
  });

  test('is not said otherwise', async () => {
    await show([song()]);
    expect(screen.queryByText(LINE)).toBeNull();
  });

  test('is said until the listener closes it, and not after', async () => {
    cutShort();
    await show();
    await act(() => screen.unmount());
    await show();
    expect(screen.getByText(LINE)).toBeTruthy();

    await fireEvent.press(close());

    expect(screen.queryByText(LINE)).toBeNull();
    expect(disk.files.has('adding-unfinished')).toBe(false);
  });

  test('is not said of the adding that goes on', async () => {
    let end: (result: AddResult) => void = () => {};
    jest.mocked(pickFiles).mockResolvedValue(PICKED);
    jest.mocked(library.add).mockReturnValue(
      new Promise((resolve) => {
        end = resolve;
      }),
    );
    await show();
    await fireEvent.press(addFiles());
    expect(screen.queryByText(LINE, { includeHiddenElements: true })).toBeNull();
    await act(async () => end({ added: [], skipped: [], cancelled: false }));
    expect(screen.queryByText(LINE, { includeHiddenElements: true })).toBeNull();
    await act(() => closeAdding());
  });
});

describe('for everyone', () => {
  const SONGS = () => [song({ unplayable: true }), song()];

  test('the screen is inside the safe area, and has a heading', async () => {
    await show(SONGS());
    expect(screen.getByTestId('music').type).toBe('RNCSafeAreaView');
    expect(screen.getByRole('header', { name: 'Your music' })).toBeTruthy();
  });

  test('the controls have a role and a name, and are 48 high', async () => {
    await show(SONGS());
    const back = screen.getByRole('button', { name: 'Back to player' });
    expect(back).toBe(screen.getByTestId('close-music'));
    expect(flat(back.props.style).minHeight).toBeGreaterThanOrEqual(48);
    expect(flat(back.props.style).minWidth).toBeGreaterThanOrEqual(48);
    expect(searchField().props.accessibilityRole).toBe('search');
    expect(flat(searchField().props.style).minHeight).toBeGreaterThanOrEqual(48);
  });

  test('text can grow, and nothing is cut off', async () => {
    await show(SONGS());
    const all = screen.container.queryAll(() => true);
    expect(all.length).toBeGreaterThan(5);
    for (const { props } of all) {
      expect(props.numberOfLines).toBeUndefined();
      expect(props.maxFontSizeMultiplier).toBeUndefined();
      expect(props.allowFontScaling).not.toBe(false);
      expect(flat(props.style).height).toBeUndefined();
      expect(flat(props.style).maxHeight).toBeUndefined();
    }
  });

  test.each(['light', 'dark'] as const)('text stands out in %s mode', async (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await show(SONGS());
    const background = flat(screen.getByTestId('music').props.style).backgroundColor;
    const texts = screen.container.queryAll(({ type }) => type === 'Text');
    expect(texts.length).toBeGreaterThan(5);
    for (const { props, parent } of texts) {
      // A button's text stands on the button, any other on the screen.
      const behind = flat(parent?.props.style).backgroundColor ?? background;
      expect(contrast(flat(props.style).color, behind)).toBeGreaterThanOrEqual(4.5);
    }
    const field = searchField();
    const behindField = flat(field.props.style).backgroundColor;
    expect(contrast(flat(field.props.style).color, behindField)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(field.props.placeholderTextColor, behindField)).toBeGreaterThanOrEqual(4.5);
  });

  test('light and dark differ', async () => {
    await show();
    const light = flat(screen.getByTestId('music').props.style).backgroundColor;
    jest.mocked(useColorScheme).mockReturnValue('dark');
    await show();
    expect(flat(screen.getByTestId('music').props.style).backgroundColor).not.toBe(light);
  });
});
