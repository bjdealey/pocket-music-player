// The songs' covers: in covers/, one small JPEG for each different picture (spec/interfaces.md,
// "What is stored"). The picture comes out of a music file, so from anywhere.
import type { StoredSong } from '@pocket-music-player/shared';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { reportProblem } from '../report';

/** The most a cover is wide, and high. */
const MAX_SIDE = 600;
const QUALITY = 0.8;
const FOLDER = 'covers';

const folder = () => new Directory(Paths.document, FOLDER);
const at = (path: string) => new File(Paths.document, path);

/** So that two pictures at work at once don't share a file in the cache folder. */
let sources = 0;

/** A JPEG of the picture within MAX_SIDE, in the cache folder. Gives its address. */
async function shrink(uri: string): Promise<string> {
  // The bounds are for decoding: a larger picture is made smaller as it is read, keeping its
  // proportions, and is never whole in memory. A smaller one is left as it is.
  const context = ImageManipulator.manipulate(uri, { maxWidth: MAX_SIDE, maxHeight: MAX_SIDE });
  try {
    const image = await context.renderAsync();
    try {
      return (await image.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY })).uri;
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

/** Clears away a file of the work. One that stays in the cache folder harms nothing. */
function discard(file: File): void {
  try {
    if (file.exists) file.delete();
  } catch {
    reportProblem({ code: 'delete-failed', format: 'jpg' });
  }
}

/**
 * Keeps the picture as covers/<hash>.jpg, at most 600 by 600, and gives that path. The hash is of
 * the picture as it was given, so the songs that share one share the file, and it is made once.
 * Gives nothing for a picture that can't be read or kept: the song then has no cover. Never throws.
 */
export async function storeCover(bytes: Uint8Array): Promise<string | undefined> {
  const source = new File(Paths.cache, `cover-source-${(sources += 1)}`);
  let small: File | undefined;
  try {
    // The system reads pictures, and works out hashes, from a file.
    await source.write(bytes);
    const path = `${FOLDER}/${await source.digest('SHA-256')}.jpg`;
    if (at(path).exists) return path;

    small = new File(await shrink(source.uri));
    folder().create({ intermediates: true, idempotent: true });
    // One step, so that a cover is there whole or not at all. The same picture, at work twice at
    // once, gives the same file.
    await small.move(at(path), { overwrite: true });
    // It is the cover now, not something to clear away.
    small = undefined;
    return path;
  } catch {
    // The error's text can hold a path, so only a code goes on.
    reportProblem({ code: 'cover-failed', format: 'jpg' });
    return undefined;
  } finally {
    discard(source);
    if (small) discard(small);
  }
}

/**
 * The paths of the files in covers/ that none of these songs has. Give it every song that is in the
 * library, also those not saved yet.
 */
export function unusedCovers(songs: readonly StoredSong[]): string[] {
  if (!folder().exists) return [];
  const used = new Set(songs.map((song) => song.cover));
  return folder()
    .list()
    .map((file) => `${FOLDER}/${file.name}`)
    .filter((path) => !used.has(path));
}
