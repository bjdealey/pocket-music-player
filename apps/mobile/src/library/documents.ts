// The app's JSON documents in its document folder (spec/interfaces.md, "What is stored"), replaced
// so that a crash at any moment leaves one that can be read (spec/SPEC.md, R5.3 and R5.4).
//
// A move over a file that exists is not one step: expo-file-system 58 deletes the target first, on
// both systems (ios/FileSystemPath.swift, android/.../fsops/CopyMoveStrategy.kt). So after a crash
// `<file>` can be missing, and then `<file>.new`, which was written whole before, is the document.
import {
  type LibraryFile,
  type PlaceFile,
  type PlayerFile,
  type ReadResult,
  readLibrary,
  readPlace,
  readPlayer,
} from '@pocket-music-player/shared';
import { File, Paths } from 'expo-file-system';
import { reportProblem } from '../report';

export type Documents = { library: LibraryFile; player: PlayerFile; place: PlaceFile };
type Name = keyof Documents;

type Kind<T> = {
  file: string;
  /** Where the one before is kept. */
  old?: string;
  parse: (json: string) => ReadResult<T>;
};

const KINDS: { [N in Name]: Kind<Documents[N]> } = {
  library: { file: 'library.json', old: 'library.old.json', parse: readLibrary },
  player: { file: 'player.json', parse: readPlayer },
  place: { file: 'place.json', parse: readPlace },
};

/** `old` is the copy from the save before, when the newest can't be had. Null: there is none. */
export type Found<T> = { value: T; from: 'newest' | 'old' } | null;
export type Saved = { ok: true } | { ok: false };

const at = (name: string) => new File(Paths.document, name);

/** What the file holds, or null when there is no file or it can't be read. */
async function parsed<T>(name: string, parse: Kind<T>['parse']): Promise<{ value: T } | null> {
  try {
    const result = parse(await at(name).text());
    return result.ok ? result : null;
  } catch {
    // No file, or one that can't be read: `settle` sets that one aside, which reports it.
    return null;
  }
}

/** Renames a file that can't be read, never over one set aside before. False if it couldn't. */
function setAside(name: string): boolean {
  reportProblem({ code: 'read-failed', format: 'json' });
  try {
    let kept = `${name}.kept`;
    for (let n = 2; at(kept).exists; n += 1) kept = `${name}.kept-${n}`;
    at(name).rename(kept);
    return true;
  } catch {
    // The file is reported above. That it is still in the way is passed on: `safe` is false.
    return false;
  }
}

/**
 * Finds a document, however the work ended before, and leaves the folder ready for a save: what
 * can't be read is set aside, and a save that was cut short is finished. `safe` is false when that
 * failed. A save could then write over the only copy, or over a file that has to be kept.
 */
async function settle<T>({ file, old, parse }: Kind<T>) {
  let safe = true;
  const answer = (found: Found<T>) => ({ found, safe });

  const current = await parsed(file, parse);
  if (current) return answer({ value: current.value, from: 'newest' });
  if (at(file).exists) safe = setAside(file);

  // With no <file> to fall back on, <file>.new may be the only copy of the newest document, so one
  // that can't be read is kept too. While <file> can be read it is left for the next save.
  const next = await parsed(`${file}.new`, parse);
  if (next) {
    try {
      await at(`${file}.new`).move(at(file));
    } catch {
      // The document is read all the same. The next save tries the move again, and if it still
      // fails it answers `ok: false`, which its caller reports.
      safe = false;
    }
    return answer({ value: next.value, from: 'newest' });
  }
  if (at(`${file}.new`).exists) safe = setAside(`${file}.new`) && safe;

  if (old) {
    const before = await parsed(old, parse);
    if (before) return answer({ value: before.value, from: 'old' });
    if (at(old).exists) safe = setAside(old) && safe;
  }
  return answer(null);
}

/**
 * For a save that may not happen later once it has failed: moves <old> back to <file>, if this save
 * had a <file> to move there, and deletes <file>.new, which the next read would else take. Any other
 * <old> is from longer ago, and as <file> it would pass for the newest. False if <file>.new is still
 * what the next read would take.
 */
async function takeBack({ file, old }: Kind<unknown>, hadFile: boolean): Promise<boolean> {
  try {
    if (old && hadFile && !at(file).exists && at(old).exists) await at(old).move(at(file));
  } catch {
    // The save that failed is what counts, and `replace` sees to it. Without <file>, <old> is read
    // once <file>.new is gone.
  }
  try {
    const next = at(`${file}.new`);
    if (next.exists) next.delete();
    return true;
  } catch {
    // While <file> is there, it is what is read, and `replace` passes the save's failure on.
    // Without it, <file>.new is the document: the save has not failed.
    return at(file).exists;
  }
}

