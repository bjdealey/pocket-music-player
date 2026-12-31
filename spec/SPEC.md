# Spec: Pocket Music Player — V1

## Objective

An iPhone and Android app that is its owner's everyday music player, in the form of the site's 3D models: the wheel under
the thumb, with clicks you hear and feel. The user and a few invited friends get it through TestFlight and a Google Play
testing track. Success is that they listen through it every day.

The listener adds music files they own. Everything stays on the phone and works without a network or an account.

## How it works

The app has three parts. The decisions behind them are in `docs/adr/`.

1. **The player page.** The site's own page and modules, unchanged in the repo, are put into one HTML file when the app
   is installed for development or built. It runs in a web view and draws the models, the screens and the menus. A short,
   checked list of edits and four replacement modules connect it to the app.
2. **The app.** Expo code that owns the music files, the library, the playback queue, the lock screen, haptics, the
   noises and everything that is saved. Music never plays in the page, because phones stop a page when they are locked.
3. **The bridge.** Typed messages between the two, checked on both sides, in `packages/shared`.

A trial on 2026-12-30 ran the site's page this way in Chromium: three models drew, one changed into another in place, and
a library of 5,000 songs loaded and its queue was made. It was not tried on a phone or in WebKit, which iPhones use.

## Requirements

### R1. The player

- R1.1 All 15 models in all their colors, with their versions, menus, Cover Flow, Brick, clocks, photos and Simulator
  settings, look and act as on the site at the commit the app was built from. What differs is only what this spec says.
- R1.2 The page is made from the files at the repo's root by a script. The script never writes to them. If an edit no
  longer finds its place exactly once, the script fails and names it.
- R1.3 Wheel, buttons, Hold, turning the body, plugs and cords work by touch, as on the site.
- R1.4 The model turns a little with the phone's tilt, from the phone's own sensor, unless Tilt is off or the phone asks
  for less motion. The app asks for no permission for it.
- R1.5 The battery shown is the phone's.
- R1.6 The app is upright only. No system bar, notch or part of the app covers the model at any size but Fill Screen.
- R1.7 Spotify is gone from the app: its menu row, its code and its addresses.
- R1.8 Android's Back does what Menu does. On the main menu it leaves the app, and the music goes on.
- R1.9 If the page's process ends, or the page does not start within 20 seconds, the app loads it again, once; a page that starts resets that count. The 20 seconds count only while the app is in front, and a page lost in the background is loaded when the app comes back. If the second try fails, a screen says so, with "Try again" and "Your music". The music goes on throughout, and the new page takes it over as it is.
- R1.10 Where 3D graphics are missing, the site's own front picture shows, and the controls work on it.
- R1.11 Two things differ from the site on purpose. A song starts at once, without the wait for the disk to spin up. And time that passed while the app was away counts only for the music and the Sleep Timer: the player isn't switched off by it.

### R2. Clicks you hear and feel

- R2.1 The clicker, buttons, Hold and plugs make the site's noises for the model shown, made from the site's own figures.
- R2.2 Each click of the wheel and each press of a button is felt too. At more than 20 clicks a second, some may be left out.
- R2.3 Clicker "Off" silences the wheel's clicks, and they are still felt. A switch on the "Your music" screen turns what is felt on or off. The third generation's buttons have no noise, as on the site.
- R2.4 Noises never pause, lower or restart the music. In silent mode on iPhone the noises are silent only if the music
  is too: both follow one rule, that the player plays in silent mode.

### R3. Music of one's own

- R3.1 A "Your music" button below the player opens a native screen. It is hidden in Fill Screen; there, and everywhere
  else, Settings, Simulator, "Your Music" on the player opens the same screen.
- R3.2 "Add files" opens the phone's file picker for several files at once. MP3, M4A (AAC, and ALAC where the phone can
  play it), FLAC and WAV are taken. Others are skipped, and the result says which and why.
- R3.3 Files go into the app's own storage, one at a time, with progress and Cancel. What was added before Cancel stays. The original is not touched. The screen stays awake meanwhile. In the background adding may pause, and it goes on when the app comes back. If the app was ended, what was added is there, and a line says that adding was cut short.
- R3.4 Title, artist, album artist, album, genre, composer, track and disc number, duration and cover come from the file.
  Without a title, the file's name is used; without an artist or album, "Unknown Artist" and "Unknown Album".
- R3.5 A file that is already there (same size and same SHA-256, worked out by the system from the file) is not added twice.
- R3.6 Too little space is found before the app copies a file, and said plainly. A copy that fails leaves nothing behind, and neither do the copies that the phone's picker makes. (On iPhone the picker itself copies first; the app then moves that copy, so a song is never there twice.)
- R3.7 Albums are in disc and track order, and the rest is sorted by the site's rules. "Recently Added" is a playlist with
  the 50 newest songs.
- R3.8 Covers show on Now Playing, in Cover Flow, beside the menus and on the lock screen. A song without one shows what
  the site shows for it.
