// What is stored (spec/interfaces.md, "What is stored"). The page's `save` message carries a part of it.
import type { SongId } from './songs.ts';

export type SavedPlayer = {
  volume: number;
  volumeLimit: number;
  brightness: number;
  /** String() of the site's own, which is a number for some. */
  model: string;
  version: string;
  /** Put back only for the same model and version. */
  settings: Record<string, string>;
  onTheGo: SongId[];
  savedLists: { name: string; songs: SongId[]; seed?: SongId }[];
  ratings: [SongId, number][];
  /** Checked against the site's cities. */
  clocks: unknown[];
  /** The rows chosen for the main menu, and for Music. */
  main: string[];
  music: string[] | null;
  /** The place in the song is in place.json. */
  queue: { source: SongId[]; list: SongId[]; index: number } | null;
};
