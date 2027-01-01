// The page asks for a song's cover, and the app answers with the picture: with the real controller,
// files in memory in the phone's place and a fake page.
import {
  readFromPage,
  readToPage,
  type SongId,
  type StoredSong,
  type ToPage,
} from '@pocket-music-player/shared';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { runInNewContext } from 'node:vm';
import { disk } from '../library/fakeFiles';
import { fakePlaylist } from '../playback/fakePlaylist';
import { reportProblem } from '../report';
import { createController } from './controller';
import { coverData } from './covers';

jest.mock('expo-file-system', () => jest.requireActual('../library/fakeFiles'));
jest.mock('expo-audio', () => ({ createAudioPlaylist: jest.fn(), setAudioModeAsync: jest.fn() }));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));

beforeEach(() => {
  disk.reset();
  jest.mocked(reportProblem).mockClear();
});

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;

const song = (n: number, cover?: string): StoredSong => ({
  id: uuid(n),
  file: `music/${uuid(n)}.mp3`,
  name: `${n}.mp3`,
  bytes: 100,
  hash: `hash ${n}`,
  addedAt: n,
  title: `Own ${n}`,
  artist: 'Singer',
  albumArtist: '',
  album: 'Record',
  seconds: 200,
  ...(cover && { cover }),
});

/** The first bytes of a JPEG, as fakeFiles keeps them: one character for each. */
const JPEG = '\xff\xd8\xff\xe0 a picture';
const DATA = `data:image/jpeg;base64,${Buffer.from(JPEG, 'latin1').toString('base64')}`;
const COVER = `covers/${'a'.repeat(64)}.jpg`;

/** For what waits on a promise to run. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** A controller with these songs, and a page that has been given them. */
async function setUp(songs: StoredSong[]) {
  const controller = createController({
    playlist: fakePlaylist,
    askToNotify: async () => {},
    library: {
      start: async () => {},
      isRead: () => true,
      songs: () => songs,
      subscribe: () => () => {},
      markUnplayable: async () => {},
      markPlayable: async () => {},
      correctSeconds: async () => {},
    },
    noises: { load: async () => {}, make: () => {} },
    feel: { tap: () => {}, setOn: () => {} },
  });
  const scripts: string[] = [];
  const heard: (ToPage | null)[] = [];
  controller.connect((script) => {
    scripts.push(script);
    runInNewContext(script, { hear: (message: unknown) => heard.push(readToPage(message)) });
  });
  await controller.fromApp();
  return {
    scripts,
    heard,
    /** The page asks for a cover, and the app's answer is awaited. */
    async ask(id: string, ask: number) {
      const message = readFromPage(JSON.stringify({ v: 1, type: 'cover', id, ask }));
      if (!message) throw new Error('the message of the test is not one');
      controller.hear(message);
      await settle();
    },
  };
}

describe('the page’s `cover`', () => {
  test('is answered with the picture, under the same number', async () => {
    disk.files.set(COVER, JPEG);
    const app = await setUp([song(1, COVER)]);

    await app.ask(uuid(1), 41);

    expect(app.heard).toEqual([{ type: 'cover', ask: 41, data: DATA }]);
    // The page never gets a path.
    expect(app.scripts.join()).not.toMatch(/covers\/|file:|documents/);
  });

  test.each([
    ['a song without a cover', uuid(2)],
    ['a song that isn’t in the library', uuid(3)],
    ['an invented song', 'demo:0'],
  ])('is answered with null for %s', async (_which, id) => {
    disk.files.set(COVER, JPEG);
    const app = await setUp([song(1, COVER), song(2)]);

    await app.ask(id, 7);

    expect(app.heard).toEqual([{ type: 'cover', ask: 7, data: null }]);
    expect(reportProblem).not.toHaveBeenCalled();
  });

  test('is answered with null when the file can’t be read, which is told only as a code', async () => {
    const app = await setUp([song(1, COVER)]);

    await app.ask(uuid(1), 8);

    expect(app.heard).toEqual([{ type: 'cover', ask: 8, data: null }]);
    expect(reportProblem).toHaveBeenCalledWith({ code: 'read-failed', format: 'jpg' });
  });
});

test('the data address of no file is null', async () => {
  await expect(coverData(undefined)).resolves.toBeNull();
});
