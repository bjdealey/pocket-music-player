import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { SongId } from '@pocket-music-player/shared';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { createElement } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import { disk } from '../library/fakeFiles';
import { type AddOptions, type AddResult, library, type PickedFile } from '../library/library';
import { pickFiles } from '../library/pick';
import { reportProblem } from '../report';
import { Adding, addMusic, closeAdding } from './Adding';
import { contrast } from './contrast';

jest.mock('expo-file-system', () => jest.requireActual('../library/fakeFiles'));
jest.mock('../library/library', () => ({ library: { add: jest.fn() } }));
jest.mock('../library/pick', () => ({ pickFiles: jest.fn() }));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(),
  deactivateKeepAwake: jest.fn(),
}));

/** The adding that is going on: what it was given, and its end. */
type Call = {
  files: readonly PickedFile[];
  options: AddOptions;
  end: (result?: Partial<AddResult>) => Promise<void>;
  fail: () => Promise<void>;
};
let call: Call | undefined;
let run: Promise<void> | undefined;

beforeEach(() => {
  jest.clearAllMocks();
  disk.reset();
  call = undefined;
  run = undefined;
  jest.mocked(useColorScheme).mockReturnValue('light');
  jest.mocked(activateKeepAwakeAsync).mockResolvedValue(undefined);
  jest.mocked(deactivateKeepAwake).mockResolvedValue(undefined);
  jest.mocked(library.add).mockImplementation(
    (files, options) =>
      new Promise<AddResult>((resolve, reject) => {
        const end = async (result: Partial<AddResult> = {}) => {
          call = undefined;
          await act(async () => {
            resolve({ added: [], skipped: [], cancelled: false, ...result });
            await run;
          });
        };
        const fail = async () => {
          call = undefined;
          await act(async () => {
            reject(new Error('secret name.mp3'));
            await run;
          });
        };
        call = { files, options, end, fail };
      }),
  );
});

// The work is held by the module, so each test leaves it done and closed.
afterEach(async () => {
  await call?.end();
  await act(() => closeAdding());
});

const picked = (count: number): PickedFile[] =>
  Array.from({ length: count }, (_, i) => ({
    uri: `file:///picked/${i}.mp3`,
    name: `${i}.mp3`,
    bytes: 100,
    isCopy: true,
  }));

const ids = (count: number) => Array.from({ length: count }, (_, i) => `id-${i}` as SongId);

/** Renders the screen, and has so many files picked and their adding begun. */
async function begin(count = 25) {
  jest.mocked(pickFiles).mockResolvedValue(picked(count));
  await render(createElement(Adding));
  await start();
}

async function start() {
  await act(async () => {
    run = addMusic();
  });
}

async function progress(done: number) {
  const { files, options } = call!;
  await act(() => options.onProgress(done, files.length));
}

const announced = () =>
  jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls.map(([text]) => text);

const flat = (style: unknown): Record<string, unknown> =>
  Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

describe('before anything is picked', () => {
  test('nothing is shown', async () => {
    await render(createElement(Adding));
    expect(screen.queryByTestId('adding')).toBeNull();
  });

  test('leaving the picker adds nothing and shows nothing', async () => {
    await begin(0);
    expect(library.add).not.toHaveBeenCalled();
    expect(activateKeepAwakeAsync).not.toHaveBeenCalled();
    expect(screen.queryByTestId('adding')).toBeNull();
  });

  test('a second tap does not open a second picker', async () => {
    let leave = () => {};
    jest.mocked(pickFiles).mockReturnValue(
      new Promise((resolve) => {
        leave = () => resolve([]);
      }),
    );
    await render(createElement(Adding));
    await act(async () => {
      void addMusic();
      void addMusic();
    });
    expect(pickFiles).toHaveBeenCalledTimes(1);
    await act(async () => leave());
  });
});

