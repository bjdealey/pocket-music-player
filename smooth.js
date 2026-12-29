// The smooth lettering of the color screen, drawn from scratch: each letter is a few pen strokes, in the proportions of a humanist
// sans serif like the one in Apple's guide. Places are in pixels at size 18, from the left end of the baseline, with y going down.
import { distance } from './clock.js?v=00fcb26a23';
import { plain } from './font.js?v=00fcb26a23';

const DRAWN_AT = 18;
export const BOLD = 2.1; // how wide the pen is
export const REGULAR = 1.7;

// Angles run clockwise from the right. An arc may run either way.
const arc = (x, y, rx, ry, from, to) => Array.from({ length: 13 }, (_, i) => {
  const angle = ((from + ((to - from) * i) / 12) * Math.PI) / 180;
  return [x + rx * Math.cos(angle), y + ry * Math.sin(angle)];
});
const round = (x, y, rx, ry) => arc(x, y, rx, ry, 0, 360);
const dot = (x, y) => [[x, y], [x, y]];
const stem = (x, from, to = -1) => [[x, from], [x, to]];
const shoulder = (from, to) => [[from, -5.4], ...arc((from + to) / 2, -5.2, (to - from) / 2, 2.8, 195, 360), [to, -1]];

// How far each letter moves the pen on, then its strokes.
const LETTERS = {
  ' ': [4],
  a: [9, [...arc(4.2, -5.2, 2.8, 2.8, 212, 360), [7, -1]], [[7, -4.9], [4.8, -4.8], ...arc(3.5, -2.9, 1.9, 1.9, 270, 90), [5, -1.2], [7, -2.8]]],
  b: [10, stem(2, -12), round(5.1, -4.5, 3.1, 3.5)],
  c: [8, arc(5.1, -4.5, 3.3, 3.5, 312, 48)],
  d: [10, stem(8, -12), round(4.9, -4.5, 3.1, 3.5)],
  e: [9.2, [[1.8, -4.6], [7.5, -4.6], ...arc(4.7, -4.5, 2.9, 3.5, 360, 45)]],
  f: [5.8, [...arc(5, -9.8, 2, 2.2, 290, 180), [3, -1]], [[1, -8], [5.2, -8]]],
  g: [10, round(4.9, -4.5, 3.1, 3.5), [[8, -8], ...arc(4.9, 0, 3.1, 2.9, 0, 135)]],
  h: [10, stem(2, -12), shoulder(2, 8)],
  i: [4.4, stem(2, -8), dot(2, -11.2)],
  j: [4.6, [[2.4, -8], ...arc(0.4, 0.8, 2, 2, 0, 80)], dot(2.4, -11.2)],
  k: [9, stem(2, -12), [[7.2, -8], [3, -4.6], [7.8, -1]]],
  l: [4.4, stem(2, -12)],
  m: [15.2, stem(2, -8), shoulder(2, 7.5), shoulder(7.5, 13)],
  n: [10, stem(2, -8), shoulder(2, 8)],
  o: [10, round(5, -4.5, 3.4, 3.5)],
  p: [10.2, stem(2, -8, 3), round(5.2, -4.5, 3.2, 3.5)],
  q: [10.2, stem(8, -8, 3), round(4.8, -4.5, 3.2, 3.5)],
  r: [6.2, stem(2, -8), [[2, -4.6], ...arc(5.2, -5, 3.2, 3, 190, 275)]],
  s: [7.3, [...arc(3.8, -6.2, 2.2, 1.8, 318, 90), ...arc(3.5, -2.7, 2.2, 1.7, 270, 500)]],
  t: [6.2, [[3, -10], ...arc(4.9, -2.7, 1.9, 1.7, 180, 65)], [[1, -8], [5.4, -8]]],
  u: [10, [[2, -8], ...arc(5, -3.8, 3, 2.8, 180, 0)], stem(8, -8)],
  v: [9, [[1.2, -8], [4.5, -1.2], [7.8, -8]]],
  w: [13.6, [[1.2, -8], [4, -1.2], [6.8, -7.8], [9.6, -1.2], [12.4, -8]]],
  x: [8.9, [[1.4, -8], [7.5, -1]], [[7.5, -8], [1.4, -1]]],
  y: [9, [[1.2, -8], [4.6, -1.2]], [[7.8, -8], [4.4, 1], ...arc(1.8, 0.2, 2.6, 2.7, 25, 90)]],
  z: [8, [[1.4, -8], [6.6, -8], [1.4, -1], [6.8, -1]]],
  A: [11.2, [[1.2, -1], [5.6, -11], [10, -1]], [[2.8, -4.4], [8.4, -4.4]]],
  B: [10.2, [...stem(2, -1, -11), [4.8, -11], ...arc(4.9, -8.7, 2.6, 2.3, 270, 450), [2, -6.4]], [[2, -6.4], ...arc(5.3, -3.7, 2.8, 2.7, 270, 450), [2, -1]]],
  C: [10.6, arc(7, -6, 5.2, 5, 305, 55)],
  D: [12.3, [...stem(2, -1, -11), ...arc(5, -6, 5.4, 5, 270, 450), [2, -1]]],
  E: [9, [[7.2, -11], [2, -11], [2, -1], [7.5, -1]], [[2, -6.2], [6.9, -6.2]]],
  F: [8.9, [[7.4, -11], [2, -11], [2, -1]], [[2, -6], [6.9, -6]]],
  G: [12, [...arc(7, -6, 5.2, 5, 308, 60), [10, -1.8], [10, -5.6], [7.2, -5.6]]],
  H: [12, stem(2, -11), stem(10, -11), [[2, -6.2], [10, -6.2]]],
  I: [4.6, stem(2, -11)],
  J: [7, [[5, -11], ...arc(2.3, -3.7, 2.7, 2.7, 0, 110)]],
  K: [10.3, stem(2, -11), [[8.6, -11], [2.8, -6], [9, -1]]],
  L: [8.6, [[2, -11], [2, -1], [7.4, -1]]],
  M: [14.7, [[1.8, -1], [2.6, -11], [7.3, -2.8], [12, -11], [12.8, -1]]],
  N: [12, [[2, -1], [2, -11], [10, -1], [10, -11]]],
  O: [12.6, round(6.3, -6, 5, 5)],
  P: [9.9, [...stem(2, -1, -11), ...arc(5, -8, 2.9, 3, 270, 450), [2, -5]]],
  Q: [12.6, round(6.3, -6, 5, 5), [[7, -1.4], [11.2, 0.8]]],
  R: [10.1, [...stem(2, -1, -11), ...arc(5, -8.2, 2.8, 2.8, 270, 450), [2, -5.4]], [[5.2, -5.4], [8.4, -1]]],
  S: [9, [...arc(4.7, -8.3, 3, 2.7, 318, 95), ...arc(4.3, -3.5, 3.1, 2.5, 280, 505)]],
  T: [9.2, [[0.9, -11], [8.3, -11]], stem(4.6, -11)],
  U: [11.9, [[2, -11], ...arc(6, -5, 4, 4, 180, 0), [10, -11]]],
  V: [10.5, [[1.2, -11], [5.2, -1.2], [9.3, -11]]],
  W: [15.6, [[1.2, -11], [4.4, -1.4], [7.8, -10.8], [11.2, -1.4], [14.4, -11]]],
  X: [10.5, [[1.4, -11], [9.1, -1]], [[9.1, -11], [1.4, -1]]],
  Y: [10.1, [[1.1, -11], [5, -5.4], [9, -11]], stem(5, -5.4)],
  Z: [10, [[1.6, -11], [8.6, -11], [1.4, -1], [8.8, -1]]],
  0: [9.4, round(4.7, -6, 3.4, 5)],
  1: [9.4, [[2, -9.2], [5, -11], [5, -1]]],
  2: [9.4, [...arc(4.3, -8, 2.9, 3, 205, 390), [1.6, -1], [7.8, -1]]],
  3: [9.4, [...arc(3.9, -8.6, 2.7, 2.4, 215, 450), ...arc(4, -3.7, 3.2, 2.7, 270, 505)]],
  4: [9.4, [[6.2, -1], [6.2, -11], [1.2, -4], [8.4, -4]]],
  5: [9.4, [[7.2, -11], [2.8, -11], [2.4, -6.6], ...arc(4.2, -4.1, 3.2, 3.1, 250, 505)]],
  6: [9.4, [[7, -10.9], [4.4, -9.8], [2.5, -7.2], [1.8, -4.2]], round(4.8, -4.1, 3, 3.1)],
  7: [9.4, [[1.4, -11], [7.8, -11], [3.6, -1]]],
  8: [9.4, round(4.7, -8.6, 2.6, 2.4), round(4.7, -3.6, 3.1, 2.6)],
  9: [9.4, round(4.6, -7.9, 3, 3.1), [[7.6, -7.8], [6.9, -4.8], [5, -2.2], [2.4, -1.1]]],
  '.': [4.1, dot(2, -1.2)],
  ',': [4.1, [[2.3, -1.4], [1.4, 1.4]]],
  ':': [4.1, dot(2, -1.2), dot(2, -6.8)],
  ';': [4.1, [[2.3, -1.4], [1.4, 1.4]], dot(2.2, -6.8)],
  '!': [4.8, stem(2.4, -11, -4.6), dot(2.4, -1.2)],
  '?': [7.6, [...arc(3.4, -8.4, 2.6, 2.6, 215, 400), [3.4, -5.4], [3.4, -4.4]], dot(3.4, -1.2)],
  "'": [4.4, stem(2, -11.4, -8.6)],
  '"': [7.3, stem(2, -11.4, -8.6), stem(5, -11.4, -8.6)],
  '-': [5.7, [[1.4, -4.8], [4.4, -4.8]]],
  '_': [9, [[0.6, 1.4], [8.4, 1.4]]],
  '+': [10.7, [[1.8, -5.4], [9, -5.4]], stem(5.4, -9, -1.8)],
  '=': [10.7, [[1.8, -7], [9, -7]], [[1.8, -3.8], [9, -3.8]]],
  '/': [6.2, [[1, 0.6], [5.2, -11.6]]],
  '&': [11.4, [[10, -1], [3.4, -8], ...arc(4.7, -9.2, 1.9, 1.9, 150, 390), [2.8, -5.4], ...arc(4.6, -3.6, 3, 2.7, 200, 60), [9.4, -6]]],
  '(': [5.5, arc(7.4, -5, 5.2, 8, 230, 130)],
  ')': [5.5, arc(-1.9, -5, 5.2, 8, -50, 50)],
  '[': [5.5, [[4.4, -12], [2.2, -12], [2.2, 2], [4.4, 2]]],
  ']': [5.5, [[1.1, -12], [3.3, -12], [3.3, 2], [1.1, 2]]],
  '*': [7.8, stem(3.9, -11.4, -7), [[2, -10.3], [5.8, -8.1]], [[5.8, -10.3], [2, -8.1]]],
  '#': [9.4, [[3.6, -10.6], [2.4, -1]], [[7, -10.6], [5.8, -1]], [[1.4, -7.4], [8.4, -7.4]], [[1, -4.2], [8, -4.2]]],
  '%': [14.6, round(3.8, -8.4, 2.2, 2.6), round(10.8, -3.6, 2.2, 2.6), [[10.4, -11], [4.2, -1]]],
  $: [9.4, [...arc(4.8, -8, 2.7, 2.2, 318, 95), ...arc(4.4, -3.9, 2.8, 2.1, 280, 505)], stem(4.6, -12.4, 0.6)],
  '@': [13.4, round(6.6, -4.8, 2.2, 2.8), [[8.8, -7.4], [8.8, -3.4], ...arc(6.7, -5, 5.4, 6, 30, -240)]],
  '°': [5.7, round(2.8, -9.6, 1.7, 1.7)],
};

