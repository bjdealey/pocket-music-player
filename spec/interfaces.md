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
   modules from memory, add the "Your Music" row, take out Spotify's and the disk's wait, and give the clock to the app (see "Who decides").
4. Adds what older web views lack and the site uses, such as `Map.groupBy`, which iOS has only from 17.4.
5. Adds the content security policy (`default-src 'none'`; scripts only `blob:` and the page's own inline ones, by hash; inline styles; pictures only `data:` and `blob:`), the modules as JSON, and the bridge.

It runs from `postinstall` in `apps/mobile/package.json` (so also in CI and at Expo), from Jest's global setup, and as `player:build`.
The app reads the file as an asset and gives it to the web view as text, with the base address `https://player.invalid/`. That
address is never loaded: it only gives the page an origin of its own.

Before any script of the page runs, the app puts this into it, and the page's `localStorage` entry `ipod-1g` is set to `site`:

```ts
type FromApp = {
  library: PageLibrary;
  site: string | null; // the site's own settings, word for word
  saved: SavedPlayer | null;
  place: { index: number; id: SongId; seconds: number } | null; // the app's own, newer than anything in `saved`
  now: { status: Status; list: SongId[]; source: SongId[]; sleepAt: number | null } | null; // what the app is playing or holds paused
};
```

With `now`, the page takes the queue, place and Sleep Timer over as they are, starts its `seq` above the one given, and sends nothing about playing until the
listener does something. Without it, it restores the queue from `saved` and `place`, paused, and sends one `play` with `playing: false`.

JSON is escaped so that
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
    } // same list; dropped if index and id disagree
  | { type: 'stop'; seq: number } // the queue is over
  | { type: 'loudness'; value: number } // 0 to 1, the player's volume as the site hears it
  | { type: 'sleep'; at: number | null } // milliseconds since 1970, or no timer
  | { type: 'noise'; name: NoiseName; heard: boolean; felt: boolean } // Clicker off: felt, not heard
  | { type: 'noises'; model: string; wavs: Partial<Record<NoiseName, string>> } // base64; some models lack some
  | { type: 'invented'; songs: InventedSong[]; covers: Record<string, string> } // once; covers by album, base64 JPEG
  | { type: 'cover'; id: SongId; ask: number }
  | { type: 'said'; text: string } // what the screen says, for screen readers
  | { type: 'size'; full: boolean } // Fill Screen hides the app's bar
  | { type: 'save'; site: string; state: SavedPlayer } // when something in it changed, at most once a second, and when hidden
  | { type: 'yourMusic' }
  | { type: 'copy'; text: string } // Simulator's Copy Values, at most 2,000 characters
  | { type: 'atHome' }; // Menu was pressed by Back on the main menu
type Repeat = 'off' | 'one' | 'all';
type InventedSong = {
  id: SongId;
  title: string;
  artist: string;
  album: string;
  seconds: number;
  tune: Tune;
};
type NoiseName =
  | 'click'
  | 'hold'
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

A test runs the checks of these messages on what the site's real modules give for all 15 models. The names are those of the site's `noises.js`.

### App to page

```ts
type Status = {
  seq: number;
  index: number;
  id: SongId;
  seconds: number;
  duration: number;
  playing: boolean;
};
type ToPage =
  | ({ type: 'status' } & Status) // `playing` is what is wanted: true too while a song loads
  | { type: 'ended'; seq: number } // the queue played to its end
  | { type: 'active'; active: boolean } // the app is in front or not
  | { type: 'library'; library: PageLibrary } // songs were added or removed
  | { type: 'cover'; ask: number; data: string | null } // a data: address
  | { type: 'press'; button: Button; down: boolean } // the native buttons, and Back
  | { type: 'turn'; rows: number } // Up and Down: the wheel, by rows
  | { type: 'volume'; steps: number } // 5 points each, within the limit, on every page
  | { type: 'motion'; alpha: number; beta: number; gamma: number; at: number }
  | { type: 'battery'; level: number; charging: boolean };
```

### Who decides

The app's audio is the clock, and the page follows it.

- The page sends `play` when the queue's songs or their order change, and `move` when the listener goes elsewhere: another song, a
  place in it, pause, or Repeat. Each has the next `seq`. The app does it, and puts that `seq` in every `status` from then on.
- The page ignores a `status` with an older `seq` than the last it sent. From the others it takes song, place and playing.
- `status` comes twice a second while playing, and at once on every change.
- Edits in `ipod.js` and the page's script take the clock from the site's code: its song time counts on only up to the song's end, it never goes to the next
  song or ends the queue by itself, and its Sleep Timer never fires. Only `status` and `ended` do these. One step of its clock is at most 0.25 seconds long, so a
  gap doesn't switch the player off, turn pages or finish a game.
- A `status` that plays turns the player on if it is off. When the Sleep Timer has run out, the app pauses and says so in a `status`, and the page switches the player off.
- Tests run these rules against the site's real `ipod.js`, with a gap of 40 minutes, for Repeat Off, One and All, playing and paused.
- After `active: false` the page sends nothing but `save`. After `active: true` it first waits for a `status` (or `ended`), and takes it over whole.
- Fast forward and rewind move the place in the page, with the music silent, and end in one `move`.
- On a `library` message the page makes the site's library anew and then puts back, by ID, the queue, On-The-Go, saved playlists with their seeds, and ratings, less the songs that are gone. The site's own `changeLibrary` would empty them. It sends no `save` in between. If the current one is gone the app has already moved on, and says so in
  its next `status`.