- R3.9 The invented songs, with their covers and tunes, are there until the first own song is added, and come back when the last one is removed. At either change, an invented song or own song that is playing stops, and playlists and ratings of the songs that went go too.
- R3.10 The screen lists the songs, with search, and says how much space they take. A song, or all of them, can be removed
  after a question. If the playing song is removed, the next one plays, or the music stops.
- R3.11 After songs are added or removed, the player shows the new library without a restart, and what is playing goes on
  with its queue, less the songs removed. On-The-Go, saved playlists and ratings stay, less those songs.

### R4. Playing

- R4.1 Music goes on with the phone locked or another app in front, from song to song, through a whole queue, with
  Shuffle and Repeat as set on the player.
- R4.2 The lock screen and the notification show title, artist, album and cover, and have play, pause, next, previous and
  the place in the song. Headphone and car buttons work too.
- R4.3 Whatever was done there shows on the player within a second of coming back to it.
- R4.4 A call or another app's sound pauses the music. It goes on by itself only where the system says it should.
  Unplugging the headphones pauses it.
- R4.5 The player's volume, its volume limit and its fast forward and rewind act on the music. Its Sleep Timer stops the
  music on time, also while the phone is locked.
- R4.6 The invented songs play by the same path as files, so all of R4 is true of them too. Their tunes are written as sound files on the phone when they are needed, and their covers come from the page.
- R4.7 A file that cannot be played is skipped, and marked "Can't be played" on the "Your music" screen, until it does play. It is tried again each time its turn comes. If nothing in the queue
  can be played, the music stops.
- R4.8 Settings that have no effect on the site's sound, such as EQ and Sound Check, have none here either.

### R5. What is kept

- R5.1 Kept when the app closes or the page loads again: the model, colors, versions, sizes and tuning (as the site keeps
  them), and also the volume, the player's settings, On-The-Go and saved playlists, ratings, clocks, the chosen rows of the main and Music menus, and the queue with its place. The place is the real one, also after hours with the phone locked, to within 15 seconds. Not kept, as on the site: stopwatch times, the Screen Lock combination, and the fifth Nano's radio, walks and recordings.
- R5.2 After a restart of the app the queue is there, paused.
- R5.3 What is saved has a version number, and a later version of the app can read it. A file that cannot be read is set aside,
  not deleted: the copy from the save before is tried, and then the library is built again from the music files that are there, with the same IDs.
- R5.4 A crash while saving never loses the library.

### R6. Privacy

- R6.1 No server and no account. The app itself connects only to Sentry, and the page to nothing at all.
- R6.2 Crash reports hold no song, artist, album, playlist or file names, and no message of the bridge. Errors about files, tags and sound are reported only as a fixed code with the kind of file. A crash of the system's own code is sent by Sentry's native part as it is: it holds addresses in the program and the phone's model, and the app gives it no names.
- R6.3 "Your music" has a short text that says what is kept, where, and what a crash report holds. It also says that alarms ring only while the app is open.

### R7. For everyone

- R7.1 With a screen reader on, or with "Show buttons" on in "Your music", native buttons below the player do all the wheel and buttons do: Up, Down, Select, Menu, Previous, Play or pause, Next, and Volume up and down. Up and Down turn the wheel by one row, whatever that does on the page shown; the volume buttons change only the volume, on every page. They stay in Fill Screen. What the player's screen says is read out as it changes.
- R7.2 The player's own small screen keeps its size with the system's text size, as part of the picture; Large and Fill
  Screen enlarge it. All native text follows the system's size, up to the largest, with nothing cut off.
- R7.3 Native screens follow light and dark mode, and meet WCAG 2.2 AA for contrast and 44 pt (iOS) or 48 dp (Android) for touch.
- R7.4 With "reduce motion" on, the player moves as the site does then.

## Key screens

| Screen             | `testID`                                    | Large text                                    | Screen reader                                   | No network       |
| ------------------ | ------------------------------------------- | --------------------------------------------- | ----------------------------------------------- | ---------------- |
| Player             | `player`; `player-ready` once the page runs | Bar and buttons grow; the model gets the rest | Buttons of R7.1, changes read out               | Same as with one |
| Your music         | `music`                                     | Rows wrap                                     | Rows with title and artist, remove as an action | Same as with one |
| Adding             | `adding`, on top of Your music              | Wraps, scrolls                                | Progress read out at each 10%                   | Same as with one |
| Player can't start | `player-failed`                             | Wraps, scrolls                                | Title first                                     | Same as with one |

`home` and its screen from the template go; the smoke flow opens `player` instead.

## Tech stack

Expo SDK 58, React Native, TypeScript strict, Expo Router. `react-native-webview`, `expo-audio`, `expo-file-system`,
`expo-document-picker`, `expo-haptics`, `expo-sensors`, `expo-battery`, `expo-image-manipulator`, `expo-asset`, `expo-keep-awake`, `expo-clipboard` and `expo-crypto`, each at the version Expo expects. `music-metadata` reads the files' tags. Sentry for crashes. iOS and Android versions are the
lowest that this Expo SDK supports. No server.

## Commands

