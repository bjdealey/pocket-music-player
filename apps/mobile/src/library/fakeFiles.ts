// For tests: a file system in memory in the place of expo-file-system, as far as the app uses it:
// jest.mock('expo-file-system', () => jest.requireActual('./fakeFiles'))
//
// It does things in the single steps the phones take, so that a test can end the work between any two
// of them. expo-file-system 58 writes over a file in place (empty at first, then filled), and a move
// with `overwrite` deletes the target before it renames (ios/FileSystemPath.swift and
// android/.../fsops/CopyMoveStrategy.kt). Without `overwrite`, and for rename, a target that exists
// is an error.
//
// Files are known by their path in the document folder, such as `covers/a.jpg`, and by their whole
// address outside it. Bytes are kept as a text of one character for each.
import { createHash } from 'node:crypto';

export type Operation = 'read' | 'empty' | 'write' | 'remove' | 'rename';
type WriteOptions = { encoding?: string; append?: boolean };

const files = new Map<string, string>();
/** The folders that were made. The document and the cache folder are there from the start. */
const folders = new Set<string>();

export const disk = {
  files,
  /** The files' dates, in milliseconds since 1970. A file without one here has 0. */
  dates: new Map<string, number>(),
  /** The steps that changed something since the last reset, such as `rename player.json`. */
  steps: [] as string[],
  /** The steps left before the app ends. */
  left: Infinity,
  /** How many characters all files together may hold. */
  room: Infinity,
  /** Called before each step and each read. What it throws is the step's failure. */
  before: (_operation: Operation, _name: string): void => {},
  /**
   * Which files a listing leaves out though they are there, with no error: so it is on Android,
   * where expo-file-system 58 gives an empty list for a folder that it could not read.
   */
  unlisted: (_name: string): boolean => false,

  reset(): void {
    files.clear();
    disk.dates.clear();
    folders.clear();
    disk.steps = [];
    disk.left = Infinity;
    disk.room = Infinity;
    disk.before = () => {};
    disk.unlisted = () => false;
  },

  /** The app ends after so many further steps: from then on nothing is read or changed. */
  endAfter(steps: number): void {
    disk.left = steps;
  },

  /** The app starts again, on the files as they were left. */
  restart(): void {
    disk.left = Infinity;
  },
};

function step(operation: Operation, name: string): void {
  if (disk.left <= 0) throw new Error('The app has ended');
  disk.before(operation, name);
  if (operation === 'read') return;
  disk.left -= 1;
  disk.steps.push(`${operation} ${name}`);
}

const used = () => [...files.values()].reduce((sum, content) => sum + content.length, 0);

export const Paths = {
  document: 'file:///documents',
  cache: 'file:///cache',
  get availableDiskSpace(): number {
    return disk.room - used();
  },
};

export const FileMode = { ReadOnly: 'r' } as const;

const keyOf = (uri: string) =>
  uri.startsWith(`${Paths.document}/`) ? uri.slice(Paths.document.length + 1) : uri;
const parentOf = (uri: string) => uri.slice(0, uri.lastIndexOf('/'));
const there = (folder: string) =>
  folder === Paths.document ||
  folder === Paths.cache ||
  folders.has(folder) ||
  // No file is without its folder, also one that a test put there.
  [...files.keys()].some((key) => key.startsWith(`${keyOf(folder)}/`));

/** The address without its `..` steps, as expo-file-system joins one. */
function joined(parts: string[]): string {
  let uri = parts.join('/');
  let before: string;
  do {
    before = uri;
    uri = uri.replace(/\/[^/]+\/\.\.(?=\/|$)/, '');
  } while (uri !== before);
  return uri;
}

function needsFolder(uri: string): void {
  if (!there(parentOf(uri))) throw new Error(`No folder for ${keyOf(uri)}`);
}

export class File {
  uri: string;

  constructor(...parts: string[]) {
    this.uri = joined(parts);
  }

  private get key(): string {
    return keyOf(this.uri);
  }

  get name(): string {
    return this.uri.slice(this.uri.lastIndexOf('/') + 1);
  }

  get exists(): boolean {
    if (disk.left <= 0) throw new Error('The app has ended');
    return files.has(this.key);
  }

  private content(): string {
    const content = files.get(this.key);
    if (content === undefined) throw new Error(`No file ${this.key}`);
    return content;
  }

  /** As in expo-file-system: null for a file that isn't there. */
  get lastModified(): number | null {
    return files.has(this.key) ? (disk.dates.get(this.key) ?? 0) : null;
  }

