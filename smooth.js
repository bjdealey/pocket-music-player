// The smooth lettering of the color screens. The fifth generation's is drawn from scratch after the lettering in Apple's guide: a
// humanist sans serif with thick uprights, thinner crossbars and ends cut square. The sixth's is in grotesque.js. Places are in pixels
// at size 18, from the left end of the baseline, with y going down.
import { distance } from './clock.js?v=422c1ba9dc';
import { plain } from './font.js?v=422c1ba9dc';
import { grotesque } from './grotesque.js?v=422c1ba9dc';

const DRAWN_AT = 18;
export const BOLD = 2.45; // how wide an upright is
export const REGULAR = 2;
export const LIGHT = 1.45; // for the second set of letters only
const flat = (weight, face) => (face ? 0.82 * weight : 0.42 + 0.54 * weight); // how high a crossbar is

// Angles run clockwise from the right. An arc may run either way.
const arc = (x, y, rx, ry, from, to) => Array.from({ length: 17 }, (_, i) => {
  const angle = ((from + ((to - from) * i) / 16) * Math.PI) / 180;
  return [x + rx * Math.cos(angle), y + ry * Math.sin(angle)];
});
const round = (x, y, rx, ry) => arc(x, y, rx, ry, 0, 360);
// Bézier curves, one after the other: a start, then two handles and an end for each.
const bend = (...points) => {
  const line = [points[0]];
  for (let i = 0; i + 3 < points.length; i += 3) {
    for (let t = 0.125; t <= 1; t += 0.125) {
      const parts = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
      line.push([0, 1].map((axis) => parts.reduce((sum, part, j) => sum + part * points[i + j][axis], 0)));
    }
  }
  return line;
};
const dot = (x, y) => [[x, y]];
const stem = (x, from, to = 0) => [[x, from], [x, to]];
const bar = (y, from, to) => [[from, y], [to, y]];
const shoulder = (from, to) => [...bend([from, -5.6], [from + 0.7, -7.2], [from + 1.8, -7.95], [(from + to) / 2 + 0.55, -7.95], [to - 0.4, -7.95], [to, -6.7], [to, -5]), [to, 0]];

