// The invented songs as files, so that they play by the same path as files of one's own
// (spec/interfaces.md, "Invented songs"). A song's WAV file is written in the cache folder when it
// is needed. It is large, so only a few are kept.
import {
  type InventedSong,
  renderTune,
  type SongId,
  WAV_RATE,
  wavOf,
} from '@pocket-music-player/shared';
import { Directory, File, Paths } from 'expo-file-system';
import { reportProblem } from '../report';
import type { Details, Source } from './playlist';

const MOST_FILES = 6;
const FOLDER = 'invented';

export type Invented = {
  /** The songs and covers of the page's `invented` message; covers by album, in base64 JPEG. */
  take(songs: readonly InventedSong[], covers: Readonly<Record<string, string>>): Promise<void>;
  /**
   * The song's WAV file, written now if it isn't there. None for a song that isn't known, or whose
   * file can't be written. Never throws.
   */
  source(id: SongId): Source | undefined;
  /**
   * The songs that play or are about to, the most needed first: their files aren't removed to make
   * room for others. One place stays free, so that there is always room.
   */
  hold(ids: readonly SongId[]): void;
  /** The file of the song's cover, for the lock screen. */
  cover(id: SongId): string | undefined;
  /** What the lock screen shows of the song. None for a song that isn't known. */
  details(id: SongId): Details | undefined;
};

const folder = () => new Directory(Paths.cache, FOLDER);

function makeFolder(): void {
  folder().create({ intermediates: true, idempotent: true });
}

/** Removes a file of ours. One that stays in the cache folder harms nothing. */
function discard(file: File): void {
  try {
    if (file.exists) file.delete();
  } catch {
    reportProblem({ code: 'delete-failed', format: 'wav' });
  }
}

/**
 * Writes the song's file: the header, then one round of its tune again and again up to its length,
 * part by part, since the whole is many megabytes. It is written at once: the phone's player can't
 * be given a song before its file is there.
 */
function writeSong(id: SongId, { tune, seconds }: InventedSong): File | undefined {
  const file = new File(Paths.cache, FOLDER, `${id.replace(':', '-')}.wav`);
  try {
    makeFolder();
    // The phones are little-endian, as WAV is.
    const round = new Uint8Array(renderTune(tune, WAV_RATE).buffer);
    const samples = Math.round(seconds * WAV_RATE);
    file.writeSync(wavOf(samples));
    for (let left = samples * 2; left > 0; left -= round.length) {
      file.writeSync(left < round.length ? round.slice(0, left) : round, { append: true });
    }
    return file;
  } catch {
    discard(file);
    reportProblem({ code: 'write-failed', format: 'wav' });
    return undefined;
  }
}

export function createInvented(): Invented {
  const songs = new Map<SongId, InventedSong>();
  /** The covers' files, by album. */
  const covers = new Map<string, string>();
  /** The songs' files, the one used longest ago first. */
  const files = new Map<SongId, File>();
  let held = new Set<SongId>();

  // What an earlier start left would be files over the most that are kept, and may be half written.
  try {
    if (folder().exists) for (const left of folder().list()) left.delete();
  } catch {
    reportProblem({ code: 'delete-failed', format: 'wav' });
  }

  function makeRoom(): void {
    for (const [id, file] of files) {
      if (files.size < MOST_FILES) return;
      if (held.has(id)) continue;
      files.delete(id);
      discard(file);
    }
  }

  const coverOf = (id: SongId) => {
    const song = songs.get(id);
    return song && covers.get(song.album);
  };

  return {
    async take(list, pictures) {
      songs.clear();
      for (const song of list) songs.set(song.id, song);
      covers.clear();
      // An album's name can be any text, so the files are numbered.
      for (const [number, [album, data]] of Object.entries(pictures).entries()) {
        const file = new File(Paths.cache, FOLDER, `cover-${number}.jpg`);
        try {
          makeFolder();
          await file.write(data, { encoding: 'base64' });
          covers.set(album, file.uri);
        } catch {
          discard(file);
          reportProblem({ code: 'cover-failed', format: 'jpg' });
        }
      }
    },
    source(id) {
      const song = songs.get(id);
      if (!song) return undefined;
      let file = files.get(id);
      files.delete(id);
      // The system may empty the cache folder.
      if (!file?.exists) {
        makeRoom();
        file = writeSong(id, song);
      }
      if (!file) return undefined;
      files.set(id, file);
      return { uri: file.uri };
    },
    hold(ids) {
      held = new Set(ids.slice(0, MOST_FILES - 1));
    },
    cover: coverOf,
    details(id) {
      const song = songs.get(id);
      if (!song) return undefined;
      const { title, artist, album } = song;
      const cover = coverOf(id);
      return { title, artist, album, ...(cover && { cover }) };
    },
  };
}
