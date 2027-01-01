/** Code shared by the apps in this repo. */
export const productName = 'Pocket Music Player';

/** Turns a display name into a URL-safe slug. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export * from './bridge.ts';
export { pageLibrary, sortKey } from './library.ts';
export * from './queue.ts';
export type * from './songs.ts';
export { readLibrary, readPlace, readPlayer } from './stored.ts';
export type * from './stored.ts';
export * from './tune.ts';