// How far each letter moves the pen on, then its strokes. A stroke ends exactly where it says.
const LETTERS = {
  ' ': [4.1],
  a: [9.2, [...bend([1.6, -7.2], [2.4, -7.7], [3.2, -7.95], [4.1, -7.95], [6, -7.95], [6.7, -7], [6.7, -5.2]), [6.7, 0]], bend([6.7, -4.9], [3.8, -4.9], [2, -4.2], [2, -2.5], [2, -1.4], [2.8, -0.8], [3.8, -0.8], [5.2, -0.8], [6.3, -1.7], [6.7, -2.9])],
  b: [10.3, stem(2.6, -12.6), round(5.6, -4.4, 2.95, 3.55)],
  c: [8.2, bend([7.4, -7.5], [6.8, -7.8], [6.2, -7.95], [5.5, -7.95], [3.3, -7.95], [2, -6.4], [2, -4.35], [2, -2.2], [3.4, -0.85], [5.4, -0.85], [6.2, -0.85], [6.9, -1], [7.5, -1.3])],
  d: [10.3, stem(7.8, -12.6), round(4.8, -4.4, 2.95, 3.55)],
  e: [9.4, bend([1.6, -4.15], [3, -4.15], [6, -4.15], [7.5, -4.15], [7.5, -6.5], [6.7, -7.95], [4.9, -7.95], [3.1, -7.95], [2.05, -6.4], [2.05, -4.3], [2.05, -2.1], [3.3, -0.85], [5.4, -0.85], [6.4, -0.85], [7.2, -1], [7.8, -1.25])],
  f: [6.1, [...bend([6.5, -11.6], [6, -11.75], [5.7, -11.8], [5.3, -11.8], [3.7, -11.8], [3.1, -10.8], [3.1, -9.2]), [3.1, 0]], bar(-7.75, 0.6, 5.9)],
  g: [10.2, round(4.8, -4.4, 2.95, 3.55), [[7.8, -8.6], ...bend([7.8, -1.2], [7.8, 1.8], [6.6, 2.85], [4.5, 2.85], [3.5, 2.85], [2.6, 2.6], [1.7, 2.2])]],
  h: [10.2, stem(2.6, -12.6), shoulder(2.6, 7.7)],
  i: [5, stem(2.6, -8.6), dot(2.6, -11.3)],
  j: [5.2, [[2.8, -8.6], ...bend([2.8, 0], [2.8, 2], [2, 2.85], [-0.2, 2.75])], dot(2.8, -11.3)],
  k: [9.2, stem(2.6, -12.6), [[8.2, -8.6], [3, -4.2]], [[4.1, -5.6], [8.3, 0]]],
  l: [5.1, stem(2.6, -12.6)],
  m: [15.6, stem(2.6, -8.6), shoulder(2.6, 7.8), shoulder(7.8, 13)],
  n: [10.2, stem(2.6, -8.6), shoulder(2.6, 7.7)],
  o: [10.2, round(5.1, -4.4, 3.05, 3.55)],
  p: [10.3, stem(2.6, -8.6, 3.6), round(5.6, -4.4, 2.95, 3.55)],
  q: [10.3, stem(7.8, -8.6, 3.6), round(4.8, -4.4, 2.95, 3.55)],
  r: [6.4, stem(2.6, -8.6), bend([2.6, -5], [2.8, -6.9], [4, -7.9], [6.2, -7.8])],
  s: [7.5, bend([6.2, -7.4], [5.5, -7.8], [4.9, -7.95], [4.2, -7.95], [2.9, -7.95], [2.1, -7.2], [2.1, -6.3], [2.1, -5.2], [3.1, -4.8], [4.1, -4.4], [5.2, -3.95], [6, -3.5], [6, -2.5], [6, -1.4], [5.1, -0.85], [3.8, -0.85], [2.9, -0.85], [2.1, -1.05], [1.3, -1.5])],
  t: [6.4, [[3.2, -10.6], ...bend([3.2, -2.9], [3.2, -1.4], [3.8, -0.85], [4.8, -0.85], [5.2, -0.85], [5.5, -0.9], [5.9, -1])], bar(-7.75, 0.8, 6.1)],
  u: [10.2, bend([2.6, -8.6], [2.6, -7], [2.6, -5], [2.6, -3.6], [2.6, -1.8], [3.3, -0.85], [4.8, -0.85], [6.2, -0.85], [7.3, -1.7], [7.7, -3]), stem(7.7, -8.6)],
  v: [9, [[1.3, -8.6], [4.4, 0]], [[7.7, -8.6], [4.6, 0]]],
  w: [13.8, [[1.3, -8.6], [3.9, 0]], [[6.9, -8.6], [4.2, 0]], [[6.9, -8.6], [9.6, 0]], [[12.5, -8.6], [9.9, 0]]],
  x: [8.8, [[1.4, -8.6], [7.4, 0]], [[7.4, -8.6], [1.4, 0]]],
  y: [9, [[1.3, -8.6], [4.6, -0.2]], [[7.7, -8.6], ...bend([4.8, -0.6], [4, 1.6], [3, 2.6], [1.1, 2.9])]],
  z: [8.1, bar(-7.75, 1.1, 7.1), [[6.3, -7.75], [1.8, -0.85]], bar(-0.85, 0.9, 7.3)],
  A: [11.4, [[1.3, 0], [5.4, -12]], [[5.9, -12], [10, 0]], bar(-4.1, 3, 8.3)],
  B: [10.3, stem(2.6, -12), bend([2.6, -11.1], [7, -11.3], [7.9, -10.2], [7.9, -8.8], [7.9, -7], [6.4, -6.4], [2.6, -6.4]), bend([2.6, -6.4], [7, -6.4], [8.5, -5.3], [8.5, -3.6], [8.5, -1.5], [6.6, -0.7], [2.6, -0.9])],
  C: [10.9, bend([10, -10.6], [9.1, -11], [8.3, -11.2], [7.4, -11.2], [4.2, -11.2], [2.2, -9.1], [2.2, -5.95], [2.2, -2.7], [4.1, -0.8], [7.2, -0.8], [8.3, -0.8], [9.3, -1], [10.1, -1.35])],
  D: [12.6, stem(2.6, -12), bend([2.6, -11.1], [7.8, -11.4], [10.4, -9.6], [10.4, -6.1], [10.4, -2.4], [7.6, -0.6], [2.6, -0.9])],
  E: [9.3, stem(2.6, -12), bar(-11.1, 2.6, 8.1), bar(-6.3, 2.6, 7.7), bar(-0.9, 2.6, 8.4)],
  F: [9.1, stem(2.6, -12), bar(-11.1, 2.6, 8.2), bar(-6, 2.6, 7.8)],
  G: [12.2, [...bend([10.4, -10.5], [9.5, -11], [8.6, -11.2], [7.6, -11.2], [4.2, -11.2], [2.2, -9.1], [2.2, -5.95], [2.2, -2.7], [4.2, -0.8], [7.2, -0.8], [8.4, -0.8], [9.4, -1], [10.1, -1.3]), [10.1, -6.1]], bar(-5.4, 6.8, 11.2)],
  H: [12.3, stem(2.6, -12), stem(9.7, -12), bar(-6.3, 2.6, 9.7)],
  I: [5.2, stem(2.6, -12)],
  J: [7.4, [[5.1, -12], ...bend([5.1, -4], [5.1, -1.6], [4.3, -0.8], [2.3, -0.8], [1.7, -0.8], [1.1, -0.9], [0.6, -1])]],
  K: [10.4, stem(2.6, -12), [[8.7, -12], [3, -5.4]], [[4.2, -7], [9.2, 0]]],
  L: [9, stem(2.6, -12), bar(-0.9, 2.6, 8.4)],
  M: [15.2, [[2.3, 0], [3, -12]], [[3.2, -12], [7.4, -1.6]], [[11.8, -12], [7.7, -1.6]], [[12.1, -12], [12.8, 0]]],
  N: [12.5, stem(2.5, -12), [[2.9, -12], [9.5, 0]], stem(9.9, -12)],
  O: [13, round(6.5, -6, 4.35, 5.2)],
  P: [10.2, stem(2.6, -12), bend([2.6, -11.1], [7, -11.4], [8.4, -10.3], [8.4, -8.4], [8.4, -6.2], [6.6, -5], [2.6, -5.3])],
  Q: [13, round(6.5, -6, 4.35, 5.2), bend([7, -1], [8.6, -0.1], [10, 0.6], [12, 0.9])],
  R: [10.4, stem(2.6, -12), bend([2.6, -11.1], [7, -11.4], [8.2, -10.4], [8.2, -8.6], [8.2, -6.8], [6.8, -5.8], [2.6, -5.9]), bend([5, -5.8], [7.6, -5.8], [7.4, -3.2], [8.6, 0])],
  S: [9.3, bend([8, -10.6], [7.1, -11], [6.3, -11.2], [5.4, -11.2], [3.4, -11.2], [2.2, -10.1], [2.2, -8.7], [2.2, -7.2], [3.5, -6.6], [5, -5.9], [6.6, -5.2], [7.6, -4.6], [7.6, -3.2], [7.6, -1.6], [6.3, -0.8], [4.3, -0.8], [3.2, -0.8], [2.2, -1.1], [1.4, -1.5])],
  T: [9.6, bar(-11.1, 0.5, 9.1), stem(4.8, -12)],
  U: [12.2, [...bend([2.6, -12], [2.6, -10], [2.6, -7], [2.6, -5], [2.6, -2.2], [3.8, -0.8], [6.1, -0.8], [8.4, -0.8], [9.6, -2.2], [9.6, -5]), [9.6, -12]]],
  V: [10.7, [[1.3, -12], [5.2, 0]], [[9.4, -12], [5.5, 0]]],
  W: [16, [[1.4, -12], [4.4, 0]], [[7.9, -12], [4.7, 0]], [[8.1, -12], [11.3, 0]], [[14.6, -12], [11.6, 0]]],
  X: [10.7, [[1.6, -12], [9.2, 0]], [[9.2, -12], [1.5, 0]]],
  Y: [10.3, [[1.4, -12], [5.2, -5.2]], [[9, -12], [5.2, -5.2]], stem(5.2, -5.6)],
  Z: [10.2, bar(-11.1, 1.3, 9.2), [[8.3, -11.1], [1.9, -0.9]], bar(-0.9, 0.9, 9.4)],
  0: [9.6, round(4.8, -5.75, 3.15, 4.95)],
  1: [9.6, [[5.4, -11.5], [5.4, 0]], [[5.4, -10.8], [2.2, -9.2]]],
  2: [9.6, bend([1.6, -10.1], [2.5, -10.8], [3.4, -11.1], [4.4, -11.1], [6.3, -11.1], [7.3, -10], [7.3, -8.4], [7.3, -6], [5, -3.7], [2.1, -0.95]), bar(-0.9, 1.2, 8.4)],
  3: [9.6, bend([1.9, -10.5], [2.7, -10.9], [3.5, -11.1], [4.3, -11.1], [6.1, -11.1], [7.1, -10.1], [7.1, -8.7], [7.1, -7], [5.8, -6.1], [3.4, -6.1]), bend([3.4, -6.1], [6.2, -6.1], [7.5, -5], [7.5, -3.4], [7.5, -1.7], [6.1, -0.8], [4, -0.8], [3.1, -0.8], [2.2, -1], [1.4, -1.4])],
  4: [9.6, [[6.6, -11.5], [6.6, 0]], [[6.2, -11.5], [1.6, -3.8]], bar(-3.6, 0.9, 8.9)],
  5: [9.6, bar(-10.7, 3, 8), [[3.2, -11.5], [2.8, -6.6]], bend([2.5, -6.3], [6, -6.9], [7.5, -5.4], [7.5, -3.6], [7.5, -1.7], [6, -0.8], [4, -0.8], [3.1, -0.8], [2.3, -0.95], [1.5, -1.3])],
  6: [9.6, bend([7.4, -11.1], [4.2, -11], [2.1, -8.8], [2, -4.4]), round(4.9, -3.95, 2.95, 3.15)],
  7: [9.6, bar(-10.7, 1.3, 8.4), [[7.3, -10.9], [3.2, 0]]],
  8: [9.6, round(4.8, -8.65, 2.6, 2.45), round(4.8, -3.6, 3.1, 2.85)],
  9: [9.6, round(4.7, -7.75, 2.95, 3.3), bend([7.6, -7.2], [7.5, -3], [5.4, -0.7], [2.3, -0.65])],
  '.': [4.6, dot(2.4, -1.2)],
  ',': [4.6, [[3, -2.2], [1.6, 2.2]]],
  ':': [4.6, dot(2.4, -1.2), dot(2.4, -7.2)],
  ';': [4.6, [[3, -2.2], [1.6, 2.2]], dot(2.6, -7.2)],
  '!': [5.2, stem(2.6, -12, -4), dot(2.6, -1.2)],
  '?': [7.9, [...bend([1.5, -10.7], [2.3, -11.1], [3, -11.2], [3.7, -11.2], [5.4, -11.2], [6.3, -10.3], [6.3, -9], [6.3, -6.9], [3.7, -6.6], [3.8, -4.4]), [3.8, -3.9]], dot(3.7, -1.2)],
  "'": [4.6, stem(2.3, -12.4, -8.2)],
  '"': [7.9, stem(2.4, -12.4, -8.2), stem(5.6, -12.4, -8.2)],
  '-': [6, bar(-4.3, 0.9, 5.2)],
  '_': [9, bar(1.8, 0, 9)],
  '+': [11, bar(-5.1, 1.2, 9.8), stem(5.5, -9.4, -0.8)],
  '=': [11, bar(-6.8, 1.2, 9.8), bar(-3.4, 1.2, 9.8)],
  '/': [6.4, [[5.6, -12.4], [1, 0.8]]],
  '&': [11.7, bend([10.6, 0], [8.6, -2.2], [6.4, -4.6], [4.3, -7], [3.4, -8.1], [3, -8.7], [3, -9.4], [3, -10.6], [3.9, -11.3], [5.1, -11.3], [6.3, -11.3], [7, -10.5], [7, -9.5], [7, -8], [5.7, -7.2], [4.2, -6.3], [2.8, -5.5], [2, -4.6], [2, -3.3], [2, -1.8], [3.2, -0.8], [5, -0.8], [7.4, -0.8], [9, -2.8], [9.6, -6.2])],
  '(': [5.6, bend([4.7, -12.8], [1.5, -8.6], [1.5, -1.6], [4.7, 2.6])],
  ')': [5.6, bend([0.9, -12.8], [4.1, -8.6], [4.1, -1.6], [0.9, 2.6])],
  '[': [5.6, stem(2.5, -12.6, 2.6), bar(-11.8, 2.5, 5), bar(1.8, 2.5, 5)],
  ']': [5.6, stem(3.1, -12.6, 2.6), bar(-11.8, 0.6, 3.1), bar(1.8, 0.6, 3.1)],
  '*': [8, stem(4, -12.2, -6.6), [[1.7, -10.8], [6.3, -8]], [[6.3, -10.8], [1.7, -8]]],
  '#': [9.6, [[4, -11.4], [2.8, 0]], [[7.2, -11.4], [6, 0]], bar(-7.6, 1, 9), bar(-3.9, 0.7, 8.7)],
  '%': [15, round(3.9, -8.5, 2.2, 2.7), round(11.1, -3.1, 2.2, 2.7), [[10.6, -11.6], [4.3, 0]]],
  $: [9.6, bend([7.8, -9.4], [7, -9.8], [6.2, -9.9], [5.4, -9.9], [3.6, -9.9], [2.4, -9.1], [2.4, -7.9], [2.4, -6.7], [3.6, -6.2], [5, -5.6], [6.5, -5], [7.5, -4.4], [7.5, -3.2], [7.5, -1.9], [6.2, -1.2], [4.4, -1.2], [3.3, -1.2], [2.4, -1.4], [1.6, -1.8]), stem(4.9, -12.6, 1.4)],
  '@': [13.8, round(6.8, -4.8, 2.1, 2.7), [[9, -7.6], [9, -3.2]], arc(6.9, -5, 5.3, 6, 40, -250)],
  '°': [5.9, round(2.9, -9.7, 1.6, 1.7)],
};

