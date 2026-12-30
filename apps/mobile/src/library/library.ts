// The listener's songs (spec/interfaces.md, "Library in the app"). Adding is written down as it goes,
// so that a start after a crash knows what to make of the files in music/ (R3.3 and "What is stored").
import type { SongId, StoredSong } from '@pocket-music-player/shared';
import { reportProblem } from '../report';
import { addFile, discardCopy, type PickedFile, type SkipReason } from './add';
import { documents } from './documents';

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
export function createLibrary(store: Pick<typeof documents, 'read' | 'save'>) {
  /** Every song in the library, those not yet stored too. Replaced, never changed in place. */
  let all: StoredSong[] = [];
  /** What `songs` gives: `all`, as the listeners were last told of it. */
  let told = all;
  const listeners = new Set<() => void>();
  let loading: Promise<void> | undefined;
  let last: Promise<unknown> = Promise.resolve();

  function tell(): void {
    if (told === all) return;
    told = all;
    for (const hear of listeners) hear();
  }

  /** Reads library.json once, before anything is written over it. */
  const load = () =>
    (loading ??= store.read('library').then((found) => {
      if (found) all = found.value.songs;
      tell();
    }));

  async function save(adding: boolean): Promise<void> {
    const { ok } = await store.save('library', { version: 1, songs: all, adding });
    // The songs are there all the same, and the next save has them.
    if (!ok) reportProblem({ code: 'write-failed', format: 'json' });
  }

  async function addAll(
    files: readonly PickedFile[],
    { signal, onProgress }: AddOptions,
  ): Promise<AddResult> {
    await load();
    const result: AddResult = { added: [], skipped: [], cancelled: false };
    // Before the first file is in music/: a start after a crash then keeps what it finds there.
    await save(true);

    for (const [index, file] of files.entries()) {
      if (signal.aborted) {
        result.cancelled = true;
        files.slice(index).forEach(discardCopy);
        break;
      }
      const outcome = await addFile(file, all);
      if ('song' in outcome) {
        all = [...all, outcome.song];
        result.added.push(outcome.song.id);
      } else {
        result.skipped.push({ name: file.name, reason: outcome.skipped });
      }

      const done = index + 1;
      onProgress(done, files.length);
      if (done % BATCH === 0 && done < files.length) {
        await save(true);
        tell();
      }
    }

    await save(false);
    tell();
    return result;
  }

  return {
    songs: (): readonly StoredSong[] => told,

    /** One call's files are added after those of the call before. Nothing throws for one file. */
    add(files: readonly PickedFile[], options: AddOptions): Promise<AddResult> {
      const done = last.then(() => addAll(files, options));
      last = done.catch(() => {});
      return done;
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
