# Intent: Pocket Music Player

Confirmed by the user in the interview on 2026-12-30.

- **Outcome:** an iPhone and Android app that is the user's everyday music player, in the form of the site's 3D
  models: the wheel under the thumb, with clicks you hear and feel.
- **User:** the user and a few invited friends, through TestFlight and a Google Play testing track.
- **Why now:** (assumed, and accepted in the restatement) the site already works well, but a browser page can't be a
  daily player with your own music.
- **Success:** they listen through it every day. Music keeps playing with the phone locked or another app in front, and
  the lock screen and headphone buttons work.
- **Music:** the listener adds files they own (MP3, M4A, FLAC, WAV). Artists, albums and covers come from the files. The
  invented songs are there until they add their own. Everything stays on the phone and works offline, with no account.
- **Models:** all 15, in all their colors, with their own menus, Cover Flow, Brick, clocks, photos and Simulator
  settings, matching the site.
- **Constraint:** the app reuses the site's code, so that the models stay true to it. The site stays as it is, unchanged.
- **Privacy:** crash reports go to Sentry, without song names or files.
- **Out of scope:** Spotify, Apple Music and other streaming, a public store listing, syncing between phones, playing
  videos, tablet layouts, desktop, and any server.

Known and accepted: the models look much like iPods. That is low risk among invited testers, but a public listing could
well be rejected for it, and would need body designs of its own.

## Already in this repo

- A browser site in plain JavaScript modules at the root (about 14,000 lines with tests), without dependencies or a build
  step. `python3 serve.py` serves it on port 8012; `npm test` runs `node --test`: 286 tests, all passing, in about 37 s.
- `ipod.js` holds the software: state, menus, settings, playback queue, Brick. It has the most to reuse.
- `body.js` draws the bodies with WebGL from measurements, and `cords.js` the cords. `view.js` holds sizes and the viewing
  angle, `tilt.js` the turn with the phone's tilt, `wheel.js` turns pointer movement into wheel counts.
- `screen*.js`, `panel*.js`, `font.js`, `drawing.js`, `covers.js` and `photos.js` draw the screens, the pictures and the
  covers in code, pixel by pixel; 2D canvas is used to show them. `front*.webp` are pictures of the fronts, per color.
- `sound.js` and `noises.js` make the tunes and clicks with Web Audio. `spotify.js` and `own-app.html` are Spotify's.
- `library.js` holds the invented songs, grouped and sorted; `setLibrary` puts another library in their place.
- `index.html` (1,120 lines) connects it all to the browser: input, drawing, turning, saving.
- `generation.js` reads the chosen model once from `localStorage` (`ipod-1g`) when modules load, and most sizes follow from
  it. So choosing most models loads the modules again (`afresh.js`), and imports carry a `?v=` query. `library.js` uses
  top-level await. The app has to deal with each of these.
- `brands.js` holds the names and marks shown: neutral ones, none that belong to anyone else.
- No server, no CI, no data of users beyond the browser's own storage.

## Settled for the product

- Title: Pocket Music Player
- Platforms: mobile
- Stores: ios, android
- Identifier: com.bjdealey.pocketmusicplayer (confirmed; it can never change once a store has the app)
