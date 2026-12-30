// For tests: a file system in memory in the place of expo-file-system, as far as the app uses it:
// jest.mock('expo-file-system', () => jest.requireActual('./fakeFiles'))
//
// It does things in the single steps the phones take, so that a test can end the work between any two
// of them. expo-file-system 58 writes over a file in place (empty at first, then filled), and a move
// with `overwrite` deletes the target before it renames (ios/FileSystemPath.swift and
// android/.../fsops/CopyMoveStrategy.kt). Without `overwrite`, and for rename, a target that exists
// is an error.

export type Operation = 'read' | 'empty' | 'write' | 'remove' | 'rename';

const files = new Map<string, string>();

export const disk = {
  files,
  /** The steps that changed something since the last reset, such as `rename player.json`. */
  steps: [] as string[],
  /** The steps left before the app ends. */
  left: Infinity,
  /** How many characters all files together may hold. */
  room: Infinity,
  /** Called before each step and each read. What it throws is the step's failure. */
  before: (_operation: Operation, _name: string): void => {},

  reset(): void {
    files.clear();
    disk.steps = [];
    disk.left = Infinity;
    disk.room = Infinity;
    disk.before = () => {};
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

export const Paths = { document: 'file:///documents', cache: 'file:///cache' };

export class File {
  uri: string;

  constructor(folder: string, name: string) {
    this.uri = `${folder}/${name}`;
  }

  get name(): string {
    return this.uri.slice(this.uri.lastIndexOf('/') + 1);
  }

  get exists(): boolean {
    if (disk.left <= 0) throw new Error('The app has ended');
    return files.has(this.name);
  }

  private content(): string {
    const content = files.get(this.name);
    if (content === undefined) throw new Error(`No file ${this.name}`);
    return content;
  }

  async text(): Promise<string> {
    step('read', this.name);
    return this.content();
  }

  async write(given: string, { encoding = 'utf8' } = {}): Promise<void> {
    const content = encoding === 'base64' ? atob(given) : given;
    step('empty', this.name);
    files.set(this.name, '');
    const room = disk.room - used();
    for (const end of [Math.floor(content.length / 2), content.length]) {
      step('write', this.name);
      files.set(this.name, content.slice(0, Math.max(0, Math.min(end, room))));
      if (end > room) throw new Error('No space left');
    }
  }

  delete(): void {
    this.content();
    step('remove', this.name);
    files.delete(this.name);
  }

  rename(newName: string): void {
    const content = this.content();
    if (files.has(newName)) throw new Error(`${newName} exists`);
    step('rename', this.name);
    files.delete(this.name);
    files.set(newName, content);
    this.uri = `${this.uri.slice(0, this.uri.lastIndexOf('/'))}/${newName}`;
  }

  async move(to: File, { overwrite = false } = {}): Promise<void> {
    this.content();
    if (files.has(to.name)) {
      if (!overwrite) throw new Error(`${to.name} exists`);
      to.delete();
    }
    this.rename(to.name);
  }
}
