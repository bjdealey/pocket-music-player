// The pictures beside the menus of the sixth and seventh generations and the third nano, and the signs that the fourth and the fifth nano have
// under theirs. All are drawn here, at places and in colors read off films of real ones; see "Beside the menus" in docs/ipod-6g-spec.md.
import { START_LOGO } from './brands.js?v=773474a659';
import { BLACK, HEIGHT, WHITE, WIDTH, mix, polygon, rounded, shaded, stroke } from './drawing.js?v=773474a659';
import { dateText, sideOf, storage, timeText, titleOf } from './ipod.js?v=773474a659';
import { songs } from './library.js?v=773474a659';
import { HALF, ROW, SMALL, TITLE, backdrop, drawDrift, drawSeam } from './screen6.js?v=773474a659';
import { measure } from './smooth.js?v=773474a659';

const MIDDLE = 240; // of the right half
const PALE = [196, 207, 224]; // what stands above a picture
const SIGN = [[214, 222, 236], [168, 180, 202]]; // from the top of a white sign to its bottom
const LOGO = shaded([0, [222, 229, 241]], [70, [160, 174, 200]]);
const NUMERAL = { ...SMALL, size: 9.5 };

// The land behind the clock, from Africa to New Zealand, each sign 4.5 degrees across and 4 down.
const WORLD = [
  '......###......####.................',
  '.....###.....############...........',
  '##.......##########################.',
  '####################################',
  '##################################..',
  '###########################..##.....',
  '##########################..##......',
  '##########################..#.......',
  '#####.##################.#..........',
  '...##.#################..#..........',
  '#####.#################.##..........',
  '..###################.###...........',
  '#####################...............',
  '#####..##############...............',
  '##.####..##########.................',
  '######....###..###...#..............',
  '#####.....##....##...#..............',
  '#####......#....##...#..............',
  '#####.......#..##...##..............',
  '####............#####...............',
  '###..............#.#.#.###..........',
  '###..............###....###.........',
  '###..................#....#.........',
  '###.#..................#.#..........',
  '##..#................######.........',
  '##..#..............#########........',
  '#..................#########........',
  '#..................#########........',
  '....................##..####........',
  '.........................##.....#...',
  '..........................#.....#...',
  '...............................#....',
];

const ring = (radius, width, from = 0, to = 360) => stroke(width, Array.from({ length: 25 }, (_, i) => {
  const angle = ((from + ((to - from) * i) / 24) * Math.PI) / 180;
  return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}));
const dot = (x, y, radius) => (px, py) => Math.hypot(px - x, py - y) - radius;
const all = (...shapes) => (x, y) => Math.min(...shapes.map((away) => away(x, y)));
const line = (width, ...points) => stroke(width, points);
const larger = (away, scale) => (x, y) => away(x / scale, y / scale) * scale;
const without = (away, ...holes) => (x, y) => Math.max(away(x, y), ...holes.map((hole) => -hole(x, y)));
// Three rows of a menu, each with its arrow.
const lines = all(...[-19, 0, 19].map((y) => without(rounded(-24, y - 4.8, 48, 9.6, 2.5), line(2, [-18, y], [10, y]), line(2, [14, y - 2.6], [17, y], [14, y + 2.6]))));
const speaker = all(polygon([[-19, -6], [-12, -6], [-12, 6], [-19, 6]]), polygon([[-13, -6], [-2, -16], [-2, 16], [-13, 6]]));
const sun = all(dot(0, 0, 8), ...Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).map((turn) => line(4, [13 * Math.sin(turn), 13 * Math.cos(turn)], [19 * Math.sin(turn), 19 * Math.cos(turn)])));
// One sign for each setting. Those of the menus, the backlight, brightness, repeat and Reset Settings are seen in films and a photo; the others
// are estimated.
const SIGNS = {
  shuffle: all(line(5, [-19, -9], [-9, -9], [6, 9], [11, 9]), line(5, [-19, 9], [-9, 9], [6, -9], [11, -9]), ...[-9, 9].map((y) => polygon([[10, y - 8], [21, y], [10, y + 8]]))),
  repeat: larger(all(line(5, [-17, 2], [-17, -4], [-12, -9], [8, -9]), line(5, [17, -2], [17, 4], [12, 9], [-8, 9]), polygon([[7, -17], [18, -9], [7, -1]]), polygon([[-7, 1], [-7, 17], [-18, 9]])), 1.5),
  mainMenu: lines, musicMenu: lines, sortBy: lines,
  volumeLimit: all(speaker, ring(9, 4, 40, 140), ring(18, 4, 45, 135)),
  backlight: dot(0, 0, 22), brightness: larger(sun, 1.2),
  readingSpeed: all(polygon([[-20, -13], [-2, -9], [-2, 15], [-20, 11]]), polygon([[2, -9], [20, -13], [20, 11], [2, 15]])),
  equalizer: all(...[-6, -16, -10, -18, -3].map((top, i) => line(5, [(i - 2) * 9, top], [(i - 2) * 9, 15]))),
  soundCheck: line(7, [-16, 1], [-5, 13], [17, -13]),
  clicker: all(ring(15, 10), dot(0, 0, 4)),
  dateTime: all(ring(19, 4), line(4, [0, -12], [0, 0], [8, 5])),
  language: all(ring(19, 3.5), line(3, [0, -19], [0, 19]), line(3, [-19, 0], [19, 0]), line(3, [-16, -10], [16, -10]), line(3, [-16, 10], [16, 10])),
  legal: all(line(3.5, [-14, -19], [14, -19], [14, 19], [-14, 19], [-14, -19]), ...[-9, 0, 9].map((y) => line(3, [-7, y], [7, y]))),
  reset: all(ring(17, 7.5, 62, 348), polygon([[-2, -27], [22, -21], [6, -4]]), dot(0, 0, 5)),
};
const FALLBACK = all(...[-12, 0, 12].map((y, i) => all(line(3.5, [-18, y], [18, y]), dot([-6, 8, -10][i], y, 5)))); // sliders, for the simulator's own page