const thin = (line) => Object.assign(line, { pen: 0.66 }); // drawn with a narrower pen, where the usual one would fill the gaps
const once = (make) => {
  const made = new Map();
  return (...key) => {
    const name = key.join(' ');
    if (!made.has(name)) made.set(name, make(...key));
    return made.get(name);
  };
};

// The letters both sets make from their others.
const more = (LETTERS) => {
  const halfTurn = ([advance, ...strokes]) => [advance, ...strokes.map((line) => line.map(([x, y]) => [advance - x, -8.6 - y]))];
  Object.assign(LETTERS, {
    '¿': halfTurn(LETTERS['?']),
    '¡': halfTurn(LETTERS['!']),
    '–': [9, bar(-4.3, 0.6, 8.4)],
    '—': [18, bar(-4.3, 0.6, 17.4)],
    ł: [5.6, stem(2.8, -12.6), [[0.6, -5], [5, -7.6]]],
    Ł: [...LETTERS.L, [[0.6, -4.6], [5.6, -7.8]]],
    ß: [10.4, stem(2.6, -8.6), [...bend([2.6, -8], [2.6, -11], [3.6, -11.9], [5.2, -11.9], [6.8, -11.9], [7.8, -11], [7.8, -9.8], [7.8, -8], [5.4, -8], [5.4, -6.4], [5.4, -4.8], [8.7, -5], [8.7, -2.9], [8.7, -1.4], [7.5, -0.85], [6.4, -0.85], [5.8, -0.85], [5.3, -1], [4.8, -1.2])]],
  });
  const beside = (left, right, by) => [by + right[0], ...left.slice(1), ...right.slice(1).map((line) => line.map(([x, y]) => [x + by, y]))];
  Object.assign(LETTERS, {
    ø: [...LETTERS.o, thin([[8.9, -9.6], [1.3, 0.8]])],
    Ø: [...LETTERS.O, thin([[11.4, -12.8], [2.4, 0.8]])],
    æ: beside(LETTERS.a, LETTERS.e, 5), œ: beside(LETTERS.o, LETTERS.e, 6.4), Œ: beside(LETTERS.C, LETTERS.E, 6.4),
    Æ: [15.4, [[1.3, 0], [7, -12]], stem(8.6, -12), bar(-4.1, 3.2, 8.6), bar(-11.1, 6.6, 14.1), bar(-6.3, 8.6, 13.7), bar(-0.9, 8.6, 14.4)],
  });
  return LETTERS;
};
// A style's "face" chooses the set: none for the first, 'plain' for the second.
const FACES = { plain: more(grotesque({ bend, stem, bar }, LETTERS)), '': more(LETTERS) };
// Accents, from the middle of the letter and up from its top, except those that hang from the baseline.
const HOOK = '\u0327', TAIL = '\u0328';
const ACCENTS = {
  '\u0300': [[[0.8, -1.5], [-0.8, -3.7]]],
  '\u0301': [[[-0.8, -1.5], [0.8, -3.7]]],
  '\u0302': [thin([[-2.5, -1.2], [0, -4.1], [2.5, -1.2]])],
  '\u0303': [thin(bend([-3, -1.4], [-2.2, -5.4], [1.4, 0.2], [3, -3.8]))],
  '\u0304': [bar(-2.5, -2.4, 2.4)],
  '\u0306': [thin(bend([-2.5, -4.2], [-1.9, -1], [1.9, -1], [2.5, -4.2]))],
  '\u0307': [dot(0, -2.7)],
  '\u0308': [dot(-2, -2.7), dot(2, -2.7)],
  '\u030a': [thin(round(0, -3, 1.75, 1.55))],
  '\u030b': [thin([[-1.9, -1.4], [-0.5, -3.9]]), thin([[1.1, -1.4], [2.5, -3.9]])],
  '\u030c': [thin([[-2.5, -4.1], [0, -1.3], [2.5, -4.1]])],
  [HOOK]: [thin([[0.2, 0], ...bend([0.2, 1], [2.4, 1.2], [2, 3.7], [-1.6, 3.1])])],
  [TAIL]: [thin(bend([1.6, 0], [0, 1.6], [0.6, 3.3], [2.8, 2.9]))],
};
const letter = once((char, face = '') => {
  const LETTERS = FACES[face];
  const [base, ...accents] = char.normalize('NFD');
  if (!LETTERS[base] || !accents.length) return LETTERS[base] ?? LETTERS['?'];
  const [advance, ...drawn] = LETTERS[base];
  const strokes = 'ij'.includes(base) && accents.some((accent) => accent < HOOK) ? drawn.slice(0, 1) : drawn; // the accent takes the dot's place
  const [xs, ys] = [0, 1].map((axis) => strokes.flat().map((point) => point[axis]));
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
  const top = Math.min(...ys) < -9.5 ? -12 : -8.6;
  return [advance, ...strokes, ...accents.flatMap((accent) => (ACCENTS[accent] ?? [])
    .map((line) => Object.assign(line.map(([x, y]) => [x + middle, accent === HOOK || accent === TAIL ? y : y + top]), { pen: line.pen })))];
});
// Thinner letters stand closer, by this much on each side.
const closer = (weight) => (BOLD - weight) * 0.2;
const advance = (char, { size, weight, face }) => (letter(char, face)[0] - 2 * closer(weight)) * (size / DRAWN_AT);
// Tells whether a place is within a stroke. The pen is an ellipse, wider than high. Where a straight piece ends, it is cut level or
// upright, whichever is more across it; a curve is cut straight across.
function inked(points, weight, face) {
  const squash = weight / flat(weight, face);
  if (points.length === 1) return (x, y) => Math.hypot(x - points[0][0], y - points[0][1]) < weight * 0.54;
  const isLoop = Math.hypot(points[0][0] - points.at(-1)[0], points[0][1] - points.at(-1)[1]) < 0.01;
  const cuts = isLoop ? [] : [[points[0], points[1]], [points.at(-1), points.at(-2)]].map(([[x, y], [px, py]]) => {
    const [dx, dy] = [x - px, y - py];
    const long = Math.hypot(dx, dy);
    if (long < 1.3) return { x, y, across: [dx / long, dy / long], along: [dx / long, dy / long] };
    return { x, y, across: Math.abs(dy) > 0.6 * Math.abs(dx) ? [0, Math.sign(dy)] : [Math.sign(dx), 0], along: [dx / long, dy / long] };
  });
  const past = ({ x, y, along }) => [x + along[0] * weight, y + along[1] * weight];
  const line = (isLoop ? points : [past(cuts[0]), ...points, past(cuts[1])]).map(([x, y]) => [x, y * squash]);
  return (x, y) => line.some((end, i) => {
    if (!i || distance([x, y * squash], line[i - 1], end) >= weight / 2) return false;
    // A cut only counts for the piece of the stroke beside it.
    return cuts.every((cut) => (x - cut.x) * cut.across[0] + (y - cut.y) * cut.across[1] <= 0
      || Math.hypot(((line[i - 1][0] + end[0]) / 2) - cut.x, ((line[i - 1][1] + end[1]) / 2) / squash - cut.y) > Math.max(weight, Math.hypot(end[0] - line[i - 1][0], (end[1] - line[i - 1][1]) / squash) / 2 + 0.1));
  });
}

