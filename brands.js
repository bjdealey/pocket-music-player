// The names and marks this model shows. This version has none that belong to anyone else.
export const NAME = 'Player';
export const MODEL = 'DEMO15';
export const SERIAL = 'P21430DEMO1';

// Shown while restarting: a plain play symbol.
export const START_LOGO = Array.from({ length: 55 }, (_, row) => '#'.repeat(2 * Math.min(row, 54 - row) + 1).padEnd(55, '.'));

export function etching() {}
export function fireWireSymbol() {}
export async function loadSongs() {}
export async function clickSound() {}