/**
 * Throws what the file system throws, such as for a full disk. With `orNothing`, what it throws for
 * is not on the disk either. False if a step failed that could not be taken back: then the new
 * document is saved, but only as <file>.new.
 */
async function replace(kind: Kind<unknown>, text: string, orNothing: boolean): Promise<boolean> {
  const { file, old } = kind;
  const next = `${file}.new`;
  try {
    await at(next).write(text);
  } catch (error) {
    // Passed on to `write`, which answers `ok: false`. The old file is as it was, and what was
    // begun would only take up room.
    if (at(next).exists) at(next).delete();
    throw error;
  }
  let hadFile = false;
  try {
    hadFile = at(file).exists;
    if (old && hadFile) await at(file).move(at(old), { overwrite: true });
    await at(next).move(at(file), { overwrite: true });
    return true;
  } catch (error) {
    // Passed on to `write`. Where it can't be taken back, the new document is saved all the same.
    if (!orNothing || (await takeBack(kind, hadFile))) throw error;
    return false;
  }
}

/** The app uses one, `documents`, so that its reads and writes take turns. */
export function createDocuments() {
  let last: Promise<unknown> = Promise.resolve();
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const done = last.then(work);
    // The caller has `done`, and its failure. This only lets the next turn come.
    last = done.catch(() => {});
    return done;
  }

  /** For each file, the save that waits and that a newer one may still take the place of. */
  const waiting = new Map<Name, { orNothing: boolean; answers: ((saved: Saved) => void)[] }>();
  /** The documents whose folder is known to be ready for a save. */
  const ready = new Set<Name>();

  async function write(name: Name, text: string, orNothing: boolean): Promise<Saved> {
    try {
      if (!ready.has(name) && !(await settle<unknown>(KINDS[name])).safe) return { ok: false };
      if (await replace(KINDS[name], text, orNothing)) ready.add(name);
      // The next save must move <file>.new into place before it writes there again.
      else ready.delete(name);
      return { ok: true };
    } catch {
      // Passed on as `ok: false`, which each caller of `save` reports.
      // It may have ended between two moves, so the next save looks at the folder again.
      ready.delete(name);
      return { ok: false };
    }
  }

  return {
    read<N extends Name>(name: N): Promise<Found<Documents[N]>> {
      // A save asked for before this read is not replaced by one asked for after it.
      waiting.delete(name);
      return inTurn(async () => {
        const { found, safe } = await settle<Documents[N]>(KINDS[name]);
        if (safe) ready.add(name);
        return found;
      });
    },

    /**
     * Whether a document's file could not be read: it was set aside, or is still in the way. For
     * after a `read` that found none.
     */
    unreadable(name: Name): boolean {
      const { file } = KINDS[name];
      return at(`${file}.kept`).exists || at(file).exists;
    },

    /**
     * Deletes a `<file>.new` that a save left behind. Only while `<file>` can be read: else it may
     * be the only copy of the newest document.
     */
    discardNew(name: Name): Promise<void> {
      return inTurn(async () => {
        const { file, parse } = KINDS[name];
        const next = at(`${file}.new`);
        try {
          if (next.exists && (await parsed<unknown>(file, parse))) next.delete();
        } catch {
          reportProblem({ code: 'delete-failed', format: 'json' });
        }
      });
    },

    /**
     * Of several saves that wait for one file only the newest is written, and answers for all.
     * A save that answers `ok: false` may still be found by the next start, in <file>.new. With
     * `orNothing` it is not.
     */
    save<N extends Name>(name: N, value: Documents[N], { orNothing = false } = {}): Promise<Saved> {
      const text = JSON.stringify(value);
      return new Promise((resolve) => {
        const before = waiting.get(name);
        const job = {
          orNothing: orNothing || !!before?.orNothing,
          answers: [...(before?.answers.splice(0) ?? []), resolve],
        };
        waiting.set(name, job);
        // Never rejects: `write` answers what fails.
        void inTurn(async () => {
          if (waiting.get(name) === job) waiting.delete(name);
          // None left: a newer save has taken them.
          if (job.answers.length === 0) return;
          const saved = await write(name, text, job.orNothing);
          for (const answer of job.answers) answer(saved);
        });
      });
    },
  };
}

export const documents = createDocuments();