// The large signs, each about a middle of its own.
const strip = without(polygon([[-44, -45], [44, -45], [44, 45], [-44, 45]]), rounded(-30, -42, 60, 40.5, 0), rounded(-30, 1.5, 60, 40.5, 0),
  ...[-37, 37].flatMap((x) => Array.from({ length: 8 }, (_, i) => rounded(x - 3.4, -42.4 + i * 11.2, 6.8, 6.4, 1))));
const tilted = (away, degrees, x, y) => { const [sin, cos] = [Math.sin, Math.cos].map((of) => of((degrees * Math.PI) / 180)); return (px, py) => away((px - x) * cos + (py - y) * sin, (py - y) * cos - (px - x) * sin); };
const box = (wide, high) => rounded(-wide / 2, -high / 2, wide, high, 1);
const leaf = (x, y) => line(5.5, [2, -14], [x * 0.55, y - 5], [x, y]);
const palm = all(line(6, [2, -13], [5, 2], [1, 20]), leaf(-20, -8), leaf(24, -6), leaf(-15, 3), leaf(20, 6), leaf(-7, -25), leaf(16, -23), (x, y) => (Math.hypot(x * 0.42, y - 25) - 8) * 0.9);
const [backPhoto, frontPhoto] = [tilted(box(76, 70), -8, -17, -15), tilted(box(80, 77), 9, 14, 3)];
const photos = all(without(backPhoto, (x, y) => frontPhoto(x, y) - 2), without(frontPhoto, tilted(box(70, 67), 9, 14, 3)), tilted(palm, 9, 14, 2));
const speaking = all(dot(0, -10, 13.5), polygon([[-14, 10], [14, 10], [9, 54], [-9, 54]]), rounded(-14, 5, 28, 12, 6));
const podcasts = all(without(all(ring(53, 4), ring(35, 5)), (x, y) => speaking(x, y) - 4), speaking);
const arrows = all(line(11, [-39, -20], [-23, -20], [11, 20], [22, 20]), line(11, [-39, 20], [-23, 20], [-10, 5]), line(11, [2, -10], [11, -20], [22, -20]), ...[-20, 20].map((y) => polygon([[19, y - 14], [39, y], [19, y + 14]])));
const notes = (x, y) => Math.min(...[[-9, 20], [13, 15]].map(([cx, cy]) => (Math.hypot(x - cx, (y - cy) * 1.3) - 7) / 1.1), line(3.4, [-3.6, 19], [-3.6, -10], [18.4, -15], [18.4, 14])(x, y), polygon([[-5, -12], [20, -18], [20, -10], [-5, -4]])(x, y));
const page = all(without(polygon([[-34, -45], [16, -45], [34, -27], [34, 45], [-34, 45]]), polygon([[-30, -41], [14, -41], [30, -25], [30, 41], [-30, 41]])), polygon([[15, -44], [33, -26], [15, -26]]), notes);
const book = larger(SIGNS.readingSpeed, 2.2);
const camera = all(rounded(-28, -17, 34, 34, 5), polygon([[10, -2], [27, -16], [27, 16], [10, 2]]));
const waves = all(dot(0, 0, 6), ...[17, 30].flatMap((radius) => [ring(radius, 5, 48, 132), ring(radius, 5, 228, 312)]));
const SIGNS_OF = { videos: strip, videoLists: page, noPhotos: photos, podcasts, shuffleSongs: arrows, audiobooks: book, camera, radio: waves };
export const hasSign = (kind) => Boolean(SIGNS_OF[kind]);
export function drawSign({ shape }, kind, x, y, scale = 1) {
  const away = larger(SIGNS_OF[kind], scale);
  const [across, down] = [62 * scale, 60 * scale];
  shape([x - across, y - down, x + across, y + down].map(Math.round), (px, py) => away(px - x, py - y), shaded([y - 45 * scale, SIGN[0]], [y + 45 * scale, SIGN[1]]));
}

