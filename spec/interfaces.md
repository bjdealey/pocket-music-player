# Interfaces: Pocket Music Player V1

Three boundaries: the page and the app, the app and `packages/shared`, the app and what is stored. The types live in
`packages/shared/src/` and are the contract; this file explains them.

## Songs

```ts
type SongId = string & { readonly __brand: 'SongId' }; // own songs: a UUID; invented ones: 'demo:<n>'

/** What the page gets for each song. `n` is the track's place, already used for the order. */
type PageSong = {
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
type PageLibrary = {
  own: boolean; // false: the page uses the site's invented songs, with ids demo:0, demo:1, ... in album order
  songs: PageSong[]; // in album order
  recent: SongId[]; // "Recently Added", newest first
  available: string; // free space, such as '12.3 GB'
};
```

The page turns this into the site's own library shape (`albumOrder`, `songs`, `artists`, `playlists`, `available`) with the site's
own `groupBy` and `sortedByTitle`. Artists are grouped by `mainArtist`: the album artist, or else the artist.
Two albums with one name by different album artists get a different key: the site groups by the album's name, so the
second is shown as `Name (Artist)`.

## The page

`apps/mobile/scripts/build-player.mjs` makes `apps/mobile/assets/player.html` from `index.html` and the modules it uses:

1. Reads the site's files, drops the `?v=` parts, and puts the pictures of the fronts in as `data:` addresses.
2. Replaces four modules: `spotify.js` and `afresh.js` wholly; `sound.js` by one that sends noises to the app, and that takes the
   tunes' notes from the site's module, kept under another name; and `brands.js`' `loadSongs`, which returns the app's library.
3. Makes the edits listed in `apps/mobile/player/edits.mjs`: `{ file, find, put, why }`. `find` must be there exactly once.
   They hand the running player to the bridge, start the script from the text in the page, let a model change load the
   modules from memory, add the "Your Music" row, and take out Spotify's.
4. Adds the content security policy, the modules as JSON, and the bridge.

It runs from `postinstall` in `apps/mobile/package.json` (so also in CI and at Expo), from Jest's global setup, and as `player:build`.
The app reads the file as an asset and gives it to the web view as text, with the base address `https://player.invalid/`. That
address is never loaded: it only gives the page an origin of its own.

Before the page runs, the app puts `globalThis.fromApp = { library, saved }` into it. JSON is escaped so that
`<`, U+2028 and U+2029 can't end the script.

## The bridge

JSON both ways. Page to app: `ReactNativeWebView.postMessage`. App to page: `globalThis.hear(message)`. Each message is
`{ v: 1, type, ... }`. An unknown type or a bad shape is dropped and counted; the count, not the message, goes to the crash report's
context. Both sides are built together, so `v` never needs to match an older one.

### Page to app

```ts
type FromPage =
  | { type: 'ready' } // the page runs; stops the 20 s clock
  | { type: 'failed'; reason: 'script' | 'graphics' }
  | {
      type: 'play';
      seq: number;
      list: SongId[];
      index: number;
      seconds: number;
      playing: boolean;
      repeat: Repeat;
    }
  | { type: 'move'; seq: number; index: number; seconds: number; playing: boolean; repeat: Repeat } // same list
  | { type: 'stop'; seq: number } // the queue is over
  | { type: 'loudness'; value: number } // 0 to 1, the player's volume as the site hears it
  | { type: 'sleep'; at: number | null } // milliseconds since 1970, or no timer
  | { type: 'noise'; name: NoiseName; felt: boolean }
  | { type: 'noises'; model: string; wavs: Record<NoiseName, string> } // base64, for the model shown
  | { type: 'tunes'; tunes: Record<SongId, Tune> } // once, for the invented songs
  | { type: 'cover'; id: SongId; ask: number }
  | { type: 'said'; text: string } // what the screen says, for screen readers
  | { type: 'size'; full: boolean } // Fill Screen hides the app's bar
  | { type: 'save'; state: SavedPlayer } // at most once a second, and when hidden
  | { type: 'yourMusic' }
  | { type: 'atHome' }; // Menu was pressed by Back on the main menu
type Repeat = 'off' | 'one' | 'all';
type NoiseName =
  | 'click'
  | 'holdOn'
  | 'cableIn'
  | 'cableOut'
  | 'earphonesIn'
  | 'earphonesOut'
  | `${'menu' | 'next' | 'play' | 'previous' | 'select'}${'Down' | 'Up'}`;
type Tune = {
  stepSeconds: number;
  steps: number;
  notes: { step: number; hz: number; steps: number; level: number; wave: 'sine' | 'triangle' }[];
};
```

The noise names in the page's messages are those of the site's `noises.js`; if they differ from this list, the site's are used.

### App to page

```ts
type ToPage =
  | {
      type: 'status';
      seq: number;
      index: number;
      id: SongId;
      seconds: number;
      duration: number;
      playing: boolean;
    }
  | { type: 'ended'; seq: number } // the queue played to its end
  | { type: 'active'; active: boolean } // the app is in front or not
  | { type: 'library'; library: PageLibrary } // songs were added or removed
  | { type: 'cover'; ask: number; data: string | null } // a data: address
  | { type: 'press'; button: Button; down: boolean } // the native buttons, and Back
  | { type: 'turn'; rows: number } // Up and Down, or volume, in rows
  | { type: 'motion'; alpha: number; beta: number; gamma: number; at: number }
  | { type: 'battery'; level: number; charging: boolean };
```

### Who decides

The app's audio is the clock, and the page follows it.

- The page sends `play` when the queue's songs or their order change, and `move` when the listener goes elsewhere: another song, a
  place in it, pause, or Repeat. Each has the next `seq`. The app does it, and puts that `seq` in every `status` from then on.
