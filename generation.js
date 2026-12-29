// Which iPod this page shows: 1, the original of 2001, 2, the one with the touch wheel of 2002, 3, the one with the dock connector
// of 2003, 4, the one with the click wheel of 2004, 'photo', the one of late 2004 with a color screen in the fourth's body, 5, the one with the
// large color screen of 2005, 6, the one with the metal front of 2007, or 7, the last one, of 2009. It is read once, when the page loads,
// because every size follows from it.
// Choosing another one saves it and loads the page again.
export const MODELS = [1, 2, 3, 4, 'photo', 5, 6, 7];
export const GENERATIONS = ['1st Generation', '2nd Generation', '3rd Generation', '4th Generation', 'Photo', '5th Generation', '6th Generation', '7th Generation'];
const saved = (() => { try { return JSON.parse(localStorage.getItem('ipod-1g')) ?? {}; } catch { return {}; } })();
export const SHOWN = MODELS.includes(saved.model) ? saved.model : 1;
export const IS_PHOTO = SHOWN === 'photo';
export const GENERATION = IS_PHOTO ? 4 : SHOWN; // what the photo does not have of its own is the fourth's
export const HAS_DOCK = GENERATION >= 3; // a white front in one piece on a steel back, with the dock connector at the bottom
export const HAS_CLICK_WHEEL = GENERATION >= 4;
export const IS_FLAT = GENERATION >= 5; // a flat front, with a larger screen, and no socket for a remote
export const HAS_COLOR = IS_FLAT || IS_PHOTO; // a color screen
export const HAS_METAL_FRONT = GENERATION >= 6;
export const IS_SEVENTH = GENERATION === 7; // the sixth's body, in a lighter black, and software 2.0

// The colors each was sold in, the first one shown at first. Each model keeps its own choice. Black/Red is the U2 Special Edition.
export const COLORS = { 4: ['White', 'Black/Red'], photo: ['White', 'Black/Red'], 5: ['White', 'Black', 'Black/Red'], 6: ['Silver', 'Black'], 7: ['Black', 'Silver'] }[SHOWN] ?? ['White'];
export const COLOR_KEY = `color${SHOWN}`;
export const COLOR = COLORS.includes(saved[COLOR_KEY]) ? saved[COLOR_KEY] : COLORS[0];
export const IS_BLACK = COLOR !== 'White' && COLOR !== 'Silver';
export const IS_RED = COLOR === 'Black/Red';
