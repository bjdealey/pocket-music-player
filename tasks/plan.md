# Implementation Plan: Pocket Music Player V1

Source spec: spec/SPEC.md

The tasks are GitHub Issues, made from `spec/cycles/v1/plan.json`. The list below is only their order.

## Overview

An Expo app shows the site's own page in a web view, made from the site's files by a script, and plays the listener's music itself with `expo-audio`. Checked messages join the two. The template already builds and runs, and each issue leaves it so. The page in WebKit and the phone's player and noises are the least certain parts, so they come first.

## Architecture Decisions

The decisions are in `docs/adr/`. These add to them:

- **Our own page modules are part of the site's module graph.** They are added to the page's list of modules and imported by the page's script, so a change of model makes them again with the site's own. What must outlive that is on one object of `page.js`.
- **One checker for both sides.** `packages/shared/src/bridge.ts` is put into the page through Node's `stripTypeScriptTypes`, so it can't drift from the app's.
- **FromApp goes into the page as a JSON block, not as code.** A `<script type="application/json">` doesn't run, so the content policy needs no hash for it, and a song's name can't become code.
- **Two Jest projects:** `app` with jest-expo, and `page` in plain Node, whose tests run the site's modules in a child process.
- **Flows can't use the system's file picker or make a page fail.** Verify wants every key screen opened by a flow, and no flow step may be optional. So a preview build (`EXPO_PUBLIC_ENVIRONMENT` is `preview`) picks files it made itself, and has a row that rehearses a failed start. Tests show that other builds have neither.
- **`apps/mobile/src/page/`** holds the app's side of the page: its text, the controller, sensors, saving and restarting.

## Task List

### Phase 1: The two risks first: the page and the sound

- [ ] `native-packages`: Add the native packages with no permission but the notification one (high)
- [ ] `bridge-messages`: Check every message between the page and the app (high)
- [ ] `queue-window`: Work out which songs of the queue the phone gets (low)
- [ ] `music-player`: Play a queue from song to song with the phone's own player (medium)
- [ ] `noises-and-taps`: Make each click heard and felt on the phone (medium)
- [ ] `page-build`: Build one page from the site's files, with checked edits (high)
- [ ] `page-loader`: Start the page from memory under a strict content policy (high)
- [ ] `page-host`: Connect the running player to the bridge (high)
- [ ] `page-in-browsers`: Run the page of all 15 models in Chromium and WebKit (medium)
- [ ] `player-page-workflow`: Add the workflow that tests the page in both browsers (high)
- [ ] `compare-with-site`: Compare every model and color with the site (low)

### Checkpoint 1

- [ ] `player-page.yml` is green: all 15 models in all colors, in Chromium and WebKit. The player and the noises pass their tests with fakes.
- [ ] `pnpm factory:check` passes on `develop`.

### Phase 2: A player that is heard

- [ ] `page-boot`: Give the page its data as text that can't become code (high)
- [ ] `player-screen`: Show the player on the app's first screen (high)
- [ ] `private-reports`: Keep names and paths out of crash reports (high)
- [ ] `invented-tunes`: Turn the invented songs' notes into sound (medium)
- [ ] `invented-files`: Play the invented songs as files (medium)
- [ ] `page-clock`: Take the song's clock out of the page (medium)
- [ ] `page-playing`: Tell the app what the listener plays (medium)
- [ ] `page-following`: Let the player follow the app's music (medium)
- [ ] `player-connected`: Hear the song that is chosen on the player (high)
- [ ] `lock-screen`: Control the music from the lock screen and headphones (medium)
- [ ] `page-noises`: Hear and feel the clicks of the model shown (medium)
- [ ] `sleep-timer`: Stop the music when the Sleep Timer ends (medium)

### Checkpoint 2

- [ ] `mobile-preview` opens the player on both systems, and its first screen is the player.
- [ ] `pnpm factory:check` passes on `develop`.

### Phase 3: One's own music

- [ ] `stored-formats`: Read what is stored, in this and older formats (high)
- [ ] `safe-documents`: Save without ever losing the last good copy (high)
- [ ] `place-kept`: Keep the real place in the queue (medium)
- [ ] `library-order`: Sort the songs as the site does (low)
- [ ] `song-tags`: Read title, artist and cover from a music file (high)
- [ ] `cover-files`: Keep one small picture for each cover (medium)
- [ ] `add-songs`: Add music files to the library (high)
- [ ] `library-start`: Put the library right when the app starts (high)
- [ ] `page-library`: Show the listener's songs on the player (high)
- [ ] `library-to-page`: Play one's own songs from the player (medium)
- [ ] `covers-to-page`: Show the songs' covers on the player (medium)
- [ ] `music-screen`: List the listener's songs on "Your music" (low)
- [ ] `pick-files`: Pick several music files at once (high)
- [ ] `adding-screen`: Show how adding music goes on (low)
- [ ] `remove-songs`: Remove songs from the phone (high)
- [ ] `unplayable-songs`: Skip a song that can't be played (medium)

### Checkpoint 3

