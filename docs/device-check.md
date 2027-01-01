# Device check

What only a phone can show. Do it before inviting anyone else to try the app.

[Checks](#checks) ·
[If locked playback or the noises fail](#if-locked-playback-or-the-noises-delay-fails) ·
[Library limits](#library-limits-with-5000-songs) ·
[Proof of every requirement](#proof-of-every-requirement)

## Before you start

- Install the app from TestFlight (iPhone) or Google Play's internal testing (Android).
- Use a phone about four years old, one iPhone and one Android phone. The limits are for those.
- Write down what you tested on:

| Phone   | Model | System version | App version | Date |
| ------- | ----- | -------------- | ----------- | ---- |
| iPhone  |       |                |             |      |
| Android |       |                |             |      |

- Under each check, tick a phone if it did what "Expected" says. If it did not, leave the box open
  and write what happened.

### Files to test with

Make them on a computer with [ffmpeg](https://ffmpeg.org/download.html), in `bash` or `zsh`, then
copy the folders and the single files to the phone (iPhone: AirDrop or iCloud Drive, into Files;
Android: USB or Drive).

```sh
# many/: 5,000 songs of one second each, about 25 MB in all
mkdir many && ffmpeg -nostdin -loglevel error -f lavfi -i sine=duration=1 -b:a 32k one.mp3
for n in $(seq 1 5000); do
  ffmpeg -nostdin -loglevel error -i one.mp3 -c copy -metadata title="Song $n" \
    -metadata artist="Artist $((n % 300))" -metadata album="Album $((n % 400))" many/$n.mp3
done

# hundred/: 100 files of 8 MB, about 800 MB in all
mkdir hundred && ffmpeg -nostdin -loglevel error -f lavfi -i sine=duration=200 -b:a 320k big.mp3
for n in $(seq 1 100); do
  ffmpeg -nostdin -loglevel error -i big.mp3 -c copy -metadata title="Big $n" hundred/$n.mp3
done

# one Apple Lossless file, and one that is cut off and can't be played
ffmpeg -nostdin -loglevel error -f lavfi -i sine=duration=30 -c:a alac alac.m4a
ffmpeg -nostdin -loglevel error -f lavfi -i sine=duration=60 -c:a aac good.m4a
head -c 50000 good.m4a > broken.m4a

# one FLAC and one WAV file, and one kind of audio that the app doesn't take
ffmpeg -nostdin -loglevel error -f lavfi -i sine=duration=30 -metadata title="Tone FLAC" tone.flac
ffmpeg -nostdin -loglevel error -f lavfi -i sine=duration=30 -metadata title="Tone WAV" tone.wav
ffmpeg -nostdin -loglevel error -f lavfi -i sine=duration=5 other.aiff
```

For listening checks, also copy a few albums of real music, with covers.

The app skips a file that it already has, as "Already in your music". So where a check adds
`hundred/` again, remove all the songs first: "Your music", then "Remove all".

## Checks

D1 to D6 are the limits of `CONSTRAINTS.md`, "Checked on a phone".

### D1. Start to a player that answers, with 5,000 songs

1. Add all of `many/`. If the file picker can't take all of them at once, add them in parts, and
   write down the largest part that worked and how long the adding took.
2. Close the app (swipe it away). Film the screen, or take a stopwatch.
3. Tap the icon and keep turning the wheel until the menu moves.

Expected: the menu moves within 4 s of the tap. Songs lists all 5,000.

Result:

- [ ] iPhone:
- [ ] Android:

### D2. Turning the wheel and the body

1. With the 5,000 songs, open Songs and turn the wheel fast, both ways.
2. Drag the body of the model round. Tap it twice to bring the front back.
3. If in doubt, film the screen with a second phone at 120 or 240 frames a second.

Expected: no visible stutter; aim for 50 frames a second.

Result:

- [ ] iPhone:
- [ ] Android:

### D3. Press to a noise and a tap

1. Film your finger pressing Select, with sound, with a second phone. In a video editor, count
   the time from the frame where the finger touches to the start of the click in the sound.
2. Turn the wheel slowly and feel each click.
3. Close the app (swipe it away) and open it, so that no sound file is ready. Choose an invented
   song (before adding music, or after removing all), and turn the wheel and press at once, while
   its sound file is still being written.

Expected: under 100 ms from press to noise, and the tap is felt with no delay you can notice, also
right after a song is chosen.

Result:

- [ ] iPhone:
- [ ] Android:

### D4. Coming back to the app

1. Play an album of short songs. Lock the phone for 5 minutes.
2. Unlock and open the app. Film it.
3. Also pause, skip and seek from the lock screen, then open the app again.

Expected: within 1 s the player shows the right song, place and playing or paused.

Result:

- [ ] iPhone:
- [ ] Android:

### D5. Adding 100 files of 8 MB

1. "Your music", "Add files", choose all of `hundred/`. Start a stopwatch.
2. While it runs, leave the screen (Android: Back; iPhone: swipe from the left edge) and use the
   player: turn, choose a song, listen. Go back to "Your music".
3. Don't touch the phone for a minute.
4. Remove all the songs. Add `hundred/` again, switch to another app halfway, then come back.
5. Remove all the songs. Add `hundred/`, close the app halfway, then open it.
6. Remove all the songs. Add `hundred/` and tap Cancel halfway.

Expected: 100 files within 5 minutes, and the player stays usable. The screen stays awake while
adding. Adding may pause in the background and goes on when you come back. After the app was closed,
what was added is there, and a line says that adding was cut short. After Cancel, what was added
stays. The originals are untouched.

Result:

- [ ] iPhone:
- [ ] Android:

### D6. Battery, playing locked for an hour

1. Charge to 100%, unplug, start a long queue, lock the phone.
2. After one hour, read the battery level.

Expected: at most 5% used.

Result:

- [ ] iPhone:
- [ ] Android:

### D7. Locked for 30 minutes

1. Play a queue of your own songs with Shuffle on and Repeat All (player: Settings).
2. Lock the phone and listen for 30 minutes or more. On Android, don't charge it, so that the
   system's battery saving can act.
3. Do it again with the invented songs, and with another app in front instead of the lock.

Expected: the music goes on from song to song, with no stop and no long gap.

Result:

- [ ] iPhone:
- [ ] Android:

### D8. Lock screen and notification

1. Play songs with covers, lock the phone.
2. Look at title, artist, album and cover over several songs, also one without a cover, and an
   invented song.
3. Use play, pause, next, previous and the place in the song. On Android, use the notification too.

Expected: the details are those of the song that plays, and every control works. A song without a
cover shows none. On iPhone, "previous" goes to the song before, with a short gap, and does nothing
on the queue's first song.

Result:

- [ ] iPhone:
- [ ] Android:

### D9. Headphone buttons

1. With wired or Bluetooth headphones, lock the phone and use play, pause, next and previous.
2. Open the app, pause the music, turn the wheel so that it clicks, then press the headphone's
   play button.

Expected: the buttons act on the music, also right after a click. On Android, "previous" more than
a few seconds into a song starts that song again.

Result:

- [ ] iPhone:
- [ ] Android:

### D10. Car buttons

1. Connect the phone to a car (Bluetooth or cable) and start a queue.
2. Use the car's play, pause, next and previous. Watch what the car's screen shows.

Expected: the buttons work as on the headphones. CarPlay and Android Auto have no screens of their
own for this app.

Result:

- [ ] iPhone:
- [ ] Android:

### D11. A call, and another app's sound

1. While music plays, have someone call. Answer, talk, hang up. Also decline a call.
2. Play a video or a voice message in another app, then stop it. Let a navigation app speak.

Expected: the music pauses. It goes on by itself only where the system says it should, and never
starts when you had paused it.

Result:

- [ ] iPhone:
- [ ] Android:

### D12. Unplugging headphones

1. While music plays, pull out wired headphones, then do the same by switching Bluetooth ones off.
2. Once with the phone locked.

Expected: the music pauses at once, and does not go on through the speaker.

Result:

- [ ] iPhone:
- [ ] Android:

### D13. Silent mode

Start with no kept queue: a kept queue hides the problem of issue #142. With one, the app sets up its
sound as it starts, so closing and opening the app is not enough.

1. Delete the app (iPhone: "Delete App", not "Offload App") and install it again. The songs you added
   and your settings go with it.
2. Set the iPhone to silent (the switch or the Action button) and open the app. **Before choosing any
   song**, turn the wheel and press buttons in the menus. Don't set the Sleep Timer.
3. Start a song (an invented one will do), and turn the wheel again.
4. Then, with that queue kept, close the app and open it again. Turn the wheel before you press Play.
5. On Android, set the ringer to silent and do the same.

Expected: on iPhone the music plays, and the noises are heard at steps 2, 3 and 4, since the player
plays in silent mode. From reading the code, step 2 may be silent: see issue #142. On Android, write
down what you hear.

Result:

- [ ] iPhone:
- [ ] Android:

### D14. Noises over music

1. Play a song. Turn the wheel fast, press buttons, set Hold, plug and unplug the model's cords.
2. Set Clicker to "Off" (player: Settings) and turn the wheel.
3. Switch "Feel clicks" off on "Your music" and turn the wheel.
4. Play a song from another music app, then open this app and only turn the wheel.

Expected: the noises never pause, lower or restart the music. With Clicker "Off" the wheel is silent
but felt. With "Feel clicks" off nothing is felt. Write down what step 4 does to the other app.

Result:

- [ ] iPhone:
- [ ] Android:

### D15. The feel of the wheel

1. Scroll a long list slowly, then fast. Press the buttons. Try a 1st, a 3rd and a 6th generation
   (player: Settings, Simulator, Model).

Expected: each click and press is felt and heard, and feels like a wheel. Fast turning may leave
some taps out. The 3rd generation's buttons have no noise, and are still felt.

Result:

- [ ] iPhone:
- [ ] Android:

### D16. Sleep Timer with the phone locked

1. Set the player's Sleep Timer to 15 Minutes (Extras, then Clock or Alarms), play, lock.

Expected: the music stops after 15 minutes. When you open the app, the player is off.

Result:

- [ ] iPhone:
- [ ] Android:

### D17. A broken file, with the phone locked

1. Add `broken.m4a`. Make an On-The-Go list of a good song, the broken one and a good song, play it
   and lock the phone.
2. Do it with two broken files in a row (copy `broken.m4a` and change the copy with
   `head -c 40000 good.m4a > broken2.m4a`).
3. Have a call come while a broken file is loading.

Expected: the broken file is skipped within about 10 seconds, the next one plays, and the lock
screen's controls stay and work. "Your music" says "Can't be played" beside it.

Result:

- [ ] iPhone:
- [ ] Android:

### D18. What is still there later

1. Change the model, color and volume, make a playlist, rate a song, play, and note song and place.
2. Lock the phone for some hours while it plays. Note the place from the lock screen.
3. Close the app (swipe it away) and open it. Also restart the phone and open it.

Expected: all of it is there. The queue is there, paused, at most 15 seconds from the noted place,
and Play goes on from there.

Result:

- [ ] iPhone:
- [ ] Android:

### D19. The real file picker

1. Add `one.mp3`. Then "Add files" again, and choose several files at once: `one.mp3` again,
   `other.aiff`, `good.m4a`, `tone.flac`, `tone.wav` and some music of your own. Do it from the phone
   and from a cloud folder. The picker offers only audio files, so other kinds can't be chosen.
2. Open the picker and leave it without a choice.
3. Remove all the songs. Note the app's size in the phone's storage settings, add `hundred/`, and
   note the size again.

Expected: the music is added with the title, artist and cover that its file has. `other.aiff` is
listed as "Not an MP3, M4A, FLAC or WAV file", and `one.mp3` as "Already in your music". The
originals stay. The app's size grows by about the size of the files, not twice that.

Result:

- [ ] iPhone:
- [ ] Android:

### D20. Apple Lossless (ALAC)

1. Add `alac.m4a`, and a real ALAC song if you have one. Play it, seek in it, lock the phone.

Expected: it plays. Where the phone can't play ALAC, it is skipped and marked "Can't be played".
Write down which.

Result:

- [ ] iPhone:
- [ ] Android:

### D21. A full phone

1. Remove all the songs, then add a few that are not from `hundred/`.
2. Fill the phone until it has less than about 100 MB free (record long videos). Note the number.
3. "Add files", and choose ten files of `hundred/` (80 MB). Then try all of them.
4. Play music, change the volume, close the app and open it.

Expected: the app adds files only while 50 MB stay free, and lists the others as "Not enough space
on the phone". At the second try, files added at the first are listed as "Already in your music". On
iPhone the picker copies first, so none may be added, and with all 100 it may say that the files
couldn't be added. Nothing half-copied is left: the free space shrinks only by the files that were
added. What was there plays, and settings are kept.

Result:

- [ ] iPhone:
- [ ] Android:

### D22. The models on the phone, without a network

1. Turn on airplane mode. Close the app and open it.
2. Go through the 15 models and some colors (player: Settings, Simulator).
3. Open Cover Flow, Brick, a clock and the photos.

Expected: everything draws and works with no network, as the site does. On iOS 16.4 to 17.4, the
text and print colors may differ (issue #79).

Result:

- [ ] iPhone:
- [ ] Android:

### D23. Tilt and battery

1. Tilt the phone left, right, forward and back. Compare with the site in the phone's browser.
2. Turn Tilt off (player: Settings, Simulator) and tilt again.
3. Turn Tilt on, and switch on the phone's "Reduce Motion" (Android: "Remove animations").
4. Compare the player's battery with the phone's, then plug in the charger.

Expected: the model turns a little, the same way as on the site, smoothly (Android 12 and later may
step: issue #116). No tilt with Tilt off or less motion asked for, and views change without
animation then. No permission is asked. The battery is the phone's, and shows charging.

Result:

- [ ] iPhone:
- [ ] Android:

### D24. Android's Back with music

1. While music plays, go some menus deep and use the system's Back (button and gesture).
2. Go on to the main menu, and press Back once more. Open the app again.
3. From "Your music", press Back.

Expected: Back goes one page up, as Menu does. On the main menu it leaves the app and the music goes
on. From "Your music" it returns to the player.

Result:

- [ ] Android:

### D25. Fill Screen, the notch and the system bars

1. Look at every Size (player: Settings, Simulator, Size). Then choose Fill Screen.
2. Open "Your music" from the player (Settings, Simulator, "Your Music") and go back.
3. Try to turn the phone sideways.
4. In Settings, Simulator, choose "Copy Values" and paste into a note.

Expected: no system bar, notch or part of the app covers the model at any size but Fill Screen.
There the status bar is hidden, and comes back afterwards. The app stays upright. The note has the
values.

Result:

- [ ] iPhone:
- [ ] Android:

### D26. VoiceOver and TalkBack

1. Turn VoiceOver (iPhone) or TalkBack (Android) on and open the app.
2. With the buttons below the player only, choose a song, pause it and change the volume.
3. Listen as the player's screen changes.
4. In "Your music", go through a row, remove a song by the row's action, use the two switches, and
   add files.

Expected: every button is named and works with a double tap. What the player's screen says is read
out. A row reads title and artist, the switches say their state, and adding reads its progress at
each 10%.

Result:

- [ ] iPhone:
- [ ] Android:

### D27. Large text and dark mode

1. Set the system's text size to the largest, with the larger accessibility sizes.
2. Look at the player with "Show buttons" on, "Your music", and adding.
3. Switch between light and dark mode on each.

Expected: all native text grows, nothing is cut off, and all is readable. The player's own small
screen keeps its size.

Result:

- [ ] iPhone:
- [ ] Android:

### D28. Permissions

1. On Android: system settings, Apps, Pocket Music Player, Permissions, after playing a song.
2. Refuse the notification permission (reinstall to be asked again) and play.
3. On iPhone: see that nothing is asked, and what Settings lists for the app.

Expected: only notifications are asked for, on Android. Refused, the music still plays. iPhone asks
for nothing.

Result:

- [ ] iPhone:
- [ ] Android:

### D29. Native crash reports (needs a build made for it)

The app has no way to cause a crash on purpose, so this needs a throwaway build with Sentry's DSN
set, which throws a fatal JavaScript error whose message has a made-up file path. To get one, open an
issue that asks for it and names this check and #63.

1. Start that build and let it crash. Start it again. Look at the events in Sentry.

Expected: no event holds the message or the path.

Result:

- [ ] iPhone:
- [ ] Android:

## If locked playback or the noises' delay fails

These are the fallbacks of [ADR 0003](adr/0003-playback.md). Open an issue with the check's number,
the phone and what happened.

- **Music stops or misbehaves with the phone locked, or lock screen or headphone buttons fail (D7 to
  D10, D17):** `react-native-track-player` takes the place of `expo-audio`'s playlist behind `Player`
  (`apps/mobile/src/playback/`). Check first that its current version works with this React Native:
  that was not checked (4.1.2 when the ADR was written). Then do D7 to D12 and D17 again.
- **Noises come late (D3):** first see whether they are late only right after an invented song was
  chosen. Then the cause is writing its sound file, which should be spread out
  (`apps/mobile/src/playback/invented.ts`), not the noises. Otherwise `react-native-audio-api` takes
  their place behind `Noises` (`apps/mobile/src/playback/noises.ts`). It is a second audio engine, so
  then do D3, D9, D11, D13 and D14 again.

## Library limits with 5,000 songs

Measured once, on 2026-12-31, on the development machine where this list was written (Linux, Intel
Xeon 2.1 GHz, 4 cores, Node 22.22), with the long names of `packages/shared/src/library.test.ts`. A phone is slower:
D1 is the check there.

| What                                          | Measured                                   | Limit        |
| --------------------------------------------- | ------------------------------------------ | ------------ |
| Sorting and grouping (`pageLibrary`)          | 13 ms (median of 21), 25 to 30 ms at first | under 500 ms |
| Library as sent to the page                   | 2,002,804 bytes (2.0 MB)                   | at most 3 MB |
| `library.json` on the phone                   | 3,134,003 bytes (3.1 MB)                   | none         |
| Reading and checking `library.json`           | 48 to 53 ms                                | none         |
| Page has the songs after `ready`, in Chromium | 31 to 34 ms (short names, no 3D)           | at most 2 s  |

The first two limits are tested on every change, and the last by `player-page.yml`, in Chromium and
WebKit. Only Chromium was timed here.

## Proof of every requirement

Each requirement of `spec/SPEC.md` has a test, and where only a phone can show the rest, a check
above. Paths under `player/` and `src/` are in `apps/mobile/`; `shared/` is `packages/shared/src/`.
The `.spec.ts` files run with `pnpm --filter ./apps/mobile player:test`, the other tests with
`pnpm test`.

| Requirement | What                                  | Test files                                                                                   | Check       |
| ----------- | ------------------------------------- | -------------------------------------------------------------------------------------------- | ----------- |
| R1.1        | 15 models as on the site              | `player/browser/compare.spec.ts`, `player/browser/start.spec.ts`                             | D22         |
| R1.2        | Page made from the site's files       | `player/build.test.ts`                                                                       |             |
| R1.3        | Touch                                 | `player/browser/touch.spec.ts`                                                               | D2, D15     |
| R1.4        | Tilt                                  | `player/phone.test.ts`, `src/page/sensors.test.ts`                                           | D23         |
| R1.5        | The phone's battery                   | `player/phone.test.ts`, `src/page/sensors.test.ts`                                           | D23         |
| R1.6        | Upright, nothing covers the model     | `src/config.test.ts`, `src/screens/Player.test.tsx`                                          | D25         |
| R1.7        | No Spotify                            | `player/spotify.test.ts`                                                                     |             |
| R1.8        | Android's Back                        | `player/back.test.ts`, `src/page/back.test.ts`, `src/screens/Player.test.tsx`                | D24         |
| R1.9        | A lost or stuck page                  | `src/page/watch.test.ts`, `src/screens/Player.test.tsx`, `src/screens/PlayerFailed.test.tsx` |             |
| R1.10       | Without 3D graphics                   | `player/browser/touch.spec.ts`                                                               |             |
| R1.11       | No spin-up, time away                 | `player/clock.test.ts`                                                                       |             |
| R2.1        | The site's noises                     | `player/sound.test.ts`, `src/playback/noises.test.ts`                                        | D14, D15    |
| R2.2        | Clicks felt                           | `player/sound.test.ts`, `src/playback/feel.test.ts`                                          | D3, D15     |
| R2.3        | Clicker off, "Feel clicks"            | `player/sound.test.ts`, `src/playback/feel.test.ts`, `src/screens/Music.test.tsx`            | D14, D15    |
| R2.4        | Noises and music, silent mode         | `src/playback/noises.test.ts`, `src/playback/player.test.ts`                                 | D13, D14    |
| R3.1        | "Your music"                          | `player/asks.test.ts`, `src/screens/Player.test.tsx`                                         | D25         |
| R3.2        | "Add files"                           | `src/library/pick.test.ts`, `src/library/add.test.ts`, `src/screens/Adding.test.tsx`         | D19, D20    |
| R3.3        | Progress, Cancel, cut short           | `src/library/add.test.ts`, `src/library/library.test.ts`, `src/screens/Adding.test.tsx`      | D5          |
| R3.4        | Tags and covers                       | `src/library/tags.test.ts`                                                                   | D19         |
| R3.5        | No file twice                         | `src/library/add.test.ts`                                                                    | D19         |
| R3.6        | Too little space, nothing left behind | `src/library/add.test.ts`, `src/library/start.test.ts`                                       | D19, D21    |
| R3.7        | Order, "Recently Added"               | `shared/library.test.ts`                                                                     |             |
| R3.8        | Covers                                | `player/covers.test.ts`, `src/library/covers.test.ts`, `src/playback/lockScreen.test.ts`     | D8          |
| R3.9        | Invented songs go and come back       | `player/library.test.ts`, `src/page/library.test.ts`                                         |             |
| R3.10       | List, search, remove                  | `src/library/library.test.ts`, `src/screens/Music.test.tsx`                                  | D26         |
| R3.11       | New library without a restart         | `player/library.test.ts`, `src/page/library.test.ts`                                         |             |
| R4.1        | Plays on when locked                  | `shared/queue.test.ts`, `src/playback/player.test.ts`                                        | D6, D7      |
| R4.2        | Lock screen, headphones, car          | `src/playback/lockScreen.test.ts`                                                            | D8, D9, D10 |
| R4.3        | The player catches up                 | `player/following.test.ts`, `src/page/controller.test.ts`                                    | D4          |
| R4.4        | Calls, unplugging                     | `src/playback/player.test.ts`                                                                | D11, D12    |
| R4.5        | Volume, seeking, Sleep Timer          | `player/playing.test.ts`, `src/playback/sleep.test.ts`                                       | D16         |
| R4.6        | Invented songs as files               | `player/invented.test.ts`, `src/playback/invented.test.ts`                                   | D3, D7, D8  |
| R4.7        | A file that can't be played           | `src/playback/unplayable.test.ts`, `src/screens/Music.test.tsx`                              | D17, D20    |
| R4.8        | EQ and Sound Check do nothing         | `player/playing.test.ts`                                                                     |             |
| R5.1        | What is kept, and the place           | `player/saved.test.ts`, `src/page/saved.test.ts`, `src/playback/place.test.ts`               | D18         |
| R5.2        | The queue after a restart             | `player/saved.test.ts`, `src/page/controller.test.ts`                                        | D18         |
| R5.3        | Versions and unreadable files         | `shared/stored.test.ts`, `src/library/documents.test.ts`, `src/library/start.test.ts`        |             |
| R5.4        | A crash while saving                  | `src/library/documents.test.ts`, `src/library/library.test.ts`                               |             |
| R6.1        | No server, no connections but Sentry  | `player/page.test.ts`, `player/browser/start.spec.ts`, `src/sentry.test.ts`                  | D22         |
| R6.2        | Crash reports without names           | `src/report.test.ts`, `src/sentry.test.ts`                                                   | D29         |
| R6.3        | The text about what is kept           | `src/screens/About.test.tsx`                                                                 |             |
| R7.1        | Native buttons, the screen read out   | `player/controls.test.ts`, `player/said.test.ts`, `src/screens/{Buttons,Said}.test.tsx`      | D26         |
| R7.2        | Text size                             | `src/screens/{Player,Music,Adding,Buttons}.test.tsx`                                         | D27         |
| R7.3        | Light, dark, contrast, touch targets  | `src/screens/{Player,Music,Adding,Buttons}.test.tsx`                                         | D27         |
| R7.4        | Reduce motion                         | `player/phone.test.ts`, `player/browser/touch.spec.ts`                                       | D23         |