const FINE = 4; // how many places are tried across a pixel, which is also how finely a letter can be placed
// Where a letter has ink, tried FINE times across and down each pixel.
const sampled = once((char, size, weight, face) => {
  const scale = size / DRAWN_AT;
  const strokes = letter(char, face).slice(1);
  const points = strokes.flat();
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [left, top] = [Math.floor((Math.min(...xs) - weight) * scale), Math.floor((Math.min(...ys) - weight) * scale)];
  const [wide, high] = points.length ? [Math.ceil((Math.max(...xs) + weight) * scale) + 1 - left, Math.ceil((Math.max(...ys) + weight) * scale) - top] : [0, 0];
  const inks = strokes.map((line) => inked(line, weight * (line.pen ?? 1), face));
  const hits = Uint8Array.from({ length: wide * high * FINE * FINE }, (_, i) => {
    const x = (left + ((i % (wide * FINE)) + 0.5) / FINE) / scale + closer(weight);
    const y = (top + (Math.floor(i / (wide * FINE)) + 0.5) / FINE) / scale;
    return inks.some((ink) => ink(x, y));
  });
  return { left, top, wide, high, hits };
});
// The pixels that a letter covers: { left, top, wide, cover }, cover being how much of each, row by row. "shift" moves it right by so
// many parts of a pixel, which keeps the spaces between letters even.
const traced = once((char, size, weight, shift, face) => {
  const { left, top, wide, high, hits } = sampled(char, size, weight, face);
  const cover = new Float32Array(wide * high);
  hits.forEach((hit, i) => {
    if (hit) cover[Math.floor(i / (wide * FINE * FINE)) * wide + Math.floor(((i % (wide * FINE)) + shift) / FINE)] += 1 / FINE ** 2;
  });
  return { left, top, wide, cover };
});

const ROW = { size: DRAWN_AT, weight: BOLD };
export const measure = (text, style = ROW) => [...plain(text)].reduce((sum, char) => sum + advance(char, style), 0);

// Calls plot(x, y, cover) for every pixel of a line of text, from the left end of its baseline.
export function eachPixel(text, style, plot) {
  let pen = 0;
  for (const char of plain(text)) {
    const place = Math.round(pen * FINE);
    const { left, top, wide, cover } = traced(char, style.size, style.weight, place % FINE, style.face);
    const x = Math.floor(place / FINE) + left;
    cover.forEach((part, i) => part && plot(x + (i % wide), top + Math.floor(i / wide), part));
    pen += advance(char, style);
  }
}
