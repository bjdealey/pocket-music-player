// The messages between the player's page and the app, and the one check for each direction
// (spec/interfaces.md, "The bridge"). The page's build strips the types and puts this file into the
// page as it is: it imports nothing but types, and uses nothing that iOS 16.4's web view lacks.
import type { PageLibrary, PageSong, SongId } from './songs.ts';
import type { SavedPlayer } from './stored.ts';

export type Repeat = 'off' | 'one' | 'all';
export type Button = 'menu' | 'next' | 'play' | 'previous' | 'select';

export type NoiseName =
  | 'click'
  | 'hold'
  | 'cableIn'
  | 'cableOut'
  | 'earphonesIn'
  | 'earphonesOut'
  | `${Button}${'Down' | 'Up'}`;

export type Tune = {
  stepSeconds: number;
  steps: number;
  notes: {
    step: number;
    hz: number;
    steps: number;
    level: number;
    wave: 'sine' | 'triangle';
  }[];
};

export type InventedSong = {
  id: SongId;
  title: string;
  artist: string;
  album: string;
  seconds: number;
  tune: Tune;
};

export type FromPage =
  | { type: 'ready' }
  | { type: 'failed'; reason: 'script' | 'graphics' }
  | {
      type: 'play';
      seq: number;
      source: SongId[];
      list: SongId[];
      index: number;
      seconds: number;
      playing: boolean;
      repeat: Repeat;
    }
  | {
      type: 'move';
      seq: number;
      index: number;
      id: SongId;
      seconds: number;
      playing: boolean;
      repeat: Repeat;
    }
  | { type: 'stop'; seq: number }
  | { type: 'loudness'; value: number }
  | { type: 'sleep'; at: number | null }
  | { type: 'noise'; name: NoiseName; heard: boolean; felt: boolean }
  | { type: 'noises'; model: string; wavs: Partial<Record<NoiseName, string>> }
  | { type: 'invented'; songs: InventedSong[]; covers: Record<string, string> }
  | { type: 'cover'; id: SongId; ask: number }
  | { type: 'said'; text: string }
  | { type: 'size'; full: boolean }
  | { type: 'save'; site: string; state: SavedPlayer }
  | { type: 'yourMusic' }
  | { type: 'copy'; text: string }
  | { type: 'atHome' }
  // The answer to `drawing` off: the page draws no more, and what it asked of WebGL is done.
  | { type: 'drawingStopped' }
  // The model's first drawing begins, and is done. A preview build alone has the page say it.
  | { type: 'firstDrawing'; done: boolean };

export type Status = {
  seq: number;
  index: number;
  id: SongId;
  seconds: number;
  duration: number;
  playing: boolean;
};

export type ToPage =
  | ({ type: 'status' } & Status)
  | { type: 'ended'; seq: number }
  | { type: 'active'; active: boolean }
  | { type: 'library'; library: PageLibrary }
  | { type: 'cover'; ask: number; data: string | null }
  // `back`: the press is Android's Back, which on the main menu the page answers with `atHome`.
  | { type: 'press'; button: Button; down: boolean; back?: boolean }
  | { type: 'turn'; rows: number }
  | { type: 'volume'; steps: number }
  | { type: 'motion'; alpha: number; beta: number; gamma: number; at: number }
  | { type: 'battery'; level: number; charging: boolean }
  // Off while another screen lies over the player's, in a preview build on Android alone.
  | { type: 'drawing'; on: boolean };

/** What the app puts into the page before any of its scripts runs. It is not a message. */
export type FromApp = {
  library: PageLibrary;
  /** The site's own settings, word for word. */
  site: string | null;
  saved: SavedPlayer | null;
  /** The app's own place, newer than anything in `saved`. */
  place: { index: number; id: SongId; seconds: number } | null;
  /** What the app is playing or holds paused. */
  now: { status: Status; list: SongId[]; source: SongId[]; sleepAt: number | null } | null;
};

/** What a message may hold at most. One that holds more is dropped whole. Lengths are of strings. */
export const LIMITS = {
  /** A message from the page, as text. */
  message: 32_000_000,
  /** Songs in one list. */
  songs: 100_000,
  /** A title, artist, album, genre or composer. */
  name: 2_000,
  /** A saved playlist's name, which Genius makes of a title and an artist. */
  listName: 5_000,
  /** What the screen says. */
  said: 20_000,
  /** Simulator's Copy Values. */
  copy: 2_000,
  /** A model, a version, a setting, a menu row or the free space. */
  word: 100,
  /** Settings, or the rows of a menu. */
  rows: 100,
  /** Saved playlists. */
  lists: 10_000,
  clocks: 1_000,
  /** The site's own settings. */
  site: 1_000_000,
  /** One noise, in base64. The longest of the site's is about 13,000. */
  wav: 100_000,
  /** One cover, in base64. */
  cover: 2_000_000,
  /** Invented songs, and their covers. */
  invented: 100,
  /** Notes in one round of a tune. */
  notes: 1_000,
  /** Rows of one turn of the wheel, or steps of the volume. */
  turn: 100,
} as const;