```
pnpm install                                 also makes the player page
pnpm factory:check                           typecheck, lint, format, tests for what changed
pnpm typecheck | pnpm lint | pnpm test | pnpm build
pnpm --filter ./apps/mobile player:build     makes the player page again after the site changed
pnpm --filter ./apps/mobile start            development
npm run original:test                        the site's own tests
```

## Project structure

```
*.js, index.html, *.webp      the site: read by the page's script, never changed
apps/mobile/scripts/          build-player.mjs, which makes assets/player.html (not committed)
apps/mobile/player/           what goes into the page: the edits and the replacement modules, with tests
apps/mobile/src/app/          routes: index (player), music
apps/mobile/src/screens/      screens and their tests
apps/mobile/src/playback/     queue window, lock screen, noises, invented tunes
apps/mobile/src/library/      adding, removing, storing
apps/mobile/.maestro/         smoke flows
packages/shared/src/          bridge messages, library types, sorting, tune rendering: no React and no Expo
```

## Code style

As the template: Prettier with single quotes and 100 columns, named exports, small functions, `type` over `interface`.

```ts
/** The songs handed to the phone's player: a few before the current one, more after it. */
export function windowOf(list: readonly SongId[], index: number): QueueWindow {
  const first = Math.max(0, index - SONGS_BEFORE);
  return { first, songs: list.slice(first, index + SONGS_AFTER + 1) };
}
```

## Testing strategy

- **Shared code** (Vitest): bridge validation, sorting, queue window, tune rendering, stored formats, with old formats as fixtures.
- **App** (jest-expo, React Native Testing Library): screens, adding and removing with a fake file system, the playback
  controller with a fake audio player.
- **The page** (Jest, `node` environment): the script against the site's real files; every edit found once; no `http` address left that
  the page could load; the replacement modules against the site's real `ipod.js`.
- **The page in browsers** (`player:test`, with Playwright): every model in every color starts, draws and takes a press, and its picture is compared with the site's own page in the same browser: at most 0.5% of the pixels may differ, outside the captions. A workflow of its own, `player-page.yml`, runs it in Chromium and WebKit for each pull request that touches the site or the page, and for each push to `develop`.
- **Smoke flows** (Maestro, on both systems for each push to `develop`): start to `player-ready`, turn on "Show buttons" in "Your music", start a song with them, and see it named as playing.
- **By hand on a phone, before inviting testers:** a list in `docs/device-check.md`: locked phone for 30 minutes,
  headphone buttons, a call, noises over music, adding 100 files, and the feel of the wheel.
- **Preview builds only** (those GitHub makes for the smoke flows, never those for testers): "Add files" takes files that the app made itself, since a flow can't use the system's picker, and "Your music" has a row that rehearses a failed start. On Android the page draws the 3D model with less: one pixel for each CSS pixel and no antialiasing, since GitHub's emulator has no graphics chip. What the page shows, says and can be touched stays the same.
- New logic is tested first. Each bug gets a failing test first.

## Boundaries

- **Always:** keep the site's files as they are; validate every message from the page; store relative paths; run
  `pnpm factory:check`.
- **Record in the ledger and go on** (nobody is asked during Build): a package not listed here, a change of the stored format.
- **Never:** play music in the page; load anything from a network in the page; put song names or paths in a log or crash
  report; commit `android/`, `ios/`, secrets or `player.html`; add names, logos or pictures of Apple or Spotify.

## Success criteria

1. Both smoke flows pass on the iOS simulator and the Android emulator.
2. `player-page.yml` passes for all 15 models in all colors in Chromium and WebKit, and a check shows that the site's files are unchanged.
3. With 5,000 songs, the limits in `CONSTRAINTS.md` hold.
4. Every requirement above has a test, or a line in `docs/device-check.md` where only a phone can show it.
5. On the owner's phone, a queue plays for 30 minutes locked, and lock screen and headphone buttons work.

## Out of scope (deferred)

- Spotify, Apple Music and other streaming: need accounts and a network.
- A public store listing: the models look much like iPods, and would need body designs of their own.
- Syncing between phones, and any server.
- Playing videos: the menus are there, as on the site.
- Tablet layouts and turning the phone sideways.
- Desktop, and a product site: a product of its own. The present site stays as it is.
- An effect for EQ, Sound Check and Audio Crossfade.
- Editing tags; making playlists outside the player; importing playlist files; adding whole folders.
- Alarms that ring while the app is in the background: the page that rings them is stopped then.
- CarPlay and Android Auto screens (their play buttons do work), widgets, and a watch app.

## Assumptions

- The invented songs are replaced by the listener's own, not mixed with them.
- Friends with an iPhone are added to the owner's App Store Connect team, so that they count as internal testers and no build waits for Apple's review. That is the owner's step.
- A TestFlight build stops working after 90 days. From day 75 on, the iPhone app says so on "Your music", with the date.
- "All their colors" and the versions are those the site has.
- On iPhone, music in the app's storage counts in the phone's own backup. On Android the app's backup is off, because it would be over the limit.

- After songs are added or removed, the player's menus go back to the main menu, as on the site. The music goes on.

## Open questions

None. Gate 1 is the place to change anything above.
