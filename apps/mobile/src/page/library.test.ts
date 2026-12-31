// The listener's own songs reach the music and the player's page: with the real Player, a library
// and a fake playlist in the phone's place, and a fake page.
import {
  readFromPage,
  readToPage,
  type SongId,
  type StoredSong,
} from '@pocket-music-player/shared';
import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { AppState, type AppStateStatus } from 'react-native';
import { runInNewContext } from 'node:vm';
import { createDocuments } from '../library/documents';
import { disk } from '../library/fakeFiles';
import { createLibrary } from '../library/library';
import { fakePlaylist } from '../playback/fakePlaylist';
import { createController } from './controller';
import { createShelf, type Songs } from './library';

jest.mock('expo-file-system', () => jest.requireActual('../library/fakeFiles'));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual<typeof import('node:crypto')>('node:crypto').randomUUID(),
}));
jest.mock('expo-audio', () => ({ createAudioPlaylist: jest.fn(), setAudioModeAsync: jest.fn() }));
jest.mock('../report', () => ({ reportProblem: jest.fn() }));

beforeEach(() => {
  disk.reset();
  jest.mocked(AppState.addEventListener).mockClear();
});

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;

function song(n: number, more: Partial<StoredSong> = {}): StoredSong {
  return {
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
    ...more,
  };
}

const uriOf = (n: number) => `file:///documents/music/${uuid(n)}.mp3`;

/** The app's library, as far as it is used here: `start` reads `stored`, `set` adds or removes. */
function fakeLibrary(stored: StoredSong[] = []) {
  let songs: readonly StoredSong[] = [];
  const listeners = new Set<() => void>();
  const set = (next: readonly StoredSong[]) => {
    songs = next;
    for (const hear of listeners) hear();
  };
  return {
    start: async () => {
      if (stored.length > 0 && songs.length === 0) set(stored);
    },
    isRead: () => true,
    songs: () => songs,
    subscribe(hear: () => void) {
      listeners.add(hear);
      return () => {
        listeners.delete(hear);
      };
    },
    set,
  };
}

const demos = [0, 1, 2].map((n) => `demo:${n}` as SongId);

/** What the page sends about its invented songs. */
const invented = {
  type: 'invented',
  songs: demos.map((id, n) => ({
    id,
    title: `Title ${n}`,
    artist: 'Artist',
    album: 'Album',
    seconds: 0.5,
    tune: {
      stepSeconds: 0.01,
      steps: 16,
      notes: [{ step: n, hz: 220 + n, steps: 2, level: 0.5, wave: 'sine' }],
    },
  })),
  covers: {},
};

/** A choice of a song with the wheel. */
const play = (seq: number, list: SongId[], index = 0, playing = true) => ({
  type: 'play',
  seq,
  source: list,
  list,
  index,
  seconds: 0,
  playing,
  repeat: 'off',
});

/** For what waits on a promise to run. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** What the Player tells of the songs it has tried: unplayable.test.ts has that. */
const NO_MARKS = {
  markUnplayable: async () => {},
  markPlayable: async () => {},
  correctSeconds: async () => {},
};

function setUp(library: Songs, { ask = async () => {} } = {}) {
  const phone = fakePlaylist();
  const controller = createController({
    playlist: () => phone,
    askToNotify: ask,
    library: Object.assign(library, NO_MARKS),
    // The noises aren't the library's: controller.test.ts has those.
    noises: { load: async () => {}, make: () => {} },
    feel: { tap: () => {}, setOn: () => {} },
  });
  const appState = jest.mocked(AppState.addEventListener).mock.lastCall?.[1] as (
    state: AppStateStatus,
  ) => void;
  const scripts: string[] = [];
  /** Each message, and what the phone held when the page heard it. */
  const heard: { message: ReturnType<typeof readToPage>; held: number; playing: boolean }[] = [];
  controller.connect((script) => {
    scripts.push(script);
    runInNewContext(script, {
      hear: (message: unknown) =>
        heard.push({
          message: readToPage(message),
          held: phone.sources.length,
          playing: phone.state().playing,
        }),
    });
  });
  /** The page sends a message, which the screen has checked. */
  const post = (message: object) => {
    const found = readFromPage(JSON.stringify({ v: 1, ...message }));
    if (!found) throw new Error('the message of the test is not one');
    controller.hear(found);
  };
  return {
    phone,
    controller,
    scripts,
    heard,
    post,
    appState,
    /** The song the phone is on. */
    current: () => phone.sources[phone.state().index]?.uri,
    /** The `library` messages' libraries. */
    libraries: () =>
      heard.flatMap(({ message }) => (message?.type === 'library' ? [message.library] : [])),
    /** The page starts: it is given the library, sends its invented songs and says that it runs. */
    async start() {
      const given = await controller.fromApp();
      post({ type: 'ready' });
      post(invented);
      return given;
    },
  };
}