// A reader gives the value in the shape asked for, without anything else it had, or it throws.
type Read<T> = (value: unknown) => T;

function refuse(): never {
  throw new TypeError('not a message');
}

const flag: Read<boolean> = (value) => (typeof value === 'boolean' ? value : refuse());

const text =
  (most: number): Read<string> =>
  (value) =>
    typeof value === 'string' && value.length <= most ? value : refuse();

const between =
  (least: number, most: number): Read<number> =>
  (value) =>
    typeof value === 'number' && Number.isFinite(value) && value >= least && value <= most
      ? value
      : refuse();

const whole = (least: number, most: number): Read<number> => {
  const read = between(least, most);
  return (value) => {
    const number = read(value);
    return Number.isInteger(number) ? number : refuse();
  };
};

const oneOf =
  <T extends string>(...choices: readonly T[]): Read<T> =>
  (value) =>
    choices.includes(value as T) ? (value as T) : refuse();

const orNull =
  <T>(read: Read<T>): Read<T | null> =>
  (value) =>
    value === null ? null : read(value);

const optional =
  <T>(read: Read<T>): Read<T | undefined> =>
  (value) =>
    value === undefined ? undefined : read(value);

const array = (value: unknown, most: number): unknown[] =>
  Array.isArray(value) && value.length <= most ? value : refuse();

// Array.from, so that a hole is read too.
const list =
  <T>(item: Read<T>, most: number): Read<T[]> =>
  (value) =>
    Array.from(array(value, most), item);

const pair =
  <A, B>(first: Read<A>, second: Read<B>): Read<[A, B]> =>
  (value) => {
    const both = array(value, 2);
    return [first(both[0]), second(both[1])];
  };

const plain = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : refuse();

const record =
  <K extends string, T>(key: Read<K>, item: Read<T>, most: number): Read<Record<K, T>> =>
  (value) => {
    const entries = Object.entries(plain(value));
    if (entries.length > most) refuse();
    return Object.fromEntries(entries.map(([k, v]) => [key(k), item(v)])) as Record<K, T>;
  };

type Fields = Record<string, Read<unknown>>;

const object =
  <F extends Fields>(fields: F): Read<{ [K in keyof F]: ReturnType<F[K]> }> =>
  (value) => {
    const from = plain(value);
    const to: Record<string, unknown> = {};
    for (const [key, read] of Object.entries(fields)) {
      const field = read(from[key]);
      if (field !== undefined) to[key] = field;
    }
    return to as { [K in keyof F]: ReturnType<F[K]> };
  };

/** An index that is inside its list. */
const inList =
  <T extends { index: number; list: unknown[] }>(read: Read<T>): Read<T> =>
  (value) => {
    const found = read(value);
    return found.index < found.list.length ? found : refuse();
  };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEMO = /^demo:(0|[1-9][0-9]{0,5})$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const PICTURE = /^data:image\/(jpeg|png);base64,/;

const songId: Read<SongId> = (value) =>
  typeof value === 'string' && (UUID.test(value) || DEMO.test(value))
    ? (value as SongId)
    : refuse();

const isBase64 = (data: string) => data.length % 4 === 0 && BASE64.test(data);

const base64 =
  (most: number): Read<string> =>
  (value) => {
    const data = text(most)(value);
    return isBase64(data) ? data : refuse();
  };

const picture: Read<string> = (value) => {
  const address = text(LIMITS.cover)(value);
  const start = PICTURE.exec(address)?.[0];
  return start && isBase64(address.slice(start.length)) ? address : refuse();
};

const BUTTONS: readonly Button[] = ['menu', 'next', 'play', 'previous', 'select'];
// The names are those of the site's noises.js.
export const NOISES: readonly NoiseName[] = [
  'click',
  'hold',
  'cableIn',
  'cableOut',
  'earphonesIn',
  'earphonesOut',
  ...BUTTONS.flatMap((button) => [`${button}Down`, `${button}Up`] as const),
];

