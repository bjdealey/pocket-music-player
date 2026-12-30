import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { WAV_RATE } from '@pocket-music-player/shared';
import { getDocumentAsync, type DocumentPickerAsset } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { disk } from './fakeFiles';
import { pickFiles } from './pick';

jest.mock('expo-file-system', () => jest.requireActual('./fakeFiles'));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));

const picker = jest.mocked(getDocumentAsync);
const environment = process.env.EXPO_PUBLIC_ENVIRONMENT;

function setEnvironment(name: string | undefined): void {
  if (name === undefined) delete process.env.EXPO_PUBLIC_ENVIRONMENT;
  else process.env.EXPO_PUBLIC_ENVIRONMENT = name;
}

const asset = (name: string, size?: number): DocumentPickerAsset => ({
  uri: `content://media/${name}`,
  name,
  ...(size !== undefined && { size }),
  lastModified: 0,
});

const answers = (...assets: DocumentPickerAsset[]) =>
  picker.mockResolvedValue({ canceled: false, assets });

beforeEach(() => {
  disk.reset();
  picker.mockReset();
  setEnvironment(undefined);
});

afterEach(() => {
  setEnvironment(environment);
  jest.restoreAllMocks();
});

describe("the phone's picker", () => {
  test('is opened for several audio files, which it is not to copy to the cache', async () => {
    answers(asset('a.mp3', 3));

    await pickFiles();

    expect(picker).toHaveBeenCalledTimes(1);
    expect(picker).toHaveBeenCalledWith({
      type: ['audio/*', 'application/x-flac'],
      multiple: true,
      copyToCacheDirectory: false,
    });
  });

  test('gives an empty list when it is left', async () => {
    picker.mockResolvedValue({ canceled: true, assets: null });

    expect(await pickFiles()).toEqual([]);
  });

  test.each([
    ['ios', true],
    ['android', false],
  ] as const)('on %s gives the files with isCopy %s', async (system, isCopy) => {
    jest.replaceProperty(Platform, 'OS', system);
    answers(asset('a.mp3', 3), asset('b.flac', 5));

    expect(await pickFiles()).toEqual([
      { uri: 'content://media/a.mp3', name: 'a.mp3', bytes: 3, isCopy },
      { uri: 'content://media/b.flac', name: 'b.flac', bytes: 5, isCopy },
    ]);
  });

  test('gives no size for a file whose size it does not know', async () => {
    answers(asset('a.mp3'), { ...asset('b.mp3'), size: null as unknown as number });

    expect((await pickFiles()).map(({ bytes }) => bytes)).toEqual([null, null]);
  });
});

describe('in a preview build', () => {
  beforeEach(() => setEnvironment('preview'));

  test('25 files are made instead of opening the picker', async () => {
    const files = await pickFiles();

    expect(picker).not.toHaveBeenCalled();
    expect(files).toHaveLength(25);
    expect(new Set(files.map(({ name }) => name)).size).toBe(25);
    expect(new Set(files.map(({ uri }) => uri)).size).toBe(25);
  });

  test('each is a WAV file of its own, so that none counts as already there', async () => {
    const files = await pickFiles();

    const hashes = await Promise.all(files.map(({ uri }) => new File(uri).digest('SHA-256')));

    expect(new Set(hashes).size).toBe(25);
  });

  test('each is half a minute of sound with its header, in the cache folder', async () => {
    for (const { uri, name, bytes, isCopy } of await pickFiles()) {
      const content = Buffer.from(await new File(uri).text(), 'latin1');

      expect(uri).toBe(`file:///cache/picked/${name}`);
      expect(name).toMatch(/\.wav$/);
      expect(content.toString('latin1', 0, 4)).toBe('RIFF');
      expect(content.toString('latin1', 8, 12)).toBe('WAVE');
      expect(content.readUInt32LE(40)).toBe(30 * WAV_RATE * 2);
      expect(content.length).toBe(44 + 30 * WAV_RATE * 2);
      expect(content.subarray(44).some((byte) => byte !== 0)).toBe(true);
      expect(bytes).toBe(content.length);
      // They are only for the library, which moves them or else deletes them.
      expect(isCopy).toBe(true);
    }
  });

  test('picking again makes the same files again, also where some are left', async () => {
    const first = await pickFiles();
    new File(first[0]!.uri).delete();

    const second = await pickFiles();

    expect(second).toEqual(first);
  });
});

test.each([undefined, '', 'development', 'production', 'Preview'])(
  'a build whose environment is %p opens the picker and makes no file',
  async (name) => {
    setEnvironment(name);
    picker.mockResolvedValue({ canceled: true, assets: null });

    expect(await pickFiles()).toEqual([]);

    expect(picker).toHaveBeenCalledTimes(1);
    expect(disk.files.size).toBe(0);
  },
);