describe('an own song, found by its ID', () => {
  const shelfOf = (songs: StoredSong[]) => {
    const library = fakeLibrary();
    const shelf = createShelf(
      library,
      () => {},
      () => {},
    );
    library.set(songs);
    return { library, shelf };
  };

  test('has its file, title, artist, album and cover', () => {
    const { shelf } = shelfOf([song(1, { cover: 'covers/abc.jpg' }), song(2)]);
    expect(shelf.source(uuid(1))).toEqual({
      uri: uriOf(1),
      title: 'Own 1',
      artist: 'Singer',
      album: 'Record',
      cover: 'file:///documents/covers/abc.jpg',
    });
  });

  test('without an artist, album or cover says so, and has no cover', () => {
    const { shelf } = shelfOf([song(1, { artist: '', album: '' })]);
    expect(shelf.source(uuid(1))).toStrictEqual({
      uri: uriOf(1),
      title: 'Own 1',
      artist: 'Unknown Artist',
      album: 'Unknown Album',
    });
  });

  test('has no source when the ID isn’t in the library', () => {
    const { library, shelf } = shelfOf([song(1), song(2)]);
    expect(shelf.source(uuid(3))).toBeUndefined();
    library.set([song(2), song(3)]);
    expect(shelf.source(uuid(1))).toBeUndefined();
    expect(shelf.source(uuid(3))).toMatchObject({ uri: uriOf(3) });
  });

  test('plays when the player chooses it', async () => {
    const { phone, start, post, current, heard } = setUp(fakeLibrary([song(1), song(2)]));
    await start();
    post(play(1, [uuid(1), uuid(2)], 1));
    await settle();
    expect(current()).toBe(uriOf(2));
    expect(phone.sources[0]).toMatchObject({ uri: uriOf(1), title: 'Own 1', artist: 'Singer' });
    expect(phone.state().playing).toBe(true);
    expect(heard.at(-1)?.message).toMatchObject({ type: 'status', id: uuid(2), playing: true });
  });

  test('shows on the lock screen', async () => {
    const { phone, start, post } = setUp(fakeLibrary([song(1, { cover: 'covers/abc.jpg' })]));
    await start();
    post(play(1, [uuid(1)]));
    await settle();
    expect(phone.lockScreen.at(-1)).toStrictEqual({
      title: 'Own 1',
      artist: 'Singer',
      album: 'Record',
      cover: 'file:///documents/covers/abc.jpg',
    });
  });
});

describe('what a page is given at the start', () => {
  test('has the library, once it is read, with the free space', async () => {
    const { controller } = setUp(
      fakeLibrary([song(1, { album: 'Zebra' }), song(2, { album: 'Apple' })]),
    );
    disk.room = 12_300_000_000;
    const given = await controller.fromApp();
    expect(given).toEqual({
      library: {
        own: true,
        songs: [
          expect.objectContaining({ id: uuid(2), album: 'Apple', hasCover: false }),
          expect.objectContaining({ id: uuid(1), album: 'Zebra' }),
        ],
        recent: [uuid(2), uuid(1)],
        available: '12.3 GB',
      },
      site: null,
      saved: null,
      place: null,
      now: null,
    });
  });

  test('has no songs of one’s own when there are none', async () => {
    const { controller } = setUp(fakeLibrary());
    disk.room = 4_000_000_000;
    expect((await controller.fromApp()).library).toEqual({
      own: false,
      songs: [],
      recent: [],
      available: '4.0 GB',
    });
  });
});