// A dark tile with the sign on it, and its reflection.
function drawTile({ plot }, sign) {
  const [left, top, size] = [201, 78, 78];
  const edge = rounded(0, 0, size, size, 5);
  const shade = shaded([0, [104, 106, 110]], [2, [62, 64, 67]], [size * 0.5, [34, 35, 37]], [size * 0.52, [14, 15, 16]], [size, [34, 35, 37]]);
  const cover = (away) => Math.min(Math.max(0.5 - away, 0), 1);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [u, v] = [x + 0.5, y + 0.5];
      const color = mix(shade(u, v), [232, 234, 238], cover(sign(u - size / 2, v - size / 2)));
      const inside = cover(edge(u, v));
      plot(left + x, top + y, color, inside);
      plot(left + x, top + 2 * size - y, color, inside * 0.4 * Math.max(1 - (size - y) / 42, 0));
    }
  }
}

const disc = (x, y, radius) => (px, py) => Math.hypot(px - x, py - y) - radius;
const around = (x, y) => (turns, long) => [x + long * Math.sin(turns * 2 * Math.PI), y - long * Math.cos(turns * 2 * Math.PI)];
function drawDial({ shape, text }, now) {
  const [x, y, radius] = [MIDDLE, 117, 48];
  const area = [x - radius - 7, y - radius - 6, x + radius + 7, y + radius + 10];
  shape(area, disc(x, y + 3, radius), BLACK, 0.4, 7);
  shape(area, disc(x, y, radius), shaded([y - radius, [246, 247, 249]], [y + radius, [150, 156, 166]]));
  shape(area, disc(x, y, radius - 4), shaded([y - radius, [232, 235, 240]], [y + radius, WHITE]));
  const at = around(x, y);
  for (let hour = 1; hour <= 12; hour++) {
    const [px, py] = at(hour / 12, radius - 12);
    text(hour, px - measure(hour, NUMERAL) / 2, Math.round(py + 3.5), [40, 42, 48], NUMERAL);
  }
  const [seconds, minutes] = [now.getSeconds() / 60, now.getMinutes() / 60];
  const hours = (now.getHours() + minutes) / 12;
  for (const [width, turns, long, color] of [[3.4, hours, 23, [20, 20, 24]], [2.4, minutes, 34, [20, 20, 24]], [1.1, seconds, 37, [214, 40, 30]]]) shape(area, stroke(width, [at(turns + 0.5, 7), at(turns, long)]), color);
}

