import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { readLibrary, type SongId, type StoredSong } from '@pocket-music-player/shared';
import { createHash } from 'node:crypto';
import { reportProblem } from '../report';
import { storeCover, unusedCovers } from './covers';
import { disk } from './fakeFiles';

jest.mock('expo-file-system', () => jest.requireActual('./fakeFiles'));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));

type Bounds = { maxWidth?: number; maxHeight?: number };
type Save = { format?: string; compress?: number };

/** The shared objects that were not yet released. */
let mockHeld = 0;
let mockSaveFails = false;
let mockSaved = 0;
const mockLoaded = jest.fn<(bounds: Bounds) => void>();
const mockSaveOptions = jest.fn<(options: Save) => void>();

// expo-image-manipulator 58, as far as the app uses it. A "picture" here is the text
// `picture <width>x<height> <which>`. Loading within bounds makes a larger picture smaller, keeping
// its proportions, and leaves any other as it is (ios/ImageDownsampling.swift and
// android/.../ImageDownsampling.kt).
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: (uri: string, bounds: Bounds = {}) => {
      const { disk: cache } = jest.requireActual<typeof import('./fakeFiles')>('./fakeFiles');
      mockLoaded(bounds);
      mockHeld += 1;
      return {
        release: () => (mockHeld -= 1),
        renderAsync: async () => {
          const [, width, height, which] =
            /^picture (\d+)x(\d+) (\w+)$/.exec(cache.files.get(uri) ?? '') ?? [];
          if (!which) throw new Error('Could not load the image');
          const { maxWidth = Infinity, maxHeight = Infinity } = bounds;
          const scale = Math.min(1, maxWidth / Number(width), maxHeight / Number(height));
          const size = [width, height].map((side) => Math.round(Number(side) * scale)).join('x');
          mockHeld += 1;
          return {
            release: () => (mockHeld -= 1),
            saveAsync: async (options: Save) => {
              mockSaveOptions(options);
              if (mockSaveFails) throw new Error('Could not write');
              const saved = `file:///cache/${(mockSaved += 1)}.jpg`;
              cache.files.set(saved, `jpeg ${size} ${which}`);
              return { uri: saved };
            },
          };
        },
      };
    },
  },
}));

const bytes = (text: string) => new TextEncoder().encode(text);
const picture = (size: string, which = 'a') => bytes(`picture ${size} ${which}`);
const pathOf = (content: Uint8Array) =>
  `covers/${createHash('sha256').update(content).digest('hex')}.jpg`;

/** Every file there is, the ones in the cache folder too. */
const onDisk = () => [...disk.files.keys()].sort();

