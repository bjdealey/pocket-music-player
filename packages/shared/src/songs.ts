// The songs, as the app and the player's page speak of them (spec/interfaces.md, "Songs").

/** Own songs: a UUID. Invented ones: `demo:<n>`. */
export type SongId = string & { readonly __brand: 'SongId' };

/** What the page gets for each song. */
export type PageSong = {
  id: SongId;
  title: string;
  artist: string;
  mainArtist: string;
  album: string;
  genre?: string;
  composer?: string;
  seconds: number;
  hasCover: boolean;
};

export type PageLibrary = {
  /** False: the page uses the site's invented songs, with ids demo:0, demo:1, ... in album order. */
  own: boolean;
  /** In album order. */
  songs: PageSong[];
  /** "Recently Added", newest first. */
  recent: SongId[];
  /** Free space, such as '12.3 GB'. */
  available: string;
};
