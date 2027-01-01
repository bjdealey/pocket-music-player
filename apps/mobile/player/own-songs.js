// In the page: the listener's own songs in the shape of the site's library. brands.js gives this as
// its `loadSongs`, so it imports nothing that imports library.js: library.js imports brands.js, and
// no two modules of the page may import each other. The site's ways to sort and group come from
// library.js as arguments. See spec/interfaces.md, "Songs".
import { coverFor } from './own-covers.js';

/**
 * The site's library of what the app sent, or none if the listener has no songs of their own: the
 * site's invented ones are used then. Its songs are the ones sent, which are in album order, and
 * those with a cover can ask for it.
 */
export function libraryOf({ own, songs, recent, available }, { groupBy, sortedByTitle }) {
  if (!own) return undefined;
  const list = songs.map((song) => (song.hasCover ? { ...song, cover: coverFor(song.id) } : song));
  const byId = new Map(list.map((song) => [song.id, song]));
  return {
    own,
    albumOrder: list,
    songs: sortedByTitle(list),
    artists: groupBy(list, 'mainArtist'),
    playlists: [['Recently Added', recent.flatMap((id) => byId.get(id) ?? [])]],
    available,
  };
}

/** What the site's library.js starts with: the library that the app put into the page. */
export function loadSongs(site) {
  const sent = globalThis.page?.fromApp?.library;
  return sent && libraryOf(sent, site);
}