  /** As in expo-file-system: 0 for a file that isn't there. */
  get size(): number {
    return files.get(this.key)?.length ?? 0;
  }

  /** For reading: the part of a FileHandle that the app uses. */
  open(_mode: (typeof FileMode)['ReadOnly']) {
    step('read', this.key);
    this.content();
    const handle = {
      offset: 0,
      size: this.size,
      readBytes: async (length: number): Promise<Uint8Array> => {
        step('read', this.key);
        const part = this.content().slice(handle.offset, handle.offset + length);
        handle.offset += part.length;
        return new Uint8Array(Buffer.from(part, 'latin1'));
      },
      close: () => {},
    };
    return handle;
  }

  async text(): Promise<string> {
    step('read', this.key);
    return this.content();
  }

  async base64(): Promise<string> {
    step('read', this.key);
    return Buffer.from(this.content(), 'latin1').toString('base64');
  }

  async digest(algorithm: 'SHA-256'): Promise<string> {
    step('read', this.key);
    const hash = createHash(algorithm.replace('-', '').toLowerCase());
    return hash.update(this.content(), 'latin1').digest('hex');
  }

  async write(written: string | Uint8Array, options?: WriteOptions): Promise<void> {
    this.writeSync(written, options);
  }

  writeSync(written: string | Uint8Array, { encoding = 'utf8', append = false } = {}): void {
    const text = typeof written === 'string' ? written : Buffer.from(written).toString('latin1');
    const content = encoding === 'base64' ? atob(text) : text;
    needsFolder(this.uri);
    const kept = append ? (files.get(this.key) ?? '') : '';
    if (!append) {
      step('empty', this.key);
      files.set(this.key, '');
    }
    const all = kept + content;
    const room = disk.room - used() + kept.length;
    for (const end of [kept.length + Math.floor(content.length / 2), all.length]) {
      step('write', this.key);
      files.set(this.key, all.slice(0, Math.max(0, Math.min(end, room))));
      if (end > room) throw new Error('No space left');
    }
  }

  delete(): void {
    this.content();
    step('remove', this.key);
    files.delete(this.key);
    disk.dates.delete(this.key);
  }

  private relocate(uri: string): void {
    const content = this.content();
    if (files.has(keyOf(uri))) throw new Error(`${keyOf(uri)} exists`);
    needsFolder(uri);
    step('rename', this.key);
    files.delete(this.key);
    files.set(keyOf(uri), content);
    const date = disk.dates.get(this.key);
    disk.dates.delete(this.key);
    if (date !== undefined) disk.dates.set(keyOf(uri), date);
    this.uri = uri;
  }

  rename(newName: string): void {
    this.relocate(`${parentOf(this.uri)}/${newName}`);
  }

  async copy(to: File): Promise<void> {
    const content = this.content();
    if (files.has(to.key)) throw new Error(`${to.key} exists`);
    await to.write(Buffer.from(content, 'latin1'));
  }

  async move(to: File, { overwrite = false } = {}): Promise<void> {
    this.content();
    if (files.has(to.key)) {
      if (!overwrite) throw new Error(`${to.key} exists`);
      to.delete();
    }
    this.relocate(to.uri);
  }
}

export class Directory {
  uri: string;

  constructor(...parts: string[]) {
    this.uri = joined(parts);
  }

  get name(): string {
    return this.uri.slice(this.uri.lastIndexOf('/') + 1);
  }

  get exists(): boolean {
    if (disk.left <= 0) throw new Error('The app has ended');
    return there(this.uri);
  }

  create({ idempotent = false } = {}): void {
    if (disk.left <= 0) throw new Error('The app has ended');
    if (there(this.uri) && !idempotent) throw new Error(`${keyOf(this.uri)} exists`);
    needsFolder(this.uri);
    folders.add(this.uri);
  }

  /** What is in it: its files, and a folder for each that holds files further down. */
  list(): (File | Directory)[] {
    if (!this.exists) throw new Error(`No folder ${keyOf(this.uri)}`);
    step('read', keyOf(this.uri));
    const start = `${keyOf(this.uri)}/`;
    const inside = [...files.keys()]
      .filter((key) => key.startsWith(start) && !disk.unlisted(key))
      .map((key) => key.slice(start.length));
    const folders = new Set(
      inside.filter((path) => path.includes('/')).map((path) => path.slice(0, path.indexOf('/'))),
    );
    return [
      ...inside.filter((path) => !path.includes('/')).map((name) => new File(this.uri, name)),
      ...[...folders].map((name) => new Directory(this.uri, name)),
    ];
  }
}
