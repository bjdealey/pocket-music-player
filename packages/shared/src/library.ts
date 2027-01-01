// The page's library, made from the stored songs (spec/interfaces.md, "Songs").
import type { PageLibrary, PageSong } from './songs.ts';
import type { StoredSong } from './stored.ts';

/** How many songs "Recently Added" has. */
const RECENT = 50;

/**
 * The site's rule for sorting names: no article in front, no accents, no capitals, and what then
 * doesn't start with a to z comes last. It is sortKey of the site's library.js, which a test
 * compares this with.
 */
export function sortKey(text: string): string {
  const key = text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/^(the|an|a) /, '');
  return /^[a-z]/.test(key) ? key : `~${key}`;
}

/** By code units, as the site compares its keys. */
const compare = <T extends string | number>(a: T, b: T) => (a < b ? -1 : a > b ? 1 : 0);

type Track = { disc: number; track: number; key: string; song: PageSong };
type Album = { name: string; key: string; tracks: Track[] };

const inAlbum = (a: Track, b: Track) =>
  compare(a.disc, b.disc) || compare(a.track, b.track) || compare(a.key, b.key);

/**
 * The library that the page gets. A song without a disc's number is on the first, and one without a
 * track's number follows those that have one. Of two albums with one name the first added keeps it.
 * `songs` is left as it is.
 */
export function pageLibrary(songs: readonly StoredSong[], available: string): PageLibrary {
  // Of songs added at once, the later in the list is the newer: the sort keeps their order.
  const oldestFirst = [...songs].sort((a, b) => a.addedAt - b.addedAt);
  const albums = new Map<string, Album>();
  // The site groups by an album's name alone, so no two albums may be given the same one.
  const taken = new Set<string>();

  for (const stored of oldestFirst) {
    const { id, title, albumArtist, genre, composer, seconds, cover } = stored;
    const artist = stored.artist || 'Unknown Artist';
    const mainArtist = albumArtist || artist;
    const albumName = stored.album || 'Unknown Album';

    const which = JSON.stringify([albumName, mainArtist]);
    let album = albums.get(which);
    if (!album) {
      let name = albumName;
      while (taken.has(name)) name = `${name} (${mainArtist})`;
      taken.add(name);
      album = { name, key: sortKey(name), tracks: [] };
      albums.set(which, album);
    }

    album.tracks.push({
      disc: stored.disc ?? 1,
      track: stored.track ?? Infinity,
      key: sortKey(title),
      song: {
        id,
        title,
        artist,
        mainArtist,
        album: album.name,
        ...(genre && { genre }),
        ...(composer && { composer }),
        seconds,
        hasCover: cover !== undefined,
      },
    });
  }

  return {
    own: songs.length > 0,
    songs: [...albums.values()]
      .sort((a, b) => compare(a.key, b.key))
      .flatMap(({ tracks }) => tracks.sort(inAlbum).map(({ song }) => song)),
    recent: oldestFirst
      .slice(-RECENT)
      .reverse()
      .map(({ id }) => id),
    available,
  };
}
