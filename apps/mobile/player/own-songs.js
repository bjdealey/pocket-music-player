// In the page: the listener's own songs in the shape of the site's library. brands.js gives this as
// its `loadSongs`, so it imports nothing: library.js imports brands.js, and no two modules of the
// page may import each other. The site's ways to sort and group come from library.js as arguments.
// See spec/interfaces.md, "Songs".

/**
 * The site's library of what the app sent, or none if the listener has no songs of their own: the
 * site's invented ones are used then. Its songs are the ones sent, which are in album order.
 */
export function libraryOf({ own, songs, recent, available }, { groupBy, sortedByTitle }) {
  if (!own) return undefined;
  const byId = new Map(songs.map((song) => [song.id, song]));
  return {
    own,
    albumOrder: songs,
    songs: sortedByTitle(songs),
    artists: groupBy(songs, 'mainArtist'),
    playlists: [['Recently Added', recent.flatMap((id) => byId.get(id) ?? [])]],
    available,
  };
}

/** What the site's library.js starts with: the library that the app put into the page. */
export function loadSongs(site) {
  const sent = globalThis.page?.fromApp?.library;
  return sent && libraryOf(sent, site);
}