// The day's page of a calendar.
function drawDay({ shape, text }, now) {
  const [x, y, wide, high] = [188, 79, 104, 90];
  const area = [x - 6, y - 4, x + wide + 6, y + high + 10];
  const sheet = rounded(x, y, wide, high, 5);
  shape(area, (px, py) => sheet(px, py - 3), BLACK, 0.45, 7);
  shape(area, sheet, shaded([y + 22, WHITE], [y + high - 26, [252, 252, 253]], [y + high, [214, 217, 224]]));
  shape(area, (px, py) => Math.max(sheet(px, py), py - y - 22), shaded([y, [232, 120, 108]], [y + 3, [214, 74, 62]], [y + 22, [176, 34, 28]]));
  const [month, day] = [dateText(now).slice(0, 3), String(now.getDate()).padStart(2, '0')];
  const large = { ...ROW, size: 50 };
  text(month, MIDDLE - measure(month, ROW) / 2, y + 17, WHITE, ROW);
  text(day, MIDDLE - measure(day, large) / 2, y + 73, [14, 14, 16], large);
}

// An address book.
function drawBook({ shape }) {
  const area = [192, 56, 292, 190];
  shape(area, polygon([[201, 68], [284, 74], [284, 182], [201, 182]]), BLACK, 0.45, 9);
  shape(area, polygon([[274, 65], [283, 66], [281, 178], [272, 180]]), shaded([64, [250, 250, 252]], [180, [188, 192, 202]]));
  for (const x of [276, 279]) shape(area, stroke(0.8, [[x, 67], [x - 2, 178]]), [150, 154, 164], 0.7);
  shape(area, polygon([[200, 63], [275, 65], [272, 180], [200, 175]]), (x, y) => mix([190, 142, 92], [128, 84, 44], (y - 63) / 117 + 0.04 * Math.sin(x * 2.1 + y * 0.7)));
  shape(area, polygon([[200, 63], [209, 63.3], [209, 175.8], [200, 175]]), (x) => mix([58, 54, 54], [16, 15, 16], Math.abs(x - 203) / 6));
  const edge = polygon([[220, 88], [259, 89], [258, 131], [220, 130]]);
  shape(area, (x, y) => Math.abs(edge(x, y)) - 0.5, [98, 62, 32], 0.7);
  for (const x of [232, 247]) {
    shape(area, disc(x, 103, 5), [84, 52, 28], 0.75);
    shape(area, (px, py) => Math.max(Math.hypot(px - x, (py - 118) * 0.9) - 8, py - 117), [84, 52, 28], 0.75);
  }
}

// An alarm clock with two bells. Its hands stand still, as on real ones.
function drawAlarm({ shape, text }) {
  const [x, y] = [MIDDLE, 126];
  const area = [x - 60, y - 70, x + 60, y + 66];
  const steel = shaded([y - 64, [250, 250, 252]], [y - 36, [150, 156, 168]]);
  shape(area, disc(x, y + 5, 51), BLACK, 0.45, 9);
  for (const side of [-1, 1]) {
    shape(area, stroke(5, [[x + side * 33, y + 42], [x + side * 38, y + 54]]), [170, 174, 184]);
    shape(area, stroke(4, [[x + side * 22, y - 46], [x + side * 28, y - 54]]), [120, 124, 134]);
    shape(area, tilted((px, py) => Math.max(Math.hypot(px, py * 1.15) - 19, py - 4), side * 34, x + side * 31, y - 46), steel);
  }
  shape(area, stroke(3, [[x, y - 50], [x, y - 58]]), [190, 194, 204]);
  shape(area, disc(x, y, 50), shaded([y - 50, [240, 118, 96]], [y - 20, [206, 48, 34]], [y + 50, [132, 18, 14]]));
  shape(area, disc(x, y, 41), shaded([y - 41, [62, 10, 10]], [y + 41, [118, 26, 20]]));
  shape(area, (px, py) => Math.max(disc(x, y, 40)(px, py), py - y + 6 - (px - x) * 0.18), WHITE, 0.09);
  const look = { ...SMALL, size: 13 };
  for (const [hour, dx, dy] of [[12, 0, -24], [3, 31, 5], [6, 0, 35], [9, -31, 5]]) text(hour, x + dx - measure(hour, look) / 2, y + dy, [232, 206, 200], look);
  const at = around(x, y);
  for (const [width, turns, long] of [[5, 0.118, 21], [4, 0.4, 24]]) shape(area, stroke(width, [at(turns + 0.5, 3), at(turns, long)]), [246, 240, 238]);
}

