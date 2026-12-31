import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { SongId, StoredSong } from '@pocket-music-player/shared';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { impactAsync } from 'expo-haptics';
import { router } from 'expo-router';
import { createElement } from 'react';
import { Alert, type AlertButton, AppState, useColorScheme } from 'react-native';
import { disk } from '../library/fakeFiles';
import { type AddResult, library } from '../library/library';
import { pickFiles } from '../library/pick';
import type { Controller } from '../page/controller';
import { createFeel } from '../playback/feel';
import { failsAsRehearsed } from '../page/rehearsal';
import { closeAdding } from './Adding';
import { contrast } from './contrast';
import { Music } from './Music';

let mockSongs: readonly StoredSong[] = [];
let mockRead = true;
const mockListeners = new Set<() => void>();
/** The app's one, made anew for each test, and again where a test starts the app again. */
let mockController: Controller;
jest.mock('../page/controller', () => ({
  get controller() {
    return mockController;
  },
}));
jest.mock('expo-audio', () => ({ createAudioPlaylist: jest.fn(), setAudioModeAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({
  ...(jest.requireActual('expo-haptics') as object),
  impactAsync: jest.fn(async () => {}),
}));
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
    remove: jest.fn(),
    songs: () => mockSongs,
    subscribe: (hear: () => void) => {
      mockListeners.add(hear);
      return () => mockListeners.delete(hear);
    },
  },
}));

const makeNoise = jest.fn();

