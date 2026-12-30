# 0003: The app plays the music, with expo-audio's playlist

Status: accepted. Date: 2026-12-30.

## Context

Music must go on from song to song with the phone locked, and answer the lock screen and headphones. The site plays in the page and counts time itself.

## Decision

The app owns the queue and plays it with `AudioPlaylist` from `expo-audio`, which goes on by itself, natively, on both systems. The page sends what the listener does and
follows the app's clock. The system gets a window of the queue, not all of it, since iOS makes an item for each song at once.

The invented songs are rendered to WAV files, so that there is one path for all music. The player's noises are short WAV files too, made in the page
from the site's figures and played by a few ready `expo-audio` players, with a haptic tap.

Checked on 2026-12-30 in the source of `expo-audio` 58.0.12, not on a phone: `AudioPlaylist` uses `AVQueuePlayer` and ExoPlayer, has `add`, `skipTo`, `seekTo`, `loop`, `trackChanged`,
and `setActiveForLockScreen` with next and previous, and on Android runs as a media service in the foreground.

**This is the greatest risk of the product, and Gate 1 accepts it:** locked playback and the noises' delay can be proven only on a phone, and a build for a phone needs the owner's Expo and Apple accounts. So the
player and the noises are built first, each behind a small interface of its own. If the playlist fails, `react-native-track-player` takes its place behind `Player`; if the noises are late, `react-native-audio-api` does behind `Noises`.

## Alternatives

- **Playing in the page:** stops when the phone is locked.
- **`react-native-track-player`:** made for this, but one more third-party native package, and whether its current version (4.1.2) works with this React Native wasn't checked.
- **One `AudioPlayer` and the next song from JavaScript:** a gap between songs, and risky in the background.
- **Noises with Web Audio in the page:** it isn't certain how iOS mixes a web view's sound with the app's own.
- **`react-native-audio-api` for the noises:** probably quicker, but a second audio engine to agree with the first. It's what to try if the noises are late.

## Consequences

- On iOS, going back a song makes the system's list again, with a short gap. The lock screen's "previous" goes to the song before, where the player's own button starts the song again first.
- With one set of details for the lock screen, the app has to update them at each song. On a phone that is slow to wake the app, the old title can show for a moment.
- Songs follow each other nearly without a gap, but nothing promises it.
