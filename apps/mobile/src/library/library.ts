// The listener's songs (spec/interfaces.md, "Library in the app"). Adding is written down as it goes,
// and a removal before any file goes, so that a start after a crash knows what to make of the files
// in music/ (R3.3, R3.10 and start.ts).
import type { SongId, StoredSong } from '@pocket-music-player/shared';
import { File, Paths } from 'expo-file-system';
import { reportProblem } from '../report';
import {
  addFile,
  discardCopy,
  discardFile,
  type Outcome,
  outOfRoom,
  type PickedFile,
  type SkipReason,
} from './add';
import { documents } from './documents';
import { clearPicked, discardUnusedCovers, kindIn, putRight, type Store } from './start';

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

  /**
   * False if library.json could not be written, which is reported. With `orNothing`, the next start
   * then doesn't find these songs either.
   */
  async function save(adding: boolean, songs = all, orNothing = false): Promise<boolean> {
    const { ok } = await store.save('library', { version: 1, songs, adding }, { orNothing });
    // While adding, the songs are there all the same, and the next save has them.
    if (!ok) reportProblem({ code: 'write-failed', format: 'json' });
    return ok;
  }

  /** For a file that may not be brought in. */
  function refuse(file: PickedFile): Outcome {
    discardCopy(file);
    return { skipped: outOfRoom() ? 'noSpace' : 'cantRead' };
  }

  async function addAll(
    files: readonly PickedFile[],
    { signal, onProgress }: AddOptions,
    loaded: boolean,
  ): Promise<AddResult> {
    const result: AddResult = { added: [], skipped: [], cancelled: false };
    // No file comes into music/ before the phone has it that adding goes on: by a library.json
    // that says otherwise, the next start would delete the file.
    const marked = loaded && (await save(true));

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
        await save(true);
        tell();
      }
    }

    if (loaded) await save(false);
    tell();
    return result;
  }

  async function removeNow(ids: ReadonlySet<SongId>): Promise<boolean> {
    if (!(await load([]))) return false;
    const gone = all.filter(({ id }) => ids.has(id));
    if (gone.length === 0) return true;
    const left = all.filter(({ id }) => !ids.has(id));
    // First: from here on a start deletes these files, and before it they are all still songs.
    if (!(await save(false, left, true))) return false;
    all = left;
    // Before the files go, so that the music lets go of them.
    tell();
    for (const { file } of gone) {
      const copy = new File(Paths.document, file);
      discardFile(copy.uri, kindIn(copy.name));
    }
    discardUnusedCovers(all);
    return true;
  }

  /** Adding and removing take turns. */
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const done = last.then(work);
    last = done.catch(() => {});
    return done;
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
      return inTurn(async () => addAll(files, options, await load(files)));
    },

    /**
     * Takes these songs out: library.json is written without them, and then their files go, and the
     * covers that no song left has. Only files of the app's own folder are deleted. It waits for
     * the adding before it: while library.json says that adding goes on, a start takes a file that
     * it doesn't know for a song, and would bring a removed one back. False if the library couldn't
     * be read or written: then nothing is removed.
     */
    remove(ids: ReadonlySet<SongId>): Promise<boolean> {
      return inTurn(() => removeNow(ids));
    },

    subscribe(hear: () => void): () => void {
      listeners.add(hear);
      return () => {
        listeners.delete(hear);
      };
    },
  };
}

export const library = createLibrary(documents);