- The page ignores a `status` with an older `seq` than the last it sent. From the others it takes song, place and playing.
- `status` comes twice a second while playing, and at once on every change.
- While the page follows a song, its `update` tells the site's code that the song still loads, so that the site's clock stands still and the place
  comes from `status` alone. In between, the page counts on from the last one, up to the song's end but not past it. The page
  never goes to the next song by itself.
- After `active: false` the page sends nothing but `save`. After `active: true` it first waits for a `status` (or `ended`), and takes it over whole.
- Fast forward and rewind move the place in the page, with the music silent, and end in one `move`.
- A `library` message keeps the queue: songs that are gone leave it, by ID. If the current one is gone the app has already moved on, and says so in
  its next `status`.

## Playback in the app

```ts
type Player = {
  // apps/mobile/src/playback/player.ts
  play(list: readonly SongId[], index: number, at: Start): void;
  move(index: number, at: Start): void;
  stop(): void;
  setLoudness(value: number): void;
  setSleep(at: number | null): void;
  forget(ids: ReadonlySet<SongId>): void; // removed songs leave the queue
  subscribe(hear: (status: PlayerStatus) => void): () => void;
};
type Start = { seconds: number; playing: boolean; repeat: Repeat };
type PlayerStatus = {
  seq: number;
  index: number;
  id: SongId;
  seconds: number;
  duration: number;
  playing: boolean;
  ended: boolean;
};
```

It uses one `AudioPlaylist` of `expo-audio`, which goes from song to song by itself and has the lock screen's controls.

- The system's list holds a window: up to 10 songs before the current one and 40 after it. When fewer than 10 are left ahead, more
  are added at its end, which doesn't disturb the song that plays. Songs are never taken out in front while one plays.
- With Repeat All, the songs after the last are the first ones again. Repeat One is the playlist's own `single` loop.
- On `trackChanged` it updates the lock screen's title, artist, album and cover.
- Audio mode: plays in silent mode, plays in the background, and takes the sound for itself (`doNotMix`), so that a call pauses it.
- Sleep is checked at each status while playing, which also comes with the phone locked.
- A song that gives an error, or isn't loaded 10 seconds after its turn, is marked and skipped.

`packages/shared/src/queue.ts` has the pure parts: `windowOf`, `topUp`, `placeInQueue` (the window's index to the queue's) and `without`.

## Invented songs

`renderTune(tune, rate): Int16Array` in `packages/shared/src/tune.ts` renders one round of a tune. The site's notes repeat after 96
steps, so a song is that round again and again up to its length, written as a WAV file (mono, 16 bit, 22,050 Hz) in the cache folder.
The current song and the next are made ahead; at most 6 files are kept. If the 96 steps no longer hold on the site, a test fails.

## Library in the app

```ts
type Library = {
  // apps/mobile/src/library/library.ts
  songs(): readonly StoredSong[];
  add(
    files: readonly PickedFile[],
    options: { signal: AbortSignal; onProgress(done: number, all: number): void },
  ): Promise<AddResult>;
  remove(ids: ReadonlySet<SongId>): Promise<void>;
  markUnplayable(id: SongId): Promise<void>;
  subscribe(hear: () => void): () => void;
};
type AddResult = {
  added: SongId[];
  skipped: { name: string; reason: SkipReason }[];
  cancelled: boolean;
};
type SkipReason = 'notMusic' | 'alreadyThere' | 'noSpace' | 'cantRead';
```

`add` never throws for a single file: each ends in `added` or `skipped`. Names in `skipped` are for the screen only.

## What is stored

In the app's document folder. Paths are relative, since iOS moves the folder at updates.

```
music/<id>.<mp3|m4a|flac|wav>
covers/<hash>.jpg             at most 600 by 600, one for each different picture
library.json                  { version: 1, songs: StoredSong[] }
player.json                   { version: 1, site: string, player: SavedPlayer | null, feel: boolean }
```

```ts
type StoredSong = {
  id: SongId;
  file: string;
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
  cover?: string;
  unplayable?: true;
};
/** `site` in player.json is the site's own localStorage entry, `ipod-1g`, word for word. */
type SavedPlayer = {
  volume: number;
  volumeLimit: number;
  brightness: number;
  model: string;
  version: string;
  settings: Record<string, string>; // put back only for the same model and version
  onTheGo: SongId[];
  savedLists: { name: string; songs: SongId[]; seed?: SongId }[];
  ratings: [SongId, number][];
  clocks: unknown[];
  queue: { source: SongId[]; list: SongId[]; index: number; seconds: number } | null;
};
```

- **Writing:** to `<file>.new`, then moved over the old one. One write at a time, in order.
- **Adding:** the file is copied to `music/`, then its tags read, then `library.json` is written. A file in `music/` that `library.json` doesn't
  know is taken away at the next start, unless `library.json` was unreadable: then all files there are read again.
- **Removing:** `library.json` is written first, then the files are deleted.
- **Reading:** `readLibrary(text)` and `readPlayer(text)` return `{ ok: true, value } | { ok: false }`, and never throw. A later version raises
  `version` and adds a step from the one before; an older app that meets a newer version treats the file as unreadable and keeps it as `<file>.kept`.
- `duration` from the audio player corrects `seconds` when they differ by more than a second.

## Sentry

The template's `initSentry`, with `beforeSend` and `beforeBreadcrumb` that drop console and navigation details and cut any `file:` address or path to
`<file>`. Tags it may add: model, whether the songs are own or invented, how many songs (rounded to tens, hundreds, thousands), and how many bridge messages
were dropped. Errors in the page arrive as `failed`, with a reason from the list above and no text.

## Errors

Inside the app, results that can be expected (`SkipReason`, unreadable files) are values. Exceptions are bugs, and go to Sentry.