const song = (n: number, cover?: string): StoredSong => {
  const id = `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;
  return {
    id,
    file: `music/${id}.mp3`,
    name: `${n}.mp3`,
    bytes: 100,
    hash: 'abc',
    addedAt: 1,
    title: `Song ${n}`,
    artist: 'Ada Vale',
    albumArtist: 'Ada Vale',
    album: 'Low Tide',
    seconds: 60,
    ...(cover && { cover }),
  };
};

beforeEach(() => {
  disk.reset();
  mockHeld = 0;
  mockSaved = 0;
  mockSaveFails = false;
  mockLoaded.mockClear();
  mockSaveOptions.mockClear();
  jest.mocked(reportProblem).mockClear();
});

describe('storeCover', () => {
  test('writes covers/<hash>.jpg and gives its path', async () => {
    const source = picture('1200x1200');

    const path = await storeCover(source);

    expect(path).toBe(pathOf(source));
    expect(disk.files.get(pathOf(source))).toBe('jpeg 600x600 a');
    expect(mockSaveOptions).toHaveBeenCalledWith({ format: 'jpeg', compress: 0.8 });
    // Nothing is left of the work in the cache folder.
    expect(onDisk()).toEqual([path]);
    expect(mockHeld).toBe(0);
  });

  test('gives a path that the stored library takes', async () => {
    const cover = await storeCover(picture('10x10'));

    const library = JSON.stringify({ version: 1, songs: [song(1, cover)], adding: false });

    expect(readLibrary(library).ok).toBe(true);
  });

  test.each([
    ['1200x800', '600x400'],
    ['400x2000', '120x600'],
    ['600x600', '600x600'],
    ['300x200', '300x200'],
    ['1x1', '1x1'],
  ])('makes a picture of %s one of %s, never a larger one', async (from, to) => {
    const path = await storeCover(picture(from));

    expect(disk.files.get(path ?? '')).toBe(`jpeg ${to} a`);
    // The bounds go to the decoder, so that a huge picture is never whole in memory.
    expect(mockLoaded).toHaveBeenCalledWith({ maxWidth: 600, maxHeight: 600 });
  });

  test('gives the same file for the same picture again, and does the work once', async () => {
    const first = await storeCover(picture('900x900'));
    const again = await storeCover(picture('900x900'));

    expect(again).toBe(first);
    expect(mockLoaded).toHaveBeenCalledTimes(1);
    expect(onDisk()).toEqual([first]);
  });

  test('gives the same file for the same picture twice at once', async () => {
    const source = picture('900x900');

    const paths = await Promise.all([storeCover(source), storeCover(source)]);

    expect(paths).toEqual([pathOf(source), pathOf(source)]);
    expect(onDisk()).toEqual([pathOf(source)]);
  });

  test('gives different pictures their own files', async () => {
    const one = await storeCover(picture('900x900', 'one'));
    const two = await storeCover(picture('900x900', 'two'));

    expect(one).not.toBe(two);
    expect(onDisk()).toEqual([one, two].sort());
  });

  test('gives no cover for a picture that can not be read', async () => {
    await expect(storeCover(bytes('not a picture'))).resolves.toBeUndefined();

    expect(onDisk()).toEqual([]);
    expect(mockHeld).toBe(0);
    expect(reportProblem).toHaveBeenCalledWith({ code: 'cover-failed', format: 'jpg' });
  });

  test.each([
    ['the phone is full', () => (disk.room = 5)],
    ['the small picture can not be saved', () => (mockSaveFails = true)],
    [
      'it can not be moved into place',
      () =>
        (disk.before = (operation) => {
          if (operation === 'rename') throw new Error('Refused');
        }),
    ],
  ])('gives no cover and leaves nothing behind when %s', async (_why, arrange) => {
    arrange();

    await expect(storeCover(picture('900x900'))).resolves.toBeUndefined();

    expect(onDisk()).toEqual([]);
    expect(mockHeld).toBe(0);
    expect(reportProblem).toHaveBeenCalledWith({ code: 'cover-failed', format: 'jpg' });
  });

  test('keeps the cover when the work in the cache folder can not be cleared away', async () => {
    disk.before = (operation) => {
      if (operation === 'remove') throw new Error('Refused');
    };
    const source = picture('900x900');

    await expect(storeCover(source)).resolves.toBe(pathOf(source));

    expect(reportProblem).toHaveBeenCalledWith({ code: 'delete-failed', format: 'jpg' });
  });
});

describe('unusedCovers', () => {
  test('names nothing before there is a cover', () => {
    expect(unusedCovers([song(1)])).toEqual([]);
  });

  test('names the files that no song has', async () => {
    const shared = await storeCover(picture('10x10', 'shared'));
    const gone = await storeCover(picture('10x10', 'gone'));
    const other = await storeCover(picture('10x10', 'other'));

    const unused = unusedCovers([song(1, shared), song(2, shared), song(3)]);

    expect(unused.sort()).toEqual([gone, other].sort());
    // It only names them: removing is the caller's.
    expect(onDisk()).toEqual([shared, gone, other].sort());
  });

  test('names every file once no song is left, and none while each has its song', async () => {
    const one = await storeCover(picture('10x10', 'one'));
    const two = await storeCover(picture('10x10', 'two'));

    expect(unusedCovers([]).sort()).toEqual([one, two].sort());
    expect(unusedCovers([song(1, one), song(2, two)])).toEqual([]);
  });
});