describe('when songs come or go', () => {
  test('the page gets the library, with the free space', async () => {
    const library = fakeLibrary([song(1)]);
    const { start, libraries, heard } = setUp(library);
    disk.room = 12_300_000_000;
    await start();
    expect(heard).toEqual([]);

    library.set([song(1), song(2)]);
    expect(libraries()).toHaveLength(1);
    expect(libraries()[0]).toMatchObject({ own: true, available: '12.3 GB' });
    expect(libraries()[0]?.songs.map(({ id }) => id)).toEqual([uuid(1), uuid(2)]);

    disk.room = 12_500_000_000;
    library.set([song(2)]);
    expect(libraries()).toHaveLength(2);
    expect(libraries()[1]).toMatchObject({ recent: [uuid(2)], available: '12.5 GB' });
  });

  test('a change that adds or removes no song sends nothing', async () => {
    const library = fakeLibrary([song(1)]);
    const { start, heard } = setUp(library);
    await start();
    library.set([song(1, { unplayable: true })]);
    expect(heard).toEqual([]);
  });

  test('a page that doesn’t run yet gets it once it does', async () => {
    const library = fakeLibrary([song(1)]);
    const { controller, post, libraries } = setUp(library);
    await controller.fromApp();
    library.set([song(1), song(2)]);
    expect(libraries()).toEqual([]);
    post({ type: 'ready' });
    expect(libraries()).toHaveLength(1);
    expect(libraries()[0]?.songs).toHaveLength(2);
  });

  test('a page that was given the library as it is gets none when it starts', async () => {
    const { start, heard } = setUp(fakeLibrary([song(1)]));
    await start();
    expect(heard).toEqual([]);
  });

  test('a page that is made again waits until it runs, as the first did', async () => {
    const library = fakeLibrary([song(1)]);
    const { controller, start, post, libraries } = setUp(library);
    await start();
    await controller.fromApp();
    library.set([song(1), song(2)]);
    expect(libraries()).toEqual([]);
    post({ type: 'ready' });
    expect(libraries()).toHaveLength(1);
  });
});

describe('the first own song and the last', () => {
  test('the first stops the invented song before the page hears of it', async () => {
    const library = fakeLibrary();
    const { phone, start, post, heard } = setUp(library);
    await start();
    post(play(1, demos, 1));
    await settle();
    expect(phone.state().playing).toBe(true);
    heard.splice(0);

    library.set([song(1)]);
    expect(heard).toEqual([
      { message: expect.objectContaining({ type: 'library' }), held: 0, playing: false },
    ]);
  });

  test('the last one’s removal stops the own song before the page hears of it', async () => {
    const library = fakeLibrary([song(1)]);
    const { phone, start, post, heard } = setUp(library);
    await start();
    post(play(1, [uuid(1)]));
    await settle();
    expect(phone.state().playing).toBe(true);
    heard.splice(0);

    library.set([]);
    expect(heard).toEqual([
      { message: expect.objectContaining({ type: 'library' }), held: 0, playing: false },
    ]);
  });

  test('takes the lock screen’s controls away with the song that stops', async () => {
    const library = fakeLibrary([song(1)]);
    const { phone, start, post } = setUp(library);
    await start();
    post(play(1, [uuid(1)]));
    await settle();
    library.set([]);
    expect(phone.lockScreen.at(-1)).toBeNull();
  });

  test('a queue that is held paused goes too, and is not told of again', async () => {
    const library = fakeLibrary();
    const { controller, phone, start, post, appState, heard } = setUp(library);
    await start();
    post(play(1, demos, 1, false));
    library.set([song(1)]);
    expect(phone.sources).toEqual([]);
    expect((await controller.fromApp()).now).toBeNull();

    heard.splice(0);
    appState('background');
    appState('active');
    expect(heard.map(({ message }) => message?.type)).toEqual(['active', 'active']);
  });

  test('a queue that had ended is not told of again either', async () => {
    const library = fakeLibrary();
    const { phone, start, post, appState, heard } = setUp(library);
    await start();
    post(play(1, demos, 2));
    await settle();
    phone.finish();
    library.set([song(1)]);
    heard.splice(0);
    appState('background');
    appState('active');
    expect(heard.map(({ message }) => message?.type)).toEqual(['active', 'active']);
  });

  test('a song that still waits to be played is not, and the loudness still counts', async () => {
    let answer = () => {};
    const ask = () => new Promise<void>((resolve) => (answer = resolve));
    const library = fakeLibrary();
    const { phone, start, post } = setUp(library, { ask });
    await start();
    post(play(1, demos));
    post({ type: 'loudness', value: 0.25 });
    library.set([song(1)]);
    answer();
    await settle();
    expect(phone.sources).toEqual([]);
    expect(phone.volume).toBe(0.25);
  });

  test('the player can then choose a song of the other kind, from a low number', async () => {
    const library = fakeLibrary([song(1)]);
    const { phone, start, post, current } = setUp(library);
    await start();
    post(play(7, [uuid(1)]));
    await settle();
    library.set([]);
    post(play(8, demos, 2));
    expect(current()).toMatch(/demo-2\.wav$/);
    expect(phone.state().playing).toBe(true);
  });
});