const seq = whole(0, Number.MAX_SAFE_INTEGER);
const index = whole(0, LIMITS.songs - 1);
/** Seconds of a song, or a time. */
const time = between(0, Number.MAX_SAFE_INTEGER);
const angle = between(-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
const percent = between(0, 100);
const turned = whole(-LIMITS.turn, LIMITS.turn);
const name = text(LIMITS.name);
const word = text(LIMITS.word);
const songIds = list(songId, LIMITS.songs);
const rows = list(word, LIMITS.rows);
const repeat = oneOf<Repeat>('off', 'one', 'all');

const note: Read<Tune['notes'][number]> = object({
  step: whole(0, 383),
  hz: between(1, 22_050),
  steps: whole(1, 384),
  level: between(0, 1),
  wave: oneOf('sine', 'triangle'),
});

// The app makes a sound file of a tune, so its size is held down too.
const tuneRound: Read<Tune> = object({
  stepSeconds: between(0.01, 1),
  steps: whole(1, 384),
  notes: list(note, LIMITS.notes),
});

const tune: Read<Tune> = (value) => {
  const read = tuneRound(value);
  return read.notes.every(({ step }) => step < read.steps) ? read : refuse();
};

const inventedSong: Read<InventedSong> = object({
  id: songId,
  title: name,
  artist: name,
  album: name,
  seconds: between(0, 600),
  tune,
});

const pageSong: Read<PageSong> = object({
  id: songId,
  title: name,
  artist: name,
  mainArtist: name,
  album: name,
  genre: optional(name),
  composer: optional(name),
  seconds: time,
  hasCover: flag,
});

const savedPlayer: Read<SavedPlayer> = object({
  volume: percent,
  volumeLimit: percent,
  brightness: percent,
  model: word,
  version: word,
  settings: record(word, word, LIMITS.rows),
  onTheGo: songIds,
  savedLists: list(
    object({
      name: text(LIMITS.listName),
      songs: songIds,
      seed: optional(songId),
    }),
    LIMITS.lists,
  ),
  ratings: list(pair(songId, whole(0, 5)), LIMITS.songs),
  clocks: list((clock) => clock, LIMITS.clocks),
  main: rows,
  music: orNull(rows),
  queue: orNull(inList(object({ source: songIds, list: songIds, index }))),
});

/** The checks that stored.ts shares: part of what is stored arrives through the bridge. */
export const CHECKS = {
  between,
  flag,
  list,
  object,
  optional,
  orNull,
  plain,
  refuse,
  savedPlayer,
  songId,
  text,
  whole,
};

// A check for every type of message, or this file doesn't typecheck.
type Checks<M extends { type: string }> = {
  [T in M['type']]: Read<Omit<Extract<M, { type: T }>, 'type'>>;
};

const FROM_PAGE: Checks<FromPage> = {
  ready: object({}),
  failed: object({ reason: oneOf('script', 'graphics') }),
  play: inList(
    object({
      seq,
      source: songIds,
      list: songIds,
      index,
      seconds: time,
      playing: flag,
      repeat,
    }),
  ),
  move: object({ seq, index, id: songId, seconds: time, playing: flag, repeat }),
  stop: object({ seq }),
  loudness: object({ value: between(0, 1) }),
  sleep: object({ at: orNull(time) }),
  noise: object({ name: oneOf(...NOISES), heard: flag, felt: flag }),
  noises: object({
    model: word,
    wavs: record(oneOf(...NOISES), base64(LIMITS.wav), NOISES.length),
  }),
  invented: object({
    songs: list(inventedSong, LIMITS.invented),
    covers: record(name, base64(LIMITS.cover), LIMITS.invented),
  }),
  cover: object({ id: songId, ask: seq }),
  said: object({ text: text(LIMITS.said) }),
  size: object({ full: flag }),
  save: object({ site: text(LIMITS.site), state: savedPlayer }),
  yourMusic: object({}),
  copy: object({ text: text(LIMITS.copy) }),
  atHome: object({}),
  drawingStopped: object({}),
  firstDrawing: object({ done: flag }),
};

const TO_PAGE: Checks<ToPage> = {
  status: object({ seq, index, id: songId, seconds: time, duration: time, playing: flag }),
  ended: object({ seq }),
  active: object({ active: flag }),
  library: object({
    library: object({
      own: flag,
      songs: list(pageSong, LIMITS.songs),
      recent: songIds,
      available: word,
    }),
  }),
  cover: object({ ask: seq, data: orNull(picture) }),
  press: object({ button: oneOf(...BUTTONS), down: flag, back: optional(flag) }),
  turn: object({ rows: turned }),
  volume: object({ steps: turned }),
  motion: object({ alpha: angle, beta: angle, gamma: angle, at: time }),
  battery: object({ level: between(0, 1), charging: flag }),
  drawing: object({ on: flag }),
};

function read<M extends { type: string }>(checks: Checks<M>, value: unknown): M {
  const message = plain(value);
  const { v, type } = message;
  if (v !== 1 || typeof type !== 'string' || !Object.hasOwn(checks, type)) refuse();
  const check = checks[type as M['type']] as Read<object>;
  return { type, ...check(message) } as M;
}

/** The message of the page that this text holds, or null. It never throws. */
export function readFromPage(json: string): FromPage | null {
  try {
    return json.length > LIMITS.message ? null : read<FromPage>(FROM_PAGE, JSON.parse(json));
  } catch {
    // A message that is refused. The app counts those, and tags its reports with how many.
    return null;
  }
}

/** The message of the app that this value is, or null. It never throws. */
export function readToPage(value: unknown): ToPage | null {
  try {
    return read<ToPage>(TO_PAGE, value);
  } catch {
    // A message that is refused: the page drops it (player/host.js).
    return null;
  }
}
