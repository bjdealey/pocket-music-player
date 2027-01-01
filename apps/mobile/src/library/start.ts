// What a start makes of what is on the phone (spec/interfaces.md, "What is stored"): the library is
// there, however the work ended before. Deleted are only what a picker left, `.new` files that a
// save left behind, covers without a song, and files in music/ that library.json was not yet to
// know of. Nothing else, ever: these are the listener's own.
import type { SongId, StoredSong } from '@pocket-music-player/shared';
import { Directory, File, Paths } from 'expo-file-system';
import { type Problem, reportProblem } from '../report';
import { discardFile, type PickedFile } from './add';
import { storeCover, unusedCovers } from './covers';
import type { documents } from './documents';
import { readTags } from './tags';

export type Store = Pick<typeof documents, 'read' | 'save' | 'discardNew'>;
export type Started = { songs: StoredSong[]; cutShort: boolean };

/** A song's file in music/, as add.ts names one: its ID and its kind. */
const SONG_FILE =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(mp3|m4a|flac|wav)$/;

/** The kind of a file in music/, by its name. For a report, which may not hold the name. */
export const kindIn = (name: string) => (SONG_FILE.exec(name)?.[2] ?? 'other') as Problem['format'];

/** The files in a folder, none when there is no folder. */
const filesIn = (folder: Directory): File[] =>
  folder.exists ? folder.list().filter((entry) => entry instanceof File) : [];

/** A file of the app's own, for seeing that music/ lists what is in it. */
const PROBE = '.probe';

/**
 * The files in music/, by their paths. On Android a listing alone says nothing: expo-file-system 58
 * gives an empty one, with no error, for a folder that it could not read (unifiedfile/JavaFile.kt:
 * `listFiles()?.map { } ?: emptyList()`). So this throws if a song of `before` is not listed though
 * its file is there. `whole` says that `before` has every song. If it may not, no song need be
 * there to show that an empty listing is wrong, so a file is put in to be listed.
 */
async function inMusic(before: readonly StoredSong[], whole: boolean): Promise<Map<string, File>> {
  const folder = new Directory(Paths.document, 'music');
  const list = () => new Map(filesIn(folder).map((file) => [`music/${file.name}`, file]));

  let listed = list();
  if (!whole && listed.size === 0 && folder.exists) {
    const probe = new File(Paths.document, 'music', PROBE);
    await probe.write('');
    // Only this listing is known to have worked, so it is the one to go by.
    listed = list();
    discardFile(probe.uri, 'other');
    if (!listed.delete(`music/${PROBE}`)) throw new Error('music/ can not be listed');
  }

  if (before.some(({ file }) => !listed.has(file) && new File(Paths.document, file).exists)) {
    throw new Error('music/ is not listed whole');
  }
  return listed;
}

/**
 * Deletes the copies that pickers left, but for those of `kept`, which are still to be added.
 * expo-document-picker puts its own into the cache folder, and iPhone's picker into
 * tmp/<bundle id>-Inbox/, beside the documents. The files that a preview build makes in the
 * picker's place are in the cache folder's picked/ (pick.ts). Call it before any further pick can
 * be made.
 */
export function clearPicked(kept: readonly PickedFile[]): void {
  try {
    // By name: iPhone gives one folder's address in more than one way.
    const names = new Set(kept.map(({ uri }) => new File(uri).name));
    const tmp = new Directory(Paths.document, '..', 'tmp');
    const inboxes = (tmp.exists ? tmp.list() : []).filter(
      (entry) => entry instanceof Directory && entry.name.endsWith('-Inbox'),
    ) as Directory[];
    const cached = ['DocumentPicker', 'picked'].map((name) => new Directory(Paths.cache, name));
    for (const file of [...cached, ...inboxes].flatMap(filesIn)) {
      if (!names.has(file.name)) discardFile(file.uri, 'other');
    }
  } catch {
    reportProblem({ code: 'read-failed', format: 'other' });
  }
}

/** Deletes the covers that none of these songs has. Give it every song of the library. */
export function discardUnusedCovers(songs: readonly StoredSong[]): void {
  try {
    for (const path of unusedCovers(songs)) {
      discardFile(new File(Paths.document, path).uri, 'jpg');
    }
  } catch {
    reportProblem({ code: 'read-failed', format: 'jpg' });
  }
}

/** A song made anew from its file in music/. The name it was picked under is not known. */
async function readSong(file: File, id: SongId, kind: Problem['format']): Promise<StoredSong> {
  let hash = '';
  try {
    hash = await file.digest('SHA-256');
  } catch {
    // It is a song all the same: left out, a later start would delete it.
    reportProblem({ code: 'read-failed', format: kind });
  }
  const { cover, ...tags } = await readTags(file, `Unknown Title.${kind}`);
  const stored = cover && (await storeCover(cover));
  return {
    id,
    file: `music/${file.name}`,
    name: file.name,
    // Neither is a number for a file that the system can't tell of.
    bytes: file.size || 0,
    addedAt: Math.max(0, file.lastModified ?? 0),
    hash,
    ...tags,
    ...(stored && { cover: stored }),
  };
}

/**
 * Finds the library, leaves out the songs whose file is gone, adds or deletes the files that it
 * doesn't know, and writes it if it has changed. Only library.json itself can say that a file is
 * not the library's: after library.old.json, or neither, every file is read and none deleted.
 *
 * Throws, with none of the listener's files written over or deleted, if music/ can't be listed: no
 * song may then count as gone.
 */
export async function putRight(store: Store): Promise<Started> {
  const found = await store.read('library');
  const before = found?.value.songs ?? [];
  const newest = found?.from === 'newest';
  const cutShort = newest && found.value.adding;

  const unknown = await inMusic(before, newest && !cutShort);
  const songs = before.filter((song) => unknown.has(song.file));
  for (const song of songs) unknown.delete(song.file);

  if (!newest || cutShort) {
    for (const file of unknown.values()) {
      const [, id, kind] = SONG_FILE.exec(file.name) ?? [];
      if (id) songs.push(await readSong(file, id as SongId, kind as Problem['format']));
    }
  }

  const changed =
    songs.length !== before.length || songs.some((song, place) => song !== before[place]);
  // After library.old.json there is no library.json, and after adding it still says that it goes on.
  if (changed || cutShort || found?.from === 'old') {
    const { ok } = await store.save('library', { version: 1, songs, adding: false });
    // The songs are there all the same, and the next start reads them again.
    if (!ok) reportProblem({ code: 'write-failed', format: 'json' });
  }

  if (newest && !cutShort) {
    for (const file of unknown.values()) discardFile(file.uri, kindIn(file.name));
  }
  for (const name of ['library', 'player', 'place'] as const) await store.discardNew(name);
  discardUnusedCovers(songs);

  return { songs, cutShort };
}