describe('while files are added', () => {
  test('it says how many are done of all', async () => {
    await begin(25);
    expect(screen.getByTestId('adding')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Adding music' })).toBeTruthy();
    expect(screen.getByText('0 of 25 files')).toBeTruthy();

    await progress(3);
    expect(screen.getByText('3 of 25 files')).toBeTruthy();
    const bar = screen.getByRole('progressbar', { name: 'Adding music' });
    expect(bar.props.accessibilityValue).toEqual({ min: 0, max: 25, now: 3 });
  });

  test('the picked files are what is added', async () => {
    await begin(2);
    expect(call!.files).toEqual(picked(2));
  });

  test('a single file is "1 file"', async () => {
    await begin(1);
    expect(screen.getByText('0 of 1 file')).toBeTruthy();
  });

  test('Cancel stops it, and says that it waits for the present file', async () => {
    await begin();
    expect(call!.options.signal.aborted).toBe(false);

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(call!.options.signal.aborted).toBe(true);
    const button = screen.getByTestId('cancel-adding');
    expect(screen.getByText('Stopping after this file…')).toBeTruthy();
    expect(button.props.accessibilityState).toEqual({ disabled: true });
    // Progress that comes after does not bring Cancel back.
    await progress(1);
    expect(screen.getByText('Stopping after this file…')).toBeTruthy();
  });

  test('nothing but Cancel stops it', async () => {
    await begin();
    await progress(24);
    expect(call!.options.signal.aborted).toBe(false);
  });

  test('another adding is not begun', async () => {
    await begin();
    await act(async () => {
      await addMusic();
    });
    expect(pickFiles).toHaveBeenCalledTimes(1);
  });

  test('it is still shown when the screen is opened again', async () => {
    jest.mocked(pickFiles).mockResolvedValue(picked(25));
    const first = await render(createElement(Adding));
    await start();
    await progress(5);
    await first.unmount();

    await render(createElement(Adding));
    expect(screen.getByText('5 of 25 files')).toBeTruthy();
  });
});

describe('at the end', () => {
  test('it names the number added', async () => {
    await begin();
    await call!.end({ added: ids(25) });
    expect(screen.getByTestId('adding')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Music added' })).toBeTruthy();
    expect(screen.getByText('Added 25 songs.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(screen.queryByText(/skipped/)).toBeNull();
  });

  test.each([
    [0, 'Added no songs.'],
    [1, 'Added 1 song.'],
  ])('%i added is said as it is', async (count, text) => {
    await begin();
    await call!.end({ added: ids(count) });
    expect(screen.getByText(text)).toBeTruthy();
  });

  test('it names each skipped file with its reason in words', async () => {
    await begin(5);
    await call!.end({
      added: ids(1),
      skipped: [
        { name: 'notes.txt', reason: 'notMusic' },
        { name: 'again.mp3', reason: 'alreadyThere' },
        { name: 'big.flac', reason: 'noSpace' },
        { name: 'broken.wav', reason: 'cantRead' },
      ],
    });
    expect(screen.getByText('4 files were skipped:')).toBeTruthy();
    const rows = screen.getAllByTestId('skipped-file');
    expect(rows).toHaveLength(4);
    expect(rows.every((row) => row.props.accessible)).toBe(true);
    for (const [name, reason] of [
      ['notes.txt', 'Not an MP3, M4A, FLAC or WAV file'],
      ['again.mp3', 'Already in your music'],
      ['big.flac', 'Not enough space on the phone'],
      ['broken.wav', 'The file couldn’t be read or copied'],
    ]) {
      expect(screen.getByText(name!)).toBeTruthy();
      expect(screen.getByText(reason!)).toBeTruthy();
    }
  });

  test('one skipped file is "1 file"', async () => {
    await begin(1);
    await call!.end({ skipped: [{ name: 'a.txt', reason: 'notMusic' }] });
    expect(screen.getByText('1 file was skipped:')).toBeTruthy();
  });

  test('two skipped files of one name are both named', async () => {
    await begin(2);
    await call!.end({
      skipped: [
        { name: 'a.mp3', reason: 'alreadyThere' },
        { name: 'a.mp3', reason: 'alreadyThere' },
      ],
    });
    expect(screen.getAllByText('a.mp3')).toHaveLength(2);
  });

  test('a cancelled adding says so, with what was added', async () => {
    await begin();
    await fireEvent.press(screen.getByTestId('cancel-adding'));
    await call!.end({ added: ids(3), cancelled: true });
    expect(screen.getByRole('header', { name: 'Adding cancelled' })).toBeTruthy();
    expect(screen.getByText('Added 3 songs.')).toBeTruthy();
  });

  test('Done closes it', async () => {
    await begin();
    await call!.end();
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByTestId('adding')).toBeNull();
  });

  test('it can’t be closed while files are added', async () => {
    await begin();
    await act(() => closeAdding());
    expect(screen.getByTestId('adding')).toBeTruthy();
  });

  test('should the adding fail, it closes and nothing of the error goes on', async () => {
    await begin();
    await call!.fail();
    expect(screen.queryByTestId('adding')).toBeNull();
    expect(jest.mocked(reportProblem).mock.calls).toEqual([
      [{ code: 'add-failed', format: 'other' }],
    ]);
  });
});

describe('the screen is kept awake', () => {
  test('from before the first file until the end', async () => {
    await begin();
    expect(activateKeepAwakeAsync).toHaveBeenCalledTimes(1);
    expect(jest.mocked(activateKeepAwakeAsync).mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(library.add).mock.invocationCallOrder[0]!,
    );
    await progress(24);
    expect(deactivateKeepAwake).not.toHaveBeenCalled();

    await call!.end();

    expect(deactivateKeepAwake).toHaveBeenCalledTimes(1);
    expect(jest.mocked(deactivateKeepAwake).mock.calls[0]).toEqual(
      jest.mocked(activateKeepAwakeAsync).mock.calls[0],
    );
  });

  test('not after an adding that fails', async () => {
    await begin();
    await call!.fail();
    expect(deactivateKeepAwake).toHaveBeenCalledTimes(1);
  });

  test('and where the phone refuses, the files are added all the same', async () => {
    jest.mocked(activateKeepAwakeAsync).mockRejectedValue(new Error('no'));
    jest.mocked(deactivateKeepAwake).mockRejectedValue(new Error('no'));
    await begin();
    await call!.end({ added: ids(25) });
    expect(screen.getByText('Added 25 songs.')).toBeTruthy();
  });

  test.each([
    ['to stay awake', activateKeepAwakeAsync],
    ['to let the screen sleep again', deactivateKeepAwake],
  ])('a refusal %s is reported, without its text', async (_, refused) => {
    jest.mocked(refused).mockRejectedValue(new Error('secret name.mp3'));
    await begin();
    await call!.end({ added: ids(25) });
    expect(screen.getByText('Added 25 songs.')).toBeTruthy();
    expect(jest.mocked(reportProblem).mock.calls).toEqual([
      [{ code: 'awake-failed', format: 'other' }],
    ]);
  });

  test('nothing is reported where the phone does as asked', async () => {
    await begin();
    await call!.end({ added: ids(25) });
    expect(reportProblem).not.toHaveBeenCalled();
  });
});

describe('a screen reader', () => {
  test('hears the progress at each 10%, and then the end', async () => {
    await begin(25);
    for (let done = 1; done <= 25; done++) await progress(done);
    expect(announced()).toEqual([
      '3 of 25 files, 10%',
      '5 of 25 files, 20%',
      '8 of 25 files, 30%',
      '10 of 25 files, 40%',
      '13 of 25 files, 50%',
      '15 of 25 files, 60%',
      '18 of 25 files, 70%',
      '20 of 25 files, 80%',
      '23 of 25 files, 90%',
    ]);

    await call!.end({ added: ids(24), skipped: [{ name: 'a.txt', reason: 'notMusic' }] });
    expect(announced()).toHaveLength(10);
    expect(announced()[9]).toBe('Music added. Added 24 songs. 1 file was skipped.');
  });

  test('hears each of a few files once', async () => {
    await begin(3);
    await progress(1);
    await progress(2);
    await progress(3);
    expect(announced()).toEqual(['1 of 3 files, 30%', '2 of 3 files, 60%']);
  });

  test('hears that it was cancelled', async () => {
    await begin();
    await call!.end({ added: ids(2), cancelled: true });
    expect(announced()).toEqual(['Adding cancelled. Added 2 songs.']);
  });

  test('hears that the picker failed', async () => {
    jest.mocked(pickFiles).mockRejectedValue(new Error('secret name.mp3'));
    await render(createElement(Adding));
    await start();
    expect(announced()).toEqual(['The files couldn’t be added. Try again.']);
  });

  test('hears that the adding failed part of the way', async () => {
    await begin(25);
    await progress(3);
    await call!.fail();
    expect(announced()).toEqual(['3 of 25 files, 10%', 'The files couldn’t be added. Try again.']);
  });

  test('is kept to this screen', async () => {
    await begin();
    expect(screen.getByTestId('adding').props.accessibilityViewIsModal).toBe(true);
  });
});

describe('the line that adding was cut short', () => {
  const note = () => disk.files.has('adding-unfinished');

  test('is noted while files are added, and not after', async () => {
    await begin();
    // Should the app end now, this is what the next start finds.
    expect(note()).toBe(true);
    await call!.end();
    expect(note()).toBe(false);
  });

  test('a note that was not closed outlives a further adding', async () => {
    disk.files.set('adding-unfinished', '');
    await begin();
    await call!.end();
    expect(note()).toBe(true);
  });

  test('files are added also where no note can be written', async () => {
    disk.room = 0;
    disk.before = (operation) => {
      if (operation === 'empty') throw new Error('No space left');
    };
    await begin();
    await call!.end({ added: ids(1) });
    expect(screen.getByText('Added 1 song.')).toBeTruthy();
    expect(reportProblem).toHaveBeenCalledWith({ code: 'write-failed', format: 'other' });
  });
});

describe('for everyone', () => {
  const SKIPPED: AddResult['skipped'] = [{ name: 'a.txt', reason: 'notMusic' }];

  async function bothSteps(check: () => void) {
    await begin();
    check();
    await call!.end({ added: ids(1), skipped: SKIPPED });
    check();
  }

  test('text can grow, nothing is cut off, and all of it scrolls', async () => {
    await bothSteps(() => {
      const all = screen.getByTestId('adding').queryAll(() => true);
      expect(all.length).toBeGreaterThan(5);
      for (const { props } of all) {
        expect(props.numberOfLines).toBeUndefined();
        expect(props.maxFontSizeMultiplier).toBeUndefined();
        expect(props.allowFontScaling).not.toBe(false);
        expect(flat(props.style).height).toBeUndefined();
        expect(flat(props.style).maxHeight).toBeUndefined();
      }
      // The heading and the button are inside what scrolls.
      const [scroll] = screen
        .getByTestId('adding')
        .queryAll(({ type }) => type === 'RCTScrollView');
      expect(scroll!.queryAll(({ props }) => props.accessibilityRole === 'header')).toHaveLength(1);
      expect(scroll!.queryAll(({ props }) => props.accessibilityRole === 'button')).toHaveLength(1);
    });
  });

  test('the buttons are 48 high and wide', async () => {
    await bothSteps(() => {
      const { style } = screen.getByRole('button').props;
      expect(flat(style).minHeight).toBeGreaterThanOrEqual(48);
      expect(flat(style).minWidth).toBeGreaterThanOrEqual(48);
    });
  });

  test.each(['light', 'dark'] as const)('text stands out in %s mode', async (scheme) => {
    jest.mocked(useColorScheme).mockReturnValue(scheme);
    await bothSteps(() => {
      const whole = screen.getByTestId('adding');
      const background = flat(whole.props.style).backgroundColor;
      const texts = whole.queryAll(({ type }) => type === 'Text');
      expect(texts.length).toBeGreaterThan(2);
      for (const { props, parent } of texts) {
        const behind = flat(parent?.props.style).backgroundColor ?? background;
        expect(contrast(flat(props.style).color, behind)).toBeGreaterThanOrEqual(4.5);
      }
    });
  });
});
