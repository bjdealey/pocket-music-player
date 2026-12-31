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

/** Throws what the file system throws, such as for a full disk. */
async function replace({ file, old }: Kind<unknown>, text: string): Promise<void> {
  const next = `${file}.new`;
  try {
    await at(next).write(text);
  } catch (error) {
    // The old file is as it was. What was begun would only take up room.
    if (at(next).exists) at(next).delete();
    throw error;
  }
  if (old && at(file).exists) await at(file).move(at(old), { overwrite: true });
  await at(next).move(at(file), { overwrite: true });
}

/** The app uses one, `documents`, so that its reads and writes take turns. */
export function createDocuments() {
  let last: Promise<unknown> = Promise.resolve();
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const done = last.then(work);
    last = done.catch(() => {});
    return done;
  }

  /** For each file, the save that waits and that a newer one may still take the place of. */
  const waiting = new Map<Name, { answers: ((saved: Saved) => void)[] }>();
  /** The documents whose folder is known to be ready for a save. */
  const ready = new Set<Name>();

  async function write(name: Name, text: string): Promise<Saved> {
    try {
      if (!ready.has(name) && !(await settle<unknown>(KINDS[name])).safe) return { ok: false };
      await replace(KINDS[name], text);
      ready.add(name);
      return { ok: true };
    } catch {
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

    /** Of several saves that wait for one file only the newest is written, and answers for all. */
    save<N extends Name>(name: N, value: Documents[N]): Promise<Saved> {
      const text = JSON.stringify(value);
      return new Promise((resolve) => {
        const job = { answers: [...(waiting.get(name)?.answers.splice(0) ?? []), resolve] };
        waiting.set(name, job);
        void inTurn(async () => {
          if (waiting.get(name) === job) waiting.delete(name);
          // None left: a newer save has taken them.
          if (job.answers.length === 0) return;
          const saved = await write(name, text);
          for (const answer of job.answers) answer(saved);
        });
      });
    },
  };
}

export const documents = createDocuments();