describe('songs that are removed', () => {
  /** An own queue of three that plays at the song `index`, as the player chose it. */
  async function playing(index: number, { paused = false } = {}) {
    const library = fakeLibrary([song(1), song(2), song(3)]);
    const set = setUp(library);
    await set.start();
    set.post(play(1, [uuid(1), uuid(2), uuid(3)], index, !paused));
    await settle();
    set.heard.splice(0);
    return { ...set, library };
  }

  test('leave the music going on with its queue, less those songs', async () => {
    const { library, current, phone } = await playing(0);

    library.set([song(1), song(3)]);

    expect(current()).toBe(uriOf(1));
    expect(phone.state().playing).toBe(true);
    expect(phone.sources.map(({ uri }) => uri)).toEqual([uriOf(1), uriOf(3)]);
    phone.finish();
    expect(current()).toBe(uriOf(3));
  });

  test('the playing one among them gives way to the next, and the page hears it', async () => {
    const { library, current, heard, phone } = await playing(1);

    library.set([song(1), song(3)]);

    expect(current()).toBe(uriOf(3));
    expect(phone.state().playing).toBe(true);
    // The library first: the status's place is one in the new queue.
    expect(heard.map(({ message }) => message?.type)).toEqual(['library', 'status']);
    expect(heard[1]?.message).toMatchObject({ seq: 1, index: 1, id: uuid(3), playing: true });
  });

  test('a paused one gives way to a next that stays paused, and the page hears it', async () => {
    const { library, heard, phone } = await playing(0, { paused: true });

    library.set([song(2), song(3)]);

    expect(phone.state().playing).toBe(false);
    expect(heard.at(-1)?.message).toMatchObject({
      type: 'status',
      index: 0,
      id: uuid(2),
      playing: false,
    });
  });
});

describe('songs that are added while an own song plays', () => {
  test('leave it playing, with its queue', async () => {
    const library = fakeLibrary([song(1), song(2)]);
    const { controller, phone, start, post, current, libraries } = setUp(library);
    await start();
    post(play(1, [uuid(1), uuid(2)]));
    await settle();
    phone.tick(5);
    const before = [...phone.sources];

    library.set([song(1), song(2), song(3)]);
    library.set([song(1), song(2), song(3), song(4)]);

    expect(libraries()).toHaveLength(2);
    expect(phone.sources).toEqual(before);
    expect(current()).toBe(uriOf(1));
    expect(phone.state()).toMatchObject({ playing: true, seconds: 5 });
    expect((await controller.fromApp()).library.songs).toHaveLength(4);
    phone.finish();
    expect(current()).toBe(uriOf(2));
  });

  test('can be played next', async () => {
    const library = fakeLibrary([song(1)]);
    const { start, post, current } = setUp(library);
    await start();
    post(play(1, [uuid(1)]));
    await settle();
    library.set([song(1), song(2)]);
    post(play(2, [uuid(1), uuid(2)], 1));
    expect(current()).toBe(uriOf(2));
  });
});

