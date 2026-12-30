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

- [ ] #2: Add the native packages with no permission but the notification one (high)
- [ ] #3: Check every message between the page and the app (high)
- [ ] #4: Work out which songs of the queue the phone gets (low)
- [ ] #5: Play a queue from song to song with the phone's own player (medium)
- [ ] #6: Make each click heard and felt on the phone (medium)
- [ ] #7: Build one page from the site's files, with checked edits (high)
- [ ] #8: Start the page from memory under a strict content policy (high)
- [ ] #9: Connect the running player to the bridge (high)
- [ ] #10: Run the page of all 15 models in Chromium and WebKit (medium)
- [ ] #11: Add the workflow that tests the page in both browsers (high)
- [ ] #12: Compare every model and color with the site (low)

### Checkpoint 1

- [ ] `player-page.yml` is green: all 15 models in all colors, in Chromium and WebKit. The player and the noises pass their tests with fakes.
- [ ] `pnpm factory:check` passes on `develop`.

### Phase 2: A player that is heard

- [ ] #13: Give the page its data as text that can't become code (high)
- [ ] #14: Show the player on the app's first screen (high)
- [ ] #15: Keep names and paths out of crash reports (high)
- [ ] #16: Turn the invented songs' notes into sound (medium)
- [ ] #17: Play the invented songs as files (medium)
- [ ] #18: Take the song's clock out of the page (medium)
- [ ] #19: Tell the app what the listener plays (medium)
- [ ] #20: Let the player follow the app's music (medium)
- [ ] #21: Hear the song that is chosen on the player (high)
- [ ] #22: Control the music from the lock screen and headphones (medium)
- [ ] #23: Hear and feel the clicks of the model shown (medium)
- [ ] #24: Stop the music when the Sleep Timer ends (medium)

### Checkpoint 2

- [ ] `mobile-preview` opens the player on both systems, and its first screen is the player.
- [ ] `pnpm factory:check` passes on `develop`.

### Phase 3: One's own music

- [ ] #25: Read what is stored, in this and older formats (high)
- [ ] #26: Save without ever losing the last good copy (high)
- [ ] #27: Keep the real place in the queue (medium)
- [ ] #28: Sort the songs as the site does (low)
- [ ] #29: Read title, artist and cover from a music file (high)
- [ ] #30: Keep one small picture for each cover (medium)
- [ ] #31: Add music files to the library (high)
- [ ] #32: Put the library right when the app starts (high)
- [ ] #33: Show the listener's songs on the player (high)
- [ ] #34: Play one's own songs from the player (medium)
- [ ] #35: Show the songs' covers on the player (medium)
- [ ] #36: List the listener's songs on "Your music" (low)
- [ ] #37: Pick several music files at once (high)
- [ ] #38: Show how adding music goes on (low)
- [ ] #39: Remove songs from the phone (high)
- [ ] #40: Skip a song that can't be played (medium)

### Checkpoint 3

- [ ] In the preview, files are added, shown and played, and can be removed.
- [ ] `pnpm factory:check` passes on `develop`.

### Phase 4: What is kept, and starting again

- [ ] #41: Save and bring back what was made on the player (high)
- [ ] #42: Keep the player as it was when the app closes (high)
- [ ] #43: Load the player again when the system ended it (medium)
- [ ] #44: Say when the player can't start (low)

### Checkpoint 4

- [ ] Ending the app or the page at any moment brings back model, queue and place.
- [ ] `pnpm factory:check` passes on `develop`.

### Phase 5: The phone, and everyone

- [ ] #45: Take Spotify out of the page (low)
- [ ] #46: Let the player open "Your music" and fill the screen (medium)
- [ ] #47: Turn the player with the phone and show its battery (medium)
- [ ] #48: Offer native buttons for all the wheel does (medium)
- [ ] #49: Read out what the player's screen says (low)
- [ ] #50: Switch buttons and taps on "Your music" (medium)
- [ ] #51: Say on "Your music" what is kept and sent (low)
- [ ] #52: Let Android's Back do what Menu does (low)

### Checkpoint 5

- [ ] The player can be used with VoiceOver and TalkBack alone.
- [ ] `pnpm factory:check` passes on `develop`.

### Phase 6: Proof

- [ ] #53: Prove touch and the fallback picture in both browsers (low)
- [ ] #54: Play a song in the smoke flow (low)
- [ ] #55: List what only a phone can show (low)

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

| Requirement | Issues                       |
| ----------- | ---------------------------- |
| R1.1        | #12, #10                     |
| R1.2        | #7                           |
| R1.3        | #53                          |
| R1.4        | #47, #2                      |
| R1.5        | #47                          |
| R1.6        | #2, #14, #46                 |
| R1.7        | #45                          |
| R1.8        | #52                          |
| R1.9        | #43, #44                     |
| R1.10       | #9, #53                      |
| R1.11       | #18                          |
| R2.1        | #23, #6                      |
| R2.2        | #6, #23                      |
| R2.3        | #23, #50                     |
| R2.4        | #6, #5                       |
| R3.1        | #36, #46                     |
| R3.2        | #37, #31                     |
| R3.3        | #31, #38, #32                |
| R3.4        | #29, #28                     |
| R3.5        | #31                          |
| R3.6        | #31, #32                     |
| R3.7        | #28, #33                     |
| R3.8        | #30, #35, #22                |
| R3.9        | #16, #33, #34, #39           |
| R3.10       | #36, #39                     |
| R3.11       | #33, #34                     |
| R4.1        | #5, #17                      |
| R4.2        | #22                          |
| R4.3        | #20, #21                     |
| R4.4        | #5                           |
| R4.5        | #19, #24                     |
| R4.6        | #16, #17                     |
| R4.7        | #40                          |
| R4.8        | #19                          |
| R5.1        | #41, #42, #27                |
| R5.2        | #42                          |
| R5.3        | #25, #26, #32                |
| R5.4        | #26                          |
| R6.1        | #8, #15, #14                 |
| R6.2        | #15, #40                     |
| R6.3        | #51                          |
| R7.1        | #48, #49, #50                |
| R7.2        | #14, and each screen's issue |
| R7.3        | #36, #44, #48                |
| R7.4        | #53, #47                     |

#55 closes the list: each requirement has a test, or a line for a check on a phone.

## Risks and Mitigations

| Risk                                                                                     | Impact | Mitigation                                                                                                                                                 |
| ---------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Locked playback or the noises' delay fails on a real phone, which no check here can show | High   | ADR 0003 accepts it. Both are built first, each behind a small interface with a named fallback. `docs/device-check.md` tests them before anyone is invited |
| The page doesn't start in WebKit                                                         | High   | #10 and #11 come before anything that needs the page                                                                                                       |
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