## Playback in the app

```ts
type Player = {
  // apps/mobile/src/playback/player.ts
  play(
    seq: number,
    queue: { source: readonly SongId[]; list: readonly SongId[] },
    index: number,
    at: Start,
  ): void;
  move(seq: number, index: number, id: SongId, at: Start): void;
  stop(seq: number): void;
  now(): FromApp['now']; // for a page that starts while something plays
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
  are added at its end, which doesn't disturb the song that plays. Songs are never taken out in front while one plays. For the invented songs it is 1 before and 3 after, since at most 6 of their files are kept.
- With Repeat All, the songs after the last are the first ones again. Repeat One is the playlist's own `single` loop.
- On `trackChanged` it updates the lock screen's title, artist, album and cover.
- Audio mode: plays in silent mode, plays in the background, and takes the sound for itself (`doNotMix`), so that a call pauses it.
- Sleep is checked at each status while playing, which also comes with the phone locked.
- It writes `place.json` at each new song, at each pause, and every 15 seconds while playing.
- A song that gives an error, or isn't loaded after 10 seconds of its turn without an interruption, is marked and skipped. The 10 seconds are the only sign there is: `AudioPlaylist` tells of no error. The mark goes when it plays.
- Noises use players of their own, made ready when `noises` arrives, and never touch the audio mode.

`packages/shared/src/queue.ts` has the pure parts: `windowOf`, `topUp`, `placeInQueue` (the window's index to the queue's) and `without`.

## Invented songs

`renderTune(tune, rate): Int16Array` in `packages/shared/src/tune.ts` renders one round of a tune. The site's notes repeat after 96
steps, so a song is that round again and again up to its length, written as a WAV file (mono, 16 bit, 22,050 Hz) in the cache folder.
The current song and the next are made ahead, also in the background; at most 6 files are kept. If the 96 steps no longer hold on the site, a test fails.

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
type PickedFile = { uri: string; name: string; bytes: number | null; isCopy: boolean }; // isCopy: iPhone's picker always makes one, which is moved
type AddResult = {
  added: SongId[];
  skipped: { name: string; reason: SkipReason }[];
  cancelled: boolean;
};
type SkipReason = 'notMusic' | 'alreadyThere' | 'noSpace' | 'cantRead';
```

The picker is opened with `copyToCacheDirectory: false`, so that Android reads the original directly. What pickers left behind is deleted after adding and at each start. The hash is `file.digest('SHA-256')`, which the system works out from the file.

`add` never throws for a single file: each ends in `added` or `skipped`. Names in `skipped` are for the screen only.

## What is stored

In the app's document folder. Paths are relative, since iOS moves the folder at updates.

```
music/<id>.<mp3|m4a|flac|wav>
covers/<hash>.jpg             at most 600 by 600, one for each different picture
library.json                  { version: 1, songs: StoredSong[], adding: boolean }
library.old.json              the one before it
player.json                   { version: 1, site: string | null, player: SavedPlayer | null, feel: boolean, buttons: boolean }
place.json                    { version: 1, index: number, id: SongId, seconds: number }, written by the app alone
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
  model: string; // String() of the site's own, which is a number for some
  version: string;
  settings: Record<string, string>; // put back only for the same model and version
  onTheGo: SongId[];
  savedLists: { name: string; songs: SongId[]; seed?: SongId }[];
  ratings: [SongId, number][];
  clocks: unknown[]; // checked against the site's cities
  main: string[]; // the rows chosen for the main menu, and for Music
  music: string[] | null;
  queue: { source: SongId[]; list: SongId[]; index: number } | null; // the place in the song is in place.json
};
```

- **Writing:** to `<file>.new`, then moved over the old one. One write at a time, in order.
- **Adding:** the file is copied or moved to `music/`, then its tags are read. `library.json` is written every 20 files and at the end, with `adding: true` until then. At a start, a file in `music/` that `library.json` doesn't know is read and added if `adding` is true, and otherwise deleted.
- **Building again:** if `library.json` can't be read, `library.old.json` is, and files it doesn't know are read and added. If that can't be read either, every file in `music/` is read. The ID always comes from the file's name. A song without a title is then called "Unknown Title", and `addedAt` is the file's own date.
- **Removing:** `library.json` is written first, then the files are deleted.
- **Reading:** `readLibrary(text)` and `readPlayer(text)` return `{ ok: true, value } | { ok: false }`, and never throw. A later version raises
  `version` and adds a step from the one before; an older app that meets a newer version treats the file as unreadable and keeps it as `<file>.kept`.
- `duration` from the audio player corrects `seconds` when they differ by more than a second.

## Sentry

The template's `initSentry`, with no console, navigation or network breadcrumbs. Errors about files, tags and sound are caught where they happen and reported as `{ code, format }`, never with the message they came with. `beforeSend` is the second net: it replaces the text of every other error that mentions `file:`, `content:` or the app's folders by a fixed one, whole. Files are only ever named by ID, so a native crash report can't hold a song's name. Songs that can't be played give one event for each session, with format, code and count. Tags it may add: model, whether the songs are own or invented, how many songs (rounded to tens, hundreds, thousands), and how many bridge messages
were dropped. Errors in the page arrive as `failed`, with a reason from the list above and no text.

## Errors

Inside the app, results that can be expected (`SkipReason`, unreadable files) are values. Exceptions are bugs, and go to Sentry.
