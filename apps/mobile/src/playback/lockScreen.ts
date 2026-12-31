// What the lock screen and Android's notification show of the song that is current (spec/SPEC.md,
// R4.2). Their buttons, and those of headphones, are the playlist's own: what they do comes back to
// the Player as the playlist's changes.
import type { SongId } from '@pocket-music-player/shared';
import type { Details, Playlist } from './playlist';

export type LockScreen = {
  /** The controls are up from the first call, with this song's details. */
  show(id: SongId): void;
  /** The controls go. */
  hide(): void;
};

/** For a song of which nothing is known: never the details of the one before. */
const UNKNOWN: Details = { title: '', artist: '', album: '' };

const same = (a: Details, b: Details) =>
  a.title === b.title && a.artist === b.artist && a.album === b.album && a.cover === b.cover;

export function createLockScreen(
  detailsOf: (id: SongId) => Details | undefined,
  playlist: Pick<Playlist, 'showOnLockScreen' | 'hideFromLockScreen'>,
): LockScreen {
  let shown: Details | undefined;

  return {
    show(id) {
      // Looked up each time: a cover can be ready only after its song has started.
      const details = detailsOf(id) ?? UNKNOWN;
      if (shown && same(shown, details)) return;
      // Android keeps the picture it has until the next one is read, so that one goes first.
      if (shown?.cover && details.cover && shown.cover !== details.cover) {
        const { title, artist, album } = details;
        playlist.showOnLockScreen({ title, artist, album });
      }
      shown = details;
      playlist.showOnLockScreen(details);
    },
    hide() {
      if (!shown) return;
      shown = undefined;
      playlist.hideFromLockScreen();
    },
  };
}
