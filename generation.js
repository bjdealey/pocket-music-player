// Which iPod this page shows: 1, the original of 2001, 2, the one with the touch wheel of 2002, 3, the one with the dock connector
// of 2003, 4, the one with the click wheel of 2004, 'photo', the one of late 2004 with a color screen in the fourth's body, 5, the one with the
// large color screen of 2005, 6, the one with the metal front of 2007, 7, the last one, of 2009, 'mini', the small one of early 2004 in
// a colored metal tube, 'mini2', the one that followed it in 2005, 'nano', the thin one that took the minis' place that autumn, 'nano2', the
// one of 2006 in a metal tube like theirs, 'nano3', the short wide one of 2007, 'nano4', the tall curved one of 2008,
// or 'nano5', the glossy one with the camera of 2009. It is read once, when the modules load, because every size follows from it. Choosing another one saves it and loads the modules again, as in afresh.js.
// Only a model with the same body and screen, or a color, changes without that.
// In the order they came out. Two pairs came on one day: the sixth and the third nano, and the seventh and the fifth nano.
export const MODELS = [1, 2, 3, 'mini', 4, 'photo', 'mini2', 'nano', 5, 'nano2', 6, 'nano3', 'nano4', 7, 'nano5'];
export const GENERATIONS = ['1st Generation', '2nd Generation', '3rd Generation', 'Mini', '4th Generation', 'Photo', 'Mini 2', 'Nano', '5th Generation', 'Nano 2', '6th Generation', 'Nano 3', 'Nano 4', '7th Generation', 'Nano 5'];
const saved = (() => { try { return JSON.parse(localStorage.getItem('ipod-1g')) ?? {}; } catch { return {}; } })();
export let SHOWN = MODELS.includes(saved.model) ? saved.model : 1;
export const IS_PHOTO = SHOWN === 'photo';
export let IS_MINI_2 = SHOWN === 'mini2';
export const IS_MINI = SHOWN === 'mini' || IS_MINI_2;
export const IS_NANO_2 = SHOWN === 'nano2';
export const IS_NANO = SHOWN === 'nano' || IS_NANO_2;
export const IS_NANO_3 = SHOWN === 'nano3'; // not one of the two above: its software and its front are the sixth's
export const IS_NANO_5 = SHOWN === 'nano5';
export const IS_CURVED = SHOWN === 'nano4' || IS_NANO_5; // like the third, but tubes that are curved all round, with a screen that stands upright
export const HAS_JACK_BELOW = IS_NANO || IS_NANO_3 || IS_CURVED; // the headphone jack is in the bottom edge, beside the dock connector
export const IS_TUBE = IS_MINI || IS_NANO_2 || IS_CURVED; // a flattened metal tube with a plastic cap in each end
export let GENERATION = IS_NANO_3 || IS_CURVED ? 6 : IS_NANO ? 5 : IS_PHOTO || IS_MINI ? 4 : SHOWN; // what the photo and the mini do not have of their own is the fourth's, the first two nanos' is the fifth's, and the later nanos' is the sixth's
export const HAS_DOCK = GENERATION >= 3; // a white front in one piece on a steel back, with the dock connector at the bottom
export const HAS_CLICK_WHEEL = GENERATION >= 4;
export const IS_FLAT = GENERATION >= 5; // a flat front, with a larger screen, and no socket for a remote
export const HAS_COLOR = IS_FLAT || IS_PHOTO; // a color screen
export const HAS_PHOTOS = IS_PHOTO || HAS_JACK_BELOW; // ours, painted in code
export const HAS_METAL_FRONT = GENERATION >= 6;
export const HAS_ALUMINIUM = HAS_METAL_FRONT || IS_TUBE; // the tubes all round, the others in front
export let IS_SEVENTH = GENERATION === 7; // the sixth's body, in a lighter black, and software 2.0

// The colors each was sold in, the first one shown at first. Each model keeps its own choice. Black/Red is the U2 Special Edition.
const CURVED_COLORS = ['Silver', 'Black', 'Purple', 'Blue', 'Green', 'Yellow', 'Orange', 'Red', 'Pink'];
const COLORS_OF = { 4: ['White', 'Black/Red'], photo: ['White', 'Black/Red'], 5: ['White', 'Black', 'Black/Red'], 6: ['Silver', 'Black'], 7: ['Black', 'Silver'], mini: ['Silver', 'Gold', 'Blue', 'Pink', 'Green'], mini2: ['Silver', 'Blue', 'Pink', 'Green'], nano: ['White', 'Black'], nano2: ['Silver', 'Blue', 'Green', 'Pink', 'Black', 'Red'], nano3: ['Silver', 'Blue', 'Green', 'Pink', 'Black', 'Red'], nano4: CURVED_COLORS, nano5: CURVED_COLORS };
export let COLORS = COLORS_OF[SHOWN] ?? ['White'];
export const colorKeyOf = (model) => `color${model}`;
// These three follow the color shown, so what depends on them must be worked out when it is needed, not when a module loads.
export let COLOR, IS_BLACK, IS_RED;
export function setColor(name) {
  COLOR = COLORS.includes(name) ? name : COLORS[0];
  IS_BLACK = COLOR.startsWith('Black');
  IS_RED = COLOR === 'Black/Red';
}
setColor(saved[colorKeyOf(SHOWN)]);

// The models that share a body and a screen. One can turn into the other while the page runs, as a color does. What is above and differs
// between the two of a pair follows it, so the rule for the colors holds for SHOWN, GENERATION, IS_MINI_2, IS_SEVENTH and COLORS too.
const PAIRS = [['mini', 'mini2'], [6, 7]];
export const canTurnInto = (model) => PAIRS.some((pair) => pair.includes(SHOWN) && pair.includes(model));
export function setModel(model, color) {
  SHOWN = model;
  IS_MINI_2 = model === 'mini2';
  if (HAS_METAL_FRONT) GENERATION = model;
  IS_SEVENTH = GENERATION === 7;
  COLORS = COLORS_OF[model];
  setColor(color);
}