- [ ] In the preview, files are added, shown and played, and can be removed.
- [ ] `pnpm factory:check` passes on `develop`.

### Phase 4: What is kept, and starting again

- [ ] `page-saves`: Save and bring back what was made on the player (high)
- [ ] `app-saves`: Keep the player as it was when the app closes (high)
- [ ] `page-restart`: Load the player again when the system ended it (medium)
- [ ] `player-failed`: Say when the player can't start (low)

### Checkpoint 4

- [ ] Ending the app or the page at any moment brings back model, queue and place.
- [ ] `pnpm factory:check` passes on `develop`.

### Phase 5: The phone, and everyone

- [ ] `no-spotify`: Take Spotify out of the page (low)
- [ ] `page-asks`: Let the player open "Your music" and fill the screen (medium)
- [ ] `phone-sensors`: Turn the player with the phone and show its battery (medium)
- [ ] `native-buttons`: Offer native buttons for all the wheel does (medium)
- [ ] `screen-read-aloud`: Read out what the player's screen says (low)
- [ ] `music-switches`: Switch buttons and taps on "Your music" (medium)
- [ ] `music-privacy`: Say on "Your music" what is kept and sent (low)
- [ ] `android-back`: Let Android's Back do what Menu does (low)

### Checkpoint 5

- [ ] The player can be used with VoiceOver and TalkBack alone.
- [ ] `pnpm factory:check` passes on `develop`.

### Phase 6: Proof

- [ ] `touch-in-browsers`: Prove touch and the fallback picture in both browsers (low)
- [ ] `smoke-play`: Play a song in the smoke flow (low)
- [ ] `device-check`: List what only a phone can show (low)

### Checkpoint 6

- [ ] Every requirement has a test or a line in `docs/device-check.md`.
- [ ] `pnpm factory:check` passes on `develop`.

## Notes for Build

From a trial of the page on 2026-12-30, in Chromium only. It isn't in the repo.