// Two red dice. Each face is given by its corners, and its spots by where they are between them.
const [NEAR, FAR_IN] = [0.24, 0.76];
const SPOTS = { 2: [[NEAR, NEAR], [FAR_IN, FAR_IN]], 3: [[FAR_IN, NEAR], [0.5, 0.5], [NEAR, FAR_IN]], 4: [[NEAR, NEAR], [FAR_IN, NEAR], [NEAR, FAR_IN], [FAR_IN, FAR_IN]] };
SPOTS[5] = [...SPOTS[4], [0.5, 0.5]];
SPOTS[6] = [...SPOTS[4], [NEAR, 0.5], [FAR_IN, 0.5]];
const DICE = [
  { shade: 0.78, spots: 5, corners: [[241, 92], [262, 98], [262, 148], [243, 138]] },
  { shade: 1.12, spots: 5, corners: [[241, 92], [274, 86], [304, 90], [262, 98]] },
  { shade: 1, spots: 3, corners: [[262, 98], [304, 90], [301, 137], [262, 148]] },
  { shade: 1.12, spots: 6, corners: [[172, 98], [197, 88], [241, 91], [225, 102]] },
  { shade: 0.74, spots: 6, corners: [[225, 102], [241, 91], [239, 146], [221, 169]] },
  { shade: 1, spots: 4, corners: [[172, 98], [225, 102], [221, 169], [176, 157]] },
];
function drawDice({ shape }) {
  const area = [160, 78, 316, 182];
  for (const [x, wide] of [[202, 44], [272, 36]]) shape(area, (px, py) => Math.hypot((px - x) * (12 / wide), py - (x < 240 ? 163 : 143)) - 12, BLACK, 0.4, 9);
  for (const { shade, spots, corners } of DICE) {
    const [a, b, c, d] = corners;
    const lit = shaded([86, [232, 52, 44]], [168, [170, 16, 14]]);
    shape(area, (x, y) => polygon(corners)(x, y) - 1, (x, y) => lit(x, y).map((part) => Math.min(part * shade, 255)));
    const at = (u, v) => [0, 1].map((i) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v);
    // A spot is as wide and as high as its face is squeezed.
    for (const [u, v] of SPOTS[spots]) {
      const [x, y] = at(u, v);
      const [p, q] = [at(u + 0.115, v), at(u, v + 0.115)].map((place) => [place[0] - x, place[1] - y]);
      const squeezed = p[0] * q[1] - p[1] * q[0];
      const size = Math.sqrt(Math.abs(squeezed));
      shape(area, (px, py) => (Math.hypot((px - x) * q[1] - (py - y) * q[0], (py - y) * p[0] - (px - x) * p[1]) / Math.abs(squeezed) - 1) * size, [248, 246, 246], 0.96);
    }
  }
}

// A notepad on its stand, with a pencil across it.
function drawPad({ shape }) {
  const area = [186, 60, 300, 186];
  shape(area, polygon([[212, 76], [276, 76], [292, 178], [196, 178]]), BLACK, 0.4, 9);
  shape(area, polygon([[270, 72], [276, 72], [290, 172], [280, 174]]), shaded([72, [206, 210, 220]], [174, [150, 156, 170]]));
  shape(area, polygon([[212, 72], [274, 72], [264, 174], [192, 174]]), shaded([72, [188, 140, 88]], [84, [214, 166, 112]], [174, [246, 216, 176]]));
  for (let x = 215; x < 274; x += 4.2) shape(area, stroke(1.5, [[x, 68], [x + 0.6, 75]]), [70, 74, 86]);
  const pencil = (from, to, width) => polygon([[from[0] + width, from[1]], [to[0] + width, to[1]], [to[0] - width, to[1]], [from[0] - width, from[1]]]);
  shape(area, stroke(11, [[239, 90], [213, 158]]), BLACK, 0.25, 6);
  shape(area, pencil([238, 84], [235, 92], 5), [232, 134, 142]);
  shape(area, pencil([235.4, 91], [233, 97], 5), [196, 200, 208]);
  shape(area, pencil([233, 97], [213, 148], 5), (x, y) => mix([252, 196, 70], [214, 112, 20], Math.min(Math.max((x - 228 + (y - 97) * 0.39) / 10, 0), 1)));
  shape(area, polygon([[218, 148], [206, 163], [208, 148]]), [240, 208, 166]);
  shape(area, polygon([[209, 158], [205.4, 164], [206.6, 157]]), [40, 40, 44]);
}

