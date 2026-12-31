// The listener's own songs, as the app's music and the player's page take them: their files and
// details for the Player, and the library for the page (spec R3.9 and R3.11, and spec/interfaces.md,
// "Songs").
import {
  type PageLibrary,
  pageLibrary,
  type SongId,
  type StoredSong,
} from '@pocket-music-player/shared';
import { File, Paths } from 'expo-file-system';
import type { createLibrary } from '../library/library';
import { sizeText } from '../library/size';
import type { Details, Source } from '../playback/playlist';

/** The app's library, as far as it is used here. */
export type Songs = Pick<
  ReturnType<typeof createLibrary>,
  'start' | 'isRead' | 'songs' | 'subscribe'
>;

export type Shelf = {
  /** The file and details of an own song. None for an ID that isn't in the library. */
  source(id: SongId): Source | undefined;
  /** What the lock screen shows of an own song. None for an ID that isn't in the library. */
  details(id: SongId): Details | undefined;
  /** What a page that is about to start is given, once the library is read. */
  give(): Promise<PageLibrary>;
  /** The page runs: it is sent what has changed since it was given the library. */
  ready(): void;
};

const forPage = (songs: readonly StoredSong[]) =>
  pageLibrary(songs, sizeText(Paths.availableDiskSpace));

const addressOf = (path: string) => new File(Paths.document, path).uri;

/** Whether no song has come or gone. */
const sameSongs = (a: readonly StoredSong[], b: readonly StoredSong[]) =>
  a.length === b.length && a.every((song, place) => song.id === b[place]?.id);

/**
 * `send` has the running page take a new library. `swap` is told before that when the first own song
 * is there or the last one is gone: the invented songs then go, or come back. `forget` is told after
 * it of the songs that were removed, so that what the music says next is of the page's new library.
 */
export function createShelf(
  library: Songs,
  send: (next: PageLibrary) => void,
  swap: () => void,
  forget: (ids: ReadonlySet<SongId>) => void = () => {},
): Shelf {
  let known = library.songs();
  /** The songs that the page has, or is being given. */
  let given = known;
  /** A page hears nothing before it runs. */
  let running = false;
  /** The songs of `known` by their IDs, made when one is first looked for. */
  let byId: Map<SongId, StoredSong> | undefined;

  function catchUp(): void {
    if (!running || sameSongs(given, known)) return;
    given = known;
    send(forPage(given));
  }

  function details(id: SongId): Details | undefined {
    byId ??= new Map(known.map((song) => [song.id, song]));
    const song = byId.get(id);
    if (!song) return undefined;
    return {
      title: song.title,
      artist: song.artist || 'Unknown Artist',
      album: song.album || 'Unknown Album',
      ...(song.cover && { cover: addressOf(song.cover) }),
    };
  }

  library.subscribe(() => {
    const before = known;
    known = library.songs();
    byId = undefined;
    if ((before.length === 0) !== (known.length === 0)) swap();
    catchUp();
    const left = new Set(known.map(({ id }) => id));
    const removed = before.filter(({ id }) => !left.has(id));
    if (removed.length > 0) forget(new Set(removed.map(({ id }) => id)));
  });

  return {
    source(id) {
      const found = details(id);
      const song = byId?.get(id);
      return song && { uri: addressOf(song.file), ...found };
    },
    details,
    async give() {
      running = false;
      await library.start();
      given = library.songs();
      return forPage(given);
    },
    ready() {
      running = true;
      catchUp();
    },
  };
}
