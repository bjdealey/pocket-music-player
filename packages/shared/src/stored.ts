// What is stored (spec/interfaces.md, "What is stored"). The page's `save` message carries a part of it.
// The app writes these files, and still checks them whole when it reads them: their paths reach the
// file system.
import { CHECKS } from './bridge.ts';
import type { SongId } from './songs.ts';

/** A song of one's own, in library.json. Paths are relative to the app's document folder. */
export type StoredSong = {
  id: SongId;
  /** `music/<id>.<mp3|m4a|flac|wav>` */
  file: string;
  /** The name the file had when it was picked. */
  name: string;
  bytes: number;
  hash: string;
  addedAt: number;
  title: string;
  artist: string;
  albumArtist: string;
  album: string;
  genre?: string;
  composer?: string;
  track?: number;
  disc?: number;
  seconds: number;
  /** `covers/<hash>.jpg` */
  cover?: string;
  unplayable?: true;
};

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

/** library.json, and library.old.json, the one before it. */
export type LibraryFile = { version: 1; songs: StoredSong[]; adding: boolean };

/** player.json. `site` is the site's own localStorage entry, `ipod-1g`, word for word. */
export type PlayerFile = {
  version: 1;
  site: string | null;
  player: SavedPlayer | null;
  feel: boolean;
  buttons: boolean;
};

/** place.json: where the queue is, written by the app alone. */
export type PlaceFile = { version: 1; index: number; id: SongId; seconds: number };

export type ReadResult<T> = { ok: true; value: T } | { ok: false };

/** Makes a file of one version into one of the next. It may leave `version` as it is. */
export type Step = (older: Record<string, unknown>) => Record<string, unknown>;

/**
 * The one place for a step from an older version. A file's newest version is one more than the
 * number of its steps. To change a format, add the step from the version before here, raise
 * `version` in the file's type and check, and keep the fixture files of the versions before.
 */
const STEPS: Record<'library' | 'player' | 'place', readonly Step[]> = {
  library: [],
  player: [],
  place: [],
};

const { between, flag, list, object, optional, orNull, plain, refuse, savedPlayer } = CHECKS;
const { songId, text, whole } = CHECKS;

/** The file brought to its newest version. It throws if it has no version, or a newer one. */
export function upToDate(file: unknown, steps: readonly Step[]): Record<string, unknown> {
  let newer = plain(file);
  const newest = steps.length + 1;
  const version = whole(1, newest)(newer.version);
  for (const step of steps.slice(version - 1)) newer = step(newer);
  return { ...newer, version: newest };
}

type Read<T> = (value: unknown) => T;

// The files are the app's own, so their texts have no limit of length here: a long tag in a music
// file must not make the whole library unreadable.
const anyText = text(Infinity);
/** A number of seconds, or a time. */
const time = between(0, Number.MAX_SAFE_INTEGER);
const count = whole(0, Number.MAX_SAFE_INTEGER);
/** As a tag has it. */
const number = between(-Number.MAX_VALUE, Number.MAX_VALUE);
const one: Read<1> = (value) => (value === 1 ? 1 : refuse());

/** The ID of a song of one's own: the invented songs are never stored in the library. */
const ownId: Read<SongId> = (value) => {
  const id = songId(value);
  return id.startsWith('demo:') ? refuse() : id;
};

const AUDIO = ['mp3', 'm4a', 'flac', 'wav'];
/** The hash is a SHA-256 as the file system gives it. */
const COVER = /^covers\/[0-9a-f]{64}\.jpg$/;

const cover: Read<string> = (value) => {
  const path = anyText(value);
  return COVER.test(path) ? path : refuse();
};

const songFields: Read<StoredSong> = object({
  id: ownId,
  file: anyText,
  name: anyText,
  bytes: count,
  hash: anyText,
  addedAt: time,
  title: anyText,
  artist: anyText,
  albumArtist: anyText,
  album: anyText,
  genre: optional(anyText),
  composer: optional(anyText),
  track: optional(number),
  disc: optional(number),
  seconds: time,
  cover: optional(cover),
  unplayable: optional<true>((value) => (value === true ? true : refuse())),
});

// The whole path is compared, so it can name no other folder and no other song.
const storedSong: Read<StoredSong> = (value) => {
  const song = songFields(value);
  return AUDIO.some((end) => song.file === `music/${song.id}.${end}`) ? song : refuse();
};

const libraryFile: Read<LibraryFile> = object({
  version: one,
  songs: list(storedSong, Infinity),
  adding: flag,
});

const playerFile: Read<PlayerFile> = object({
  version: one,
  site: orNull(anyText),
  player: orNull(savedPlayer),
  feel: flag,
  buttons: flag,
});

const placeFile: Read<PlaceFile> = object({
  version: one,
  index: count,
  id: songId,
  seconds: time,
});

/**
 * `checked` with its fields in the order that `source` has them, so that what is read and written
 * again is the same text. A check gives its fields in an order of its own.
 */
function asWritten(source: unknown, checked: unknown): unknown {
  if (typeof checked !== 'object' || checked === null) return checked;
  const from = source as Record<string, unknown>;
  const to = checked as Record<string, unknown>;
  if (Array.isArray(checked)) return checked.map((item, i) => asWritten(from[i], item));
  return Object.fromEntries(
    Object.keys(from)
      .filter((key) => Object.hasOwn(to, key))
      .map((key) => [key, asWritten(from[key], to[key])]),
  );
}

function read<T>(json: string, steps: readonly Step[], check: Read<T>): ReadResult<T> {
  try {
    const file = upToDate(JSON.parse(json), steps);
    return { ok: true, value: asWritten(file, check(file)) as T };
  } catch {
    // Passed on as `ok: false`: the app sets such a file aside, and reports it.
    return { ok: false };
  }
}

/** What library.json or library.old.json holds. It never throws. */
export function readLibrary(json: string): ReadResult<LibraryFile> {
  return read(json, STEPS.library, libraryFile);
}

/** What player.json holds. It never throws. */
export function readPlayer(json: string): ReadResult<PlayerFile> {
  return read(json, STEPS.player, playerFile);
}

/** What place.json holds. It never throws. */
export function readPlace(json: string): ReadResult<PlaceFile> {
  return read(json, STEPS.place, placeFile);
}