const centered = ({ text, fit }, words, y, style = ROW, color = WHITE) => {
  const fitted = fit(words, WIDTH - HALF - 12, style);
  text(fitted, MIDDLE - measure(fitted, style) / 2, y, color, style);
};
export const drawLogo = ({ enlarged }, middle, top, high) => {
  const scale = high / START_LOGO.length;
  enlarged(START_LOGO, middle - (START_LOGO[0].length * scale) / 2, top, scale, (x, y) => LOGO(x, (y * 70) / high));
};
export function drawBar({ shape }, x, y, wide, high) {
  const area = [x, y, x + wide, y + high];
  const outline = rounded(x, y, wide, high, 2);
  shape(area, outline, shaded([y, [44, 50, 62]], [y + high, [84, 94, 110]]));
  shape(area, (px, py) => Math.max(outline(px, py), px - x - wide * storage().part), shaded([y, [238, 240, 246]], [y + high, [158, 166, 186]]));
}

// These screens stand still for long and take many shapes to draw, so the last two are kept: while one turns into the other, both are asked for.
const kept = new Map();
export function once({ words }, about, paint) {
  const key = JSON.stringify(about);
  if (kept.has(key)) return words.set(kept.get(key));
  paint();
  if (kept.size > 1) kept.delete(kept.keys().next().value);
  kept.set(key, words.slice());
}

const isMoving = (kind) => kind === 'songs' || kind === 'photos';
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Whatever is beside the menu that is shown.
export function drawBeside(pen, ipod) {
  const side = sideOf(ipod);
  if (isMoving(side.kind)) return drawDrift(pen, side.kind, ipod.artSeconds);
  const now = ipod.now();
  const time = side.kind === 'clock' ? String(now) : side.kind === 'calendar' && [now.toDateString(), timeText(ipod, now)];
  once(pen, ['beside', side, side.kind === 'memory' && storage(), time], () => {
    pen.fill(HALF, 0, WIDTH - HALF, HEIGHT, (x, y) => backdrop((x - HALF) * 2, y));
    paintPanel(pen, ipod, side, now);
    drawSeam(pen);
  });
}
function paintPanel(pen, ipod, { kind, key, label, value }, now) {
  const say = (words) => centered(pen, words, 220);
  if (kind === 'setting') {
    centered(pen, label, 36, ROW, PALE);
    drawTile(pen, SIGNS[key] ?? FALLBACK);
    if (!value) return;
    const lines = [''];
    for (const word of value.split(' ')) if (measure(`${lines.at(-1)} ${word}`, TITLE) < 126) lines.push(`${lines.pop()} ${word}`.trim()); else lines.push(word);
    lines.forEach((words, i) => centered(pen, words, (lines.length > 1 ? 195 : 203) + i * 15, TITLE));
  } else if (kind === 'memory') {
    centered(pen, titleOf({ id: 'main' }), 38, ROW, PALE);
    drawLogo(pen, MIDDLE, 71, 74);
    drawBar(pen, 176, 172, 128, 12);
    centered(pen, `${storage().free} Free`, 213);
  } else if (kind === 'shuffleSongs') {
    centered(pen, titleOf({ id: 'main' }), 38, ROW, PALE);
    drawSign(pen, kind, 236, 119);
    centered(pen, `${songs.length} Songs`, 211);
  } else if (kind === 'clock') {
    pen.enlarged(WORLD, HALF, 43, 4.4, (x, y) => mix(backdrop(x * 2, y + 43), WHITE, 0.26));
    drawDial(pen, now);
    say(dateText(now).replace(',', ''));
  } else if (kind === 'calendar') {
    centered(pen, timeText(ipod, now), 40, ROW, PALE);
    drawDay(pen, now);
    say(WEEKDAYS[now.getDay()]);
  } else if (kind === 'contacts') {
    drawBook(pen);
    say('Contacts');
  } else if (kind === 'alarms') {
    drawAlarm(pen);
    if (value) say(value);
  } else if (kind === 'games') {
    drawDice(pen);
    say('1 Game');
  } else if (kind === 'notes') {
    drawPad(pen);
    say('Notes');
  } else {
    drawSign(pen, kind, 238, 108);
    centered(pen, `No ${label}`, 183);
  }
}
