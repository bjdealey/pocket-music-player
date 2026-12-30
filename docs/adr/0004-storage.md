# 0004: Files and two JSON documents on the phone

Status: accepted. Date: 2026-12-30.

## Context

Up to a few thousand songs, no server, no account. The page needs the whole library when it starts.

## Decision

Music and covers are files with the song's ID or a hash as name. `library.json` and `player.json` hold the rest, each with a version, and each replaced whole by moving a new file over the old one.
The site's own settings are kept as the text that the site writes, and put back before the page runs, since a web view's own storage can be cleared by the system.

## Alternatives

- **SQLite:** right for tens of thousands of songs or for queries, but everything is read at once here, and the player does the sorting.
- **The web view's `localStorage`:** may be cleared, and can't be read while the page is gone.
- **Leaving files where they are and only pointing to them:** access can end, and files can move.

## Consequences

- Adding music takes its size again in space. The screen says how much.
- 5,000 songs are about 2 MB of JSON, written once for each batch of files and not for each song. A crash in the middle of adding loses at most that batch's last 20 songs, which are written out every 20 files.
- On iPhone the music counts in the phone's backup. On Android the backup is turned off, since it would be over its limit of 25 MB.