- The built page was 5.2 MB. The site's inline module script is found by `/<script type="module">([\s\S]*?)<\/script>/`, and there is one.
- The loader took each module's text, replaced every import found by `/(?<=\bfrom ')\.\/[^']+(?=')/g` with the blob address of that module, made once for each start, and then imported the script's own blob address. This works since no two modules of the site import each other.
- `afresh.js` became `export const loadAfresh = async (text) => globalThis.remake(text);`, and `becomeAnother` read `script[data-host]` in place of `script[type=module]`.
- Replacements of `sound.js` import `tuneOf` and `notesAt` from `./sound-site.js`, and `noisesOf` and `samplesOf` from `./noises.js`.
- With `spotify.js` replaced by silent exports of the same names, the rest of the page ran.
- Playwright: `page.route('https://player.invalid/', …)` answered with the page. It has drawn when `.stage.modelled` is there. Models 1, 5 and nano4 drew, nano4 turned into nano2 on the open page, and 5,000 songs loaded and gave a queue.

Found while planning, in the code as it is now:

- These anchors for edits are there exactly once, without the `?v=` parts: `if (CLIENT_ID && !before) connectSpotify();`, `document.querySelector('script[type=module]')`, `if (request?.spotify) kept.spotifyPressed();`, `if (request?.ownApp) location.assign('own-app.html');`, `navigator.getBattery?.().then(`, `addEventListener('deviceorientation',`, `if (window.DeviceOrientationEvent?.requestPermission)`, `document.documentElement.requestFullscreen?.().catch(() => {});`, `await navigator.clipboard.writeText(JSON.stringify(tuning, null, 2));`, `const passed = (now - last) / 1000;` in index.html; `if (ipod.sleepLeft && (ipod.sleepLeft -= seconds) <= 0) return powerOff(ipod);`, `if (queue.seconds >= nowPlaying(ipod).seconds) finishSong(ipod);`, `queue.wait = buffer.length ? REFILL_SECONDS : SPIN_UP_SECONDS;`, `...(ipod.simulator.spotify ? [link('spotify')] : []),` and `if (ipod.settings.clicker !== 'Off') ipod.clicks += 1;` in ipod.js. `location.reload();` is there twice.
- Expo SDK 58 supports iOS from 16.4. `Map.groupBy` in library.js needs 17.4.
- For all 15 models and 23 invented songs, `notesAt` repeats after 96 steps. All 15 models' modules load in one Node process from a folder for each, with `localStorage` set first, in about a second.
- `expo-audio` 58.0.12: its plugin asks for the microphone on Android unless `recordAudioAndroid` is false. The status of `AudioPlaylist` has no error.
- Jest with jest-expo can't run its tests in the `node` environment. Two `projects` can, and `--passWithNoTests=false` with a file name still fails when that file isn't there.
- `music-metadata` 13 is an ES module, with `parseFromTokenizer` in the entry that isn't Node's.

## Where each requirement is built

| Requirement | Issues                                                              |
| ----------- | ------------------------------------------------------------------- |
| R1.1        | `compare-with-site`, `page-in-browsers`                             |
| R1.2        | `page-build`                                                        |
| R1.3        | `touch-in-browsers`                                                 |
| R1.4        | `phone-sensors`, `native-packages`                                  |
| R1.5        | `phone-sensors`                                                     |
| R1.6        | `native-packages`, `player-screen`, `page-asks`                     |
| R1.7        | `no-spotify`                                                        |
| R1.8        | `android-back`                                                      |
| R1.9        | `page-restart`, `player-failed`                                     |
| R1.10       | `page-host`, `touch-in-browsers`                                    |
| R1.11       | `page-clock`                                                        |
| R2.1        | `page-noises`, `noises-and-taps`                                    |
| R2.2        | `noises-and-taps`, `page-noises`                                    |
| R2.3        | `page-noises`, `music-switches`                                     |
| R2.4        | `noises-and-taps`, `music-player`                                   |
| R3.1        | `music-screen`, `page-asks`                                         |
| R3.2        | `pick-files`, `add-songs`                                           |
| R3.3        | `add-songs`, `adding-screen`, `library-start`                       |
| R3.4        | `song-tags`, `library-order`                                        |
| R3.5        | `add-songs`                                                         |
| R3.6        | `add-songs`, `library-start`                                        |
| R3.7        | `library-order`, `page-library`                                     |
| R3.8        | `cover-files`, `covers-to-page`, `lock-screen`                      |
| R3.9        | `invented-tunes`, `page-library`, `library-to-page`, `remove-songs` |
| R3.10       | `music-screen`, `remove-songs`                                      |
| R3.11       | `page-library`, `library-to-page`                                   |
| R4.1        | `music-player`, `invented-files`                                    |
| R4.2        | `lock-screen`                                                       |
| R4.3        | `page-following`, `player-connected`                                |
| R4.4        | `music-player`                                                      |
| R4.5        | `page-playing`, `sleep-timer`                                       |
| R4.6        | `invented-tunes`, `invented-files`                                  |
| R4.7        | `unplayable-songs`                                                  |
| R4.8        | `page-playing`                                                      |
| R5.1        | `page-saves`, `app-saves`, `place-kept`                             |
| R5.2        | `app-saves`                                                         |
| R5.3        | `stored-formats`, `safe-documents`, `library-start`                 |
| R5.4        | `safe-documents`                                                    |
| R6.1        | `page-loader`, `private-reports`, `player-screen`                   |
| R6.2        | `private-reports`, `unplayable-songs`                               |
| R6.3        | `music-privacy`                                                     |
| R7.1        | `native-buttons`, `screen-read-aloud`, `music-switches`             |
| R7.2        | `player-screen`, and each screen's issue                            |
| R7.3        | `music-screen`, `player-failed`, `native-buttons`                   |
| R7.4        | `touch-in-browsers`, `phone-sensors`                                |

`device-check` closes the list: each requirement has a test, or a line for a check on a phone.

## Risks and Mitigations

| Risk                                                                                     | Impact | Mitigation                                                                                                                                                 |
| ---------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Locked playback or the noises' delay fails on a real phone, which no check here can show | High   | ADR 0003 accepts it. Both are built first, each behind a small interface with a named fallback. `docs/device-check.md` tests them before anyone is invited |
| The page doesn't start in WebKit                                                         | High   | `page-in-browsers` and `player-page-workflow` come before anything that needs the page                                                                     |
| Software graphics on the preview's devices are too slow for 20 seconds to `ready`        | Medium | `ready` is sent when the software runs, before the model is drawn                                                                                          |
| The site changes under an edit                                                           | Medium | The build stops and names the edit                                                                                                                         |
| Two issues change `edits.mjs` or `controller.ts` at once                                 | Medium | Dependencies put most of them in a row. Edits are a list, so conflicts are small                                                                           |
| A mistake loses the library                                                              | High   | Those issues are high risk, and test a crash after each step of a save                                                                                     |
| Files of the invented songs fill the phone (a song takes 7 to 14 MB)                     | Low    | At most 6 files, in the cache folder                                                                                                                       |

## Assumptions

- `{ type: 'copy' }` is added to the bridge. The spec lists `expo-clipboard`, but the interfaces have no message that would use it.
- The queue's window for invented songs is 1 before and 3 after, not 10 and 40: their files must be there first, and at most 6 are kept.
- iPads run the iPhone app as it is (`supportsTablet: false`), since tablet layouts are out of scope.
- After songs are added or removed, the player's menus go back to the main menu, as after the site's own sync. The music goes on.
- A pixel counts as different when a channel is more than 16 of 255 apart. The spec gives the 0.5% but not this.
- The check that the site's files are unchanged runs for pull requests into `develop` and pushes to it. Run on the owner's own change to the site into `main`, it would always fail.
- `player-page.yml` isn't made a required check of the branch rules, which would be the owner's step.
- When a song can't be played, the 10 seconds decide, as `AudioPlaylist` tells of no error.
- None of the owner's files is replaced. The app reads them, and only the page that is built from them differs.

## Open Questions

None. Gate 1 is the place to change anything above.
