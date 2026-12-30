// How one page of the menus makes way for the next, as measured in films of real ones; see docs/ipod-motion.md.
// It puts two finished pictures together, whatever one pixel is in them: a shade of gray or a color. No drawing of its own here.
import { LCD } from './view.js?v=773474a659';

const { across: WIDTH, down: HEIGHT } = LCD;
export const PANEL_SECONDS = 0.2; // a picture beside a menu slides on or off
const BLEND_SECONDS = 0.1; // or one gray-blue panel turns into another
export const BANNER_SECONDS = 0.3; // and so does what is under the main menu of the fourth and the fifth nano

const portion = (seconds, all) => Math.min(seconds / all, 1);
const slowing = (part) => 1 - (1 - part) ** 2;

// Copies "wide" columns of some rows, from column "from" of a picture to column "to" of "words".
function copy(words, picture, from, to, wide, top = 0, bottom = HEIGHT) {
  if (wide <= 0) return;
  for (let line = top * WIDTH; line < bottom * WIDTH; line += WIDTH) words.set(picture.subarray(line + from, line + from + wide), line + to);
}

// The title has changed already, and what is under it slides, the new page at the heels of the old one. "wide" is how wide a menu is.
export function slideList(old, next, { seconds, all, way }, bar, wide = WIDTH) {
  const words = next.slice();
  const moved = Math.round(wide * slowing(portion(seconds, all)));
  const [left, right, edge] = way > 0 ? [old, next, wide - moved] : [next, old, moved];
  copy(words, left, wide - edge, 0, edge, bar);
  copy(words, right, 0, edge, wide - edge, bar);
  return words;
}

// Between a menu on the left half and a page as wide as the screen: the page comes in over the picture on the right, and then pushes the
// menu out. On the way back it goes the same way.
export function pushMenu(old, next, { seconds, all }, half, isLeaving) {
  const [menu, page] = isLeaving ? [old, next] : [next, old];
  const words = menu.slice();
  const part = portion(seconds, all);
  const edge = Math.round(WIDTH * (isLeaving ? 1 - part : part));
  copy(words, menu, Math.max(half - edge, 0), 0, Math.min(edge, half));
  copy(words, page, 0, edge, WIDTH - edge);
  return words;
}

// The menu leaves to the left and the picture beside it to the right, as two doors in front of the albums.
// The bar along the top comes down last. Back to the menu, the names go first, then the bar, and after a while the doors close.
export const DOORS = { open: 0.28, names: 0.38, bar: 0.46, all: 0.53, wait: 0.19, closed: 0.47 };
export const openDoors = (menu, albums, { seconds }, half, bar) => doors(menu, albums, portion(seconds, DOORS.open), Math.max(portion(seconds - DOORS.bar, DOORS.all - DOORS.bar), 0), half, bar);
export const closeDoors = (albums, menu, { seconds }, half, bar) => doors(menu, albums, 1 - Math.max(portion(seconds - DOORS.wait, DOORS.open), 0), 1 - portion(seconds, DOORS.all - DOORS.bar), half, bar);
function doors(menu, albums, open, barDown, half, bar) {
  const words = albums.slice();
  const down = Math.round(bar * barDown);
  words.fill(0xffffffff, down * WIDTH, bar * WIDTH);
  words.set(albums.subarray((bar - down) * WIDTH, bar * WIDTH));
  const moved = Math.round(half * open);
  copy(words, menu, moved, 0, half - moved);
  copy(words, menu, half, half + moved, WIDTH - half - moved);
  return words;
}

// A song chosen on the back of an album: the album turns on to its front while it goes to its place beside the song's name. The words come last.
export const SWING = { turn: 0.77, all: 0.74 };
export const swung = ({ seconds }) => 1 - Math.max(1 - seconds / SWING.turn, 0) ** 5;
// Back from that song, its cover goes to its place among the albums. This is how much of the way is left.
export const RETURN_SECONDS = 1;
export const returning = ({ seconds }) => Math.max(1 - seconds / RETURN_SECONDS, 0) ** 5;

// What is beside a menu. A cover comes in from the right, and goes back there. "were" and "are" name the pictures there, "songs" or "photos",
// and are empty for a panel.
export function changeSide(words, old, next, seconds, half, were, are) {
  if (were && were === are) return copy(words, next, half, half, WIDTH - half); // the covers drift on by themselves
  if (Boolean(were) === Boolean(are)) return blend(words, old, next, portion(seconds, BLEND_SECONDS), half);
  const wide = WIDTH - half;
  const moved = Math.round(wide * portion(seconds, PANEL_SECONDS));
  const [cover, under, off] = are ? [next, old, wide - moved] : [old, next, moved];
  copy(words, under, half, half, off);
  copy(words, cover, half, half + off, wide - off);
}
export const changeBanner = (words, old, next, seconds, top) => blend(words, old, next, portion(seconds, BANNER_SECONDS), 0, top);
function blend(words, old, next, part, half, top = 0) {
  const [to, a, b] = [words, old, next].map((picture) => new Uint8ClampedArray(picture.buffer, picture.byteOffset, picture.byteLength));
  for (let y = top; y < HEIGHT; y++) for (let i = (y * WIDTH + half) * 4; i < (y + 1) * WIDTH * 4; i++) to[i] = a[i] + (b[i] - a[i]) * part;
}