describe('with the app’s own library', () => {
  test('the playing song is out of the phone’s list before its file goes', async () => {
    const library = createLibrary(createDocuments());
    const { phone, start, post, current, libraries } = setUp(library);
    await start();
    for (const name of ['a', 'b']) {
      disk.files.set(`content://media/${name}.mp3`, `\xff\xfb\x90\x00 ${name}`);
    }
    const { added } = await library.add(
      ['a', 'b'].map((name) => ({
        uri: `content://media/${name}.mp3`,
        name: `${name}.mp3`,
        bytes: null,
        isCopy: false,
      })),
      { signal: new AbortController().signal, onProgress: () => {} },
    );
    post(play(1, added));
    await settle();
    const fileOf = (id: SongId) => `music/${id}.mp3`;
    let held: (string | undefined)[] = [];
    disk.before = (operation, name) => {
      if (operation === 'remove' && name === fileOf(added[0]!)) {
        held = phone.sources.map(({ uri }) => uri);
      }
    };

    await library.remove(new Set([added[0]!]));

    expect(held).toEqual([`file:///documents/${fileOf(added[1]!)}`]);
    expect(current()).toBe(`file:///documents/${fileOf(added[1]!)}`);
    expect(
      libraries()
        .at(-1)
        ?.songs.map(({ id }) => id),
    ).toEqual([added[1]]);

    // The last one: the invented songs come back.
    await library.remove(new Set([added[1]!]));
    expect(libraries().at(-1)).toMatchObject({ own: false, songs: [] });
    expect(phone.sources).toEqual([]);
  });

  test('a file that is added stops the invented song, and the page gets it', async () => {
    const library = createLibrary(createDocuments());
    const { phone, start, post, heard, libraries, current } = setUp(library);
    await start();
    post(play(1, demos));
    await settle();
    heard.splice(0);

    disk.files.set('content://media/a.mp3', '\xff\xfb\x90\x00 a');
    const { added } = await library.add(
      [{ uri: 'content://media/a.mp3', name: 'A Song.mp3', bytes: null, isCopy: false }],
      { signal: new AbortController().signal, onProgress: () => {} },
    );

    expect(heard).toHaveLength(1);
    expect(heard[0]).toMatchObject({ held: 0, playing: false });
    expect(libraries()[0]?.songs).toEqual([
      expect.objectContaining({ id: added[0], title: 'A Song' }),
    ]);
    post(play(2, added));
    expect(phone.state().playing).toBe(true);
    expect(current()).toBe(`file:///documents/music/${added[0]}.mp3`);
  });
});

test('with 5,000 stored songs the library is one message of at most 3 MB', async () => {
  const many = Array.from({ length: 5_000 }, (_, n) =>
    song(n, {
      title: `A Song with a Rather Long Title, Number ${n} (Remastered)`,
      artist: `The Orchestra of Artist ${n % 300} and Friends`,
      albumArtist: `The Orchestra of Artist ${n % 300}`,
      album: `Collected Recordings, Volume ${n % 400}`,
      genre: 'Alternative & Indie',
      composer: `A Composer with Three Names ${n % 200}`,
      cover: 'covers/abc.jpg',
    }),
  );
  const library = fakeLibrary([song(9_999)]);
  const { start, scripts, libraries } = setUp(library);
  await start();

  library.set(many);

  expect(scripts).toHaveLength(1);
  expect(Buffer.byteLength(scripts[0] as string)).toBeLessThanOrEqual(3_000_000);
  // The page's check takes it whole.
  expect(libraries()[0]?.songs).toHaveLength(5_000);
});
