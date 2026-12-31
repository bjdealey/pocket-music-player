// The listener's songs (spec/interfaces.md, "Library in the app"). Adding is written down as it goes,
// so that a start after a crash knows what to make of the files in music/ (R3.3 and start.ts).
import type { SongId, StoredSong } from '@pocket-music-player/shared';
import { reportProblem } from '../report';
import {
  addFile,
  discardCopy,
  type Outcome,
  outOfRoom,
  type PickedFile,
  type SkipReason,
} from './add';
import { documents } from './documents';
import { clearPicked, putRight, type Store } from './start';

export type { PickedFile, SkipReason };
export type AddResult = {
  added: SongId[];
  /** The names are for the screen only. */
  skipped: { name: string; reason: SkipReason }[];
  cancelled: boolean;
};
export type AddOptions = { signal: AbortSignal; onProgress(done: number, all: number): void };

/** After how many files library.json is written while adding. */
const BATCH = 20;

/** The app uses one, `library`, so that the songs are in one place. */
export function createLibrary(store: Store) {
  /** Every song in the library, those not yet stored too. Replaced, never changed in place. */
  let all: StoredSong[] = [];
  /** What `songs` gives: `all`, as the listeners were last told of it. */
  let told = all;
  const listeners = new Set<() => void>();
  let cutShort = false;
  /** While files are added: each write of library.json then says so. */
  let adding = false;
  /** Whether library.json and music/ have been read: until then nothing may be written over them. */
  let loading: Promise<boolean> | undefined;
  let read = false;
  let cleared = false;
  let last: Promise<unknown> = Promise.resolve();

  function tell(): void {
    if (told === all) return;
    told = all;
    for (const hear of listeners) hear();
  }

  /** Puts the library right. False if it couldn't be, and then the next call tries again. */
  function load(picked: readonly PickedFile[]): Promise<boolean> {
    if (!loading) {
      // At once: whatever a picker leaves from here on is still to be added. Only the first time:
      // by a later try there may be copies of another call's, which that call has yet to add.
      if (!cleared) clearPicked(picked);
      cleared = true;
      loading = putRight(store).then(
        (started) => {
          read = true;
          if (started.songs.length > 0 || started.cutShort) {
            all = started.songs;
            cutShort = started.cutShort;
            tell();
          }
          return true;
        },
        () => {
          reportProblem({ code: 'read-failed', format: 'other' });
          loading = undefined;
          return false;
        },
      );
    }
    return loading;
  }

  /** False if library.json could not be written, which is reported. */
  async function save(): Promise<boolean> {
    const { ok } = await store.save('library', { version: 1, songs: all, adding });
    // The songs are there all the same, and the next save has them.
    if (!ok) reportProblem({ code: 'write-failed', format: 'json' });
    return ok;
  }

  /** For a file that may not be brought in. */
  function refuse(file: PickedFile): Outcome {
    discardCopy(file);
    return { skipped: outOfRoom() ? 'noSpace' : 'cantRead' };
  }

  /** Changes one stored song. `change` gives none where there is nothing to change. */
  async function amend(id: SongId, change: (song: StoredSong) => StoredSong | null): Promise<void> {
    // Nothing may be written over a library that isn't read.
    if (!(await load([]))) return;
    const song = all.find((one) => one.id === id);
    const next = song && change(song);
    if (!next) return;
    all = all.map((one) => (one === song ? next : one));
    await save();
    tell();
  }

  async function addAll(
    files: readonly PickedFile[],
    { signal, onProgress }: AddOptions,
    loaded: boolean,
  ): Promise<AddResult> {
    const result: AddResult = { added: [], skipped: [], cancelled: false };
    // No file comes into music/ before the phone has it that adding goes on: by a library.json
    // that says otherwise, the next start would delete the file.
    adding = true;
    const marked = loaded && (await save());

    for (const [index, file] of files.entries()) {
      if (signal.aborted) {
        result.cancelled = true;
        files.slice(index).forEach(discardCopy);
        break;
      }
      const outcome = marked ? await addFile(file, all) : refuse(file);
      if ('song' in outcome) {
        all = [...all, outcome.song];
        result.added.push(outcome.song.id);
      } else {
        result.skipped.push({ name: file.name, reason: outcome.skipped });
      }

      const done = index + 1;
      onProgress(done, files.length);
      if (marked && done % BATCH === 0 && done < files.length) {
        await save();
        tell();
      }
    }

    adding = false;
    if (loaded) await save();
    tell();
    return result;
  }

  return {
    /**
     * For the app's start. `add` sees to it too, should it come first. It never rejects for a file:
     * a start that fails is reported, and the next `start` or `add` tries again.
     */
    start: async (): Promise<void> => {
      await load([]);
    },

    /** Whether a start has read the library: until then no songs does not mean that there are none. */
    isRead: (): boolean => read,

    /** Whether the app ended while files were being added, before this start. */
    addingCutShort: (): boolean => cutShort,

    songs: (): readonly StoredSong[] => told,

    /** One call's files are added after those of the call before. Nothing throws for one file. */
    add(files: readonly PickedFile[], options: AddOptions): Promise<AddResult> {
      // Now, so that the start keeps these files' copies. Once it is this call's turn, a start that
      // has failed by then is tried again.
      void load(files);
      const done = last.then(async () => addAll(files, options, await load(files)));
      last = done.catch(() => {});
      return done;
    },

    /** For a song that couldn't be played (spec R4.7). One that isn't in the library is left. */
    markUnplayable: (id: SongId): Promise<void> =>
      amend(id, (song) => (song.unplayable ? null : { ...song, unplayable: true })),

    /** For a song that plays: a mark that it had goes. */
    markPlayable: (id: SongId): Promise<void> =>
      amend(id, (song) => {
        if (!song.unplayable) return null;
        const unmarked = { ...song };
        delete unmarked.unplayable;
        return unmarked;
      }),

    /** `seconds` is the length the phone's player has. It counts from more than a second off. */
    correctSeconds: (id: SongId, seconds: number): Promise<void> =>
      amend(id, (song) =>
        Number.isFinite(seconds) && seconds > 0 && Math.abs(seconds - song.seconds) > 1
          ? { ...song, seconds }
          : null,
      ),

    subscribe(hear: () => void): () => void {
      listeners.add(hear);
      return () => {
        listeners.delete(hear);
      };
    },
  };
}

export const library = createLibrary(documents);