/** The app's side as at a start of the app, with the real taps and switches. */
function startApp() {
  const { createController } =
    jest.requireActual<typeof import('../page/controller')>('../page/controller');
  let time = 0;
  mockController = createController({
    playlist: () => {
      throw new Error('No music in these tests');
    },
    askToNotify: async () => {},
    library,
    noises: { load: async () => {}, make: makeNoise },
    // Each look at the clock finds it further on, so that no click comes too soon.
    feel: createFeel(() => (time += 100)),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener');
  startApp();
  mockSongs = [];
  mockRead = true;
  mockListeners.clear();
  disk.reset();
  jest.mocked(library.start).mockResolvedValue(undefined);
  jest.mocked(library.remove).mockResolvedValue(true);
  jest.mocked(useColorScheme).mockReturnValue('light');
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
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
    const switches = screen.getAllByRole('switch');
    expect(switches).toHaveLength(2);
    for (const { props } of switches) {
      expect(flat(props.style).minHeight).toBeGreaterThanOrEqual(48);
    }
  });

  test('a switch’s name wraps beside it at the largest text', async () => {
    await show();
    for (const name of ['Show buttons', 'Feel clicks']) {
      expect(flat(screen.getByText(name).props.style).flexShrink).toBe(1);
    }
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

/** The question that was asked last, with its buttons by their texts. */
function asked() {
  const [title, message, buttons = [], options] = jest.mocked(Alert.alert).mock.lastCall ?? [];
  const button = (text: string): AlertButton => {
    const found = buttons.find((one) => one.text === text);
    if (!found) throw new Error(`No button ${text}`);
    return found;
  };
  return { title, message, texts: buttons.map(({ text }) => text), button, options };
}

const answer = (text: string) => act(async () => asked().button(text).onPress?.());

const removed = () => jest.mocked(library.remove).mock.calls.map(([ids]) => [...ids]);

/** The library without these songs, as the screen hears of it. */
async function leave(...ids: SongId[]) {
  mockSongs = mockSongs.filter((one) => !ids.includes(one.id));
  await act(() => mockListeners.forEach((hear) => hear()));
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

describe('removing a song', () => {
  const SONGS = () => [song({ title: 'First' }), song({ title: 'Second' })];
  const rowAction = (actionName: string) =>
    fireEvent(screen.getAllByTestId('song-row')[1]!, 'accessibilityAction', {
      nativeEvent: { actionName },
    });

  test('is offered by a button in each row, which is large enough to hit', async () => {
    await show(SONGS());
    for (const [index, title] of ['First', 'Second'].entries()) {
      const row = screen.getAllByTestId('song-row')[index]!;
      const button = within(row).getByRole('button', { name: `Remove ${title}` });
      expect(flat(button.props.style).minHeight).toBeGreaterThanOrEqual(48);
      expect(flat(button.props.style).minWidth).toBeGreaterThanOrEqual(48);
    }
  });

  test('is an action of the row for screen readers, which hear the song alone', async () => {
    await show([song({ title: 'Broken', artist: 'Ann', unplayable: true })]);
    const { props } = screen.getByTestId('song-row');
    expect(props.accessible).toBe(true);
    expect(props.accessibilityLabel).toBe("Broken, Ann, Can't be played");
    expect(props.accessibilityActions).toEqual([{ name: 'remove', label: 'Remove' }]);
  });

  test('asks first', async () => {
    await show(SONGS());
    await press('Remove Second');
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(asked().title).toBe('Remove “Second”?');
    expect(asked().message).toMatch(/copy is deleted.*not touched/);
    expect(asked().texts).toEqual(['Cancel', 'Remove']);
    expect(asked().button('Cancel').style).toBe('cancel');
    expect(asked().button('Remove').style).toBe('destructive');
    expect(removed()).toEqual([]);
  });

  test('changes nothing with Cancel, or with Android’s Back', async () => {
    await show(SONGS());
    await press('Remove Second');
    await answer('Cancel');
    expect(removed()).toEqual([]);
    expect(titles()).toEqual(['First', 'Second']);
    expect(asked().options).toEqual({ cancelable: true });
  });

  test('removes that song alone once it is confirmed', async () => {
    const songs = SONGS();
    await show(songs);
    await press('Remove Second');
    await answer('Remove');
    expect(removed()).toEqual([[songs[1]!.id]]);
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  test('by a screen reader’s action asks the same', async () => {
    const songs = SONGS();
    await show(songs);
    await rowAction('remove');
    expect(asked().title).toBe('Remove “Second”?');
    expect(removed()).toEqual([]);
    await answer('Remove');
    expect(removed()).toEqual([[songs[1]!.id]]);
  });

  test('is not asked for by another action', async () => {
    await show(SONGS());
    await rowAction('activate');
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  test('that fails is said', async () => {
    jest.mocked(library.remove).mockResolvedValue(false);
    await show(SONGS());
    await press('Remove First');
    await answer('Remove');
    expect(asked().title).toBe('Not removed');
  });
});

describe('“Remove all”', () => {
  const SONGS = () => ['One', 'Two', 'Three'].map((title) => song({ title }));

  test('names the number of songs, and asks first', async () => {
    await show(SONGS());
    await press('Remove all 3 songs');
    expect(asked().title).toBe('Remove all 3 songs?');
    expect(asked().message).toMatch(/copies are deleted.*not touched/);
    expect(asked().texts).toEqual(['Cancel', 'Remove']);
    expect(removed()).toEqual([]);
    await answer('Cancel');
    expect(removed()).toEqual([]);
    expect(titles()).toHaveLength(3);
  });

  test('removes every song, also those that a search hides', async () => {
    const songs = SONGS();
    await show(songs);
    await search('two');
    await press('Remove all 3 songs');
    await answer('Remove');
    expect(removed()).toEqual([songs.map(({ id }) => id)]);
  });

  test('speaks of one song as one', async () => {
    await show([song()]);
    await press('Remove all (1 song)');
    expect(asked().title).toBe('Remove all (1 song)?');
  });

  test('is not there without songs', async () => {
    await show();
    expect(screen.queryByText(/Remove/)).toBeNull();
  });

  test('leaves the screen saying that the invented songs play', async () => {
    const songs = SONGS();
    await show(songs);
    await press('Remove all 3 songs');
    await answer('Remove');
    await leave(...songs.map(({ id }) => id));
    expect(screen.getByText(EMPTY)).toBeTruthy();
    expect(screen.queryByText(/Remove/)).toBeNull();
  });
});

/** For every read and save to be done, and the screen to show it. */
const settle = () => act(() => new Promise<void>((resolve) => setImmediate(resolve)));

describe('the switches', () => {
  const buttons = () => screen.getByRole('switch', { name: 'Show buttons' });
  const feel = () => screen.getByRole('switch', { name: 'Feel clicks' });
  const checked = () => [buttons(), feel()].map((it) => it.props.accessibilityState.checked);
  /** The system's own switches, which a finger can also hit. */
  const native = () => screen.container.queryAll(({ type }) => type === 'RCTSwitch');

  async function open() {
    await show();
    await settle();
  }

  const onDisk = () => JSON.parse(disk.files.get('player.json') ?? 'null') as unknown;

  /** A click of the wheel, as the page tells of it. */
  const click = () =>
    mockController.hear({ type: 'noise', name: 'click', heard: true, felt: true });

  async function restart() {
    await act(() => screen.unmount());
    startApp();
    await open();
  }

  test('are two, each with its role, name and state: "Show buttons" off, "Feel clicks" on', async () => {
    await open();
    expect(screen.getAllByRole('switch')).toHaveLength(2);
    expect(checked()).toEqual([false, true]);
    expect(buttons()).toBe(screen.getByTestId('show-buttons'));
    expect(feel()).toBe(screen.getByTestId('feel-clicks'));
    expect(native().map((it) => it.props.value)).toEqual([false, true]);
  });

  test('are read out as one each, without the system’s switch beside it', async () => {
    await open();
    expect(native()).toHaveLength(2);
    for (const it of native()) {
      expect(it.props.accessible).toBe(false);
      expect(it.props.importantForAccessibility).toBe('no-hide-descendants');
    }
  });

  test('are turned by a touch of the row, and by the system’s switch', async () => {
    await open();
    await fireEvent.press(buttons());
    expect(checked()).toEqual([true, true]);
    await fireEvent(native()[1]!, 'valueChange', false);
    expect(checked()).toEqual([true, false]);
    await fireEvent.press(buttons());
    expect(checked()).toEqual([false, false]);
  });

  test('tell the player at once that the buttons show', async () => {
    await open();
    const hear = jest.fn();
    mockController.switches.subscribe(hear);
    await fireEvent.press(buttons());
    expect(hear).toHaveBeenCalled();
    expect(mockController.showsButtons()).toBe(true);
  });

  test('are saved in player.json, and are the same after a restart', async () => {
    await open();
    await fireEvent.press(buttons());
    await fireEvent.press(feel());
    await settle();
    expect(onDisk()).toMatchObject({ version: 1, feel: false, buttons: true });
    await restart();
    expect(checked()).toEqual([true, false]);
  });

  test('"Feel clicks" turns all taps off and on again, and the sounds stay', async () => {
    await open();
    click();
    expect(impactAsync).toHaveBeenCalledTimes(1);

    await fireEvent.press(feel());
    click();
    mockController.hear({ type: 'noise', name: 'hold', heard: true, felt: true });
    expect(impactAsync).toHaveBeenCalledTimes(1);
    expect(makeNoise.mock.calls).toEqual([['click'], ['click'], ['hold']]);

    await fireEvent.press(feel());
    click();
    expect(impactAsync).toHaveBeenCalledTimes(2);
  });

  test('"Feel clicks" off holds from the start of a page, before this screen is opened', async () => {
    disk.files.set(
      'player.json',
      JSON.stringify({ version: 1, site: null, player: null, feel: false, buttons: false }),
    );
    await mockController.fromApp();
    click();
    expect(impactAsync).not.toHaveBeenCalled();
    expect(makeNoise).toHaveBeenCalledTimes(1);
  });
});

describe('the row "Rehearse a failed start"', () => {
  const environment = process.env.EXPO_PUBLIC_ENVIRONMENT;
  const setEnvironment = (name: string | undefined) => {
    if (name === undefined) delete process.env.EXPO_PUBLIC_ENVIRONMENT;
    else process.env.EXPO_PUBLIC_ENVIRONMENT = name;
  };
  afterEach(() => setEnvironment(environment));

  const row = () => screen.queryByRole('button', { name: 'Rehearse a failed start' });

  test.each([undefined, '', 'development', 'production', 'Preview'])(
    'is not in a build whose environment is %p',
    async (name) => {
      setEnvironment(name);
      await show([song()]);
      expect(row()).toBeNull();
      expect(screen.queryByText(/rehearse/i)).toBeNull();
    },
  );

  test('ends the screen of a preview build, and is 48 high and wide', async () => {
    setEnvironment('preview');
    await show([song()]);
    expect(row()).toBe(screen.getByTestId('rehearse-failed-start'));
    expect(flat(row()?.props.style).minHeight).toBeGreaterThanOrEqual(48);
    expect(flat(row()?.props.style).minWidth).toBeGreaterThanOrEqual(48);
    const texts = screen.container.queryAll(({ type }) => type === 'Text');
    expect(texts.at(-1)?.props.children).toBe('Rehearse a failed start');
  });

  test('makes the next two starts fail, and goes to the player', async () => {
    setEnvironment('preview');
    const dismiss = jest.spyOn(router, 'dismissTo').mockImplementation(() => {});
    await show();
    expect(failsAsRehearsed()).toBe(false);
    await fireEvent.press(screen.getByTestId('rehearse-failed-start'));
    expect([failsAsRehearsed(), failsAsRehearsed(), failsAsRehearsed()]).toEqual([
      true,
      true,
      false,
    ]);
    expect(dismiss.mock.calls).toEqual([['/']]);
    dismiss.mockRestore();
  });
});