const letter = (char) => LETTERS[char] ?? LETTERS['?'];
const SPACED = 1.03; // the guide's lines are this much longer than the letters alone
const advance = (char, size) => letter(char)[0] * SPACED * (size / DRAWN_AT);
const pens = new Map();
// The pixels that a letter covers: { left, top, wide, cover }, cover being how much of each, row by row. "shift" moves it right by a
// part of a pixel, which keeps the spaces between letters even.
function traced(char, size, weight, shift) {
  const key = `${char} ${size} ${weight} ${shift}`;
  if (pens.has(key)) return pens.get(key);
  const scale = size / DRAWN_AT;
  const strokes = letter(char).slice(1).map((line) => line.map(([x, y]) => [x * scale + shift, y * scale]));
  const points = strokes.flat();
  const edge = (weight * scale) / 2 + 1;
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [left, top] = [Math.floor(Math.min(...xs) - edge), Math.floor(Math.min(...ys) - edge)];
  const [wide, high] = points.length ? [Math.ceil(Math.max(...xs) + edge) - left, Math.ceil(Math.max(...ys) + edge) - top] : [0, 0];
  const cover = Float32Array.from({ length: wide * high }, (_, i) => {
    const place = [left + (i % wide) + 0.5, top + Math.floor(i / wide) + 0.5];
    const away = Math.min(...strokes.flatMap((line) => line.slice(1).map((end, j) => distance(place, line[j], end))));
    return Math.min(Math.max((weight * scale) / 2 - away + 0.5, 0), 1);
  });
  const made = { left, top, wide, cover };
  pens.set(key, made);
  return made;
}

export const measure = (text, size = DRAWN_AT) => [...plain(text)].reduce((sum, char) => sum + advance(char, size), 0);

// Calls plot(x, y, cover) for every pixel of a line of text, from the left end of its baseline.
export function eachPixel(text, { size = DRAWN_AT, weight = BOLD }, plot) {
  let pen = 0;
  for (const char of plain(text)) {
    const quarters = Math.round(pen * 4) / 4;
    const { left, top, wide, cover } = traced(char, size, weight, quarters % 1);
    const x = Math.floor(quarters) + left;
    cover.forEach((part, i) => part && plot(x + (i % wide), top + Math.floor(i / wide), part));
    pen += advance(char, size);
  }
}
