// What only the third nano's screens show, for the sixth generation's software on it: panels beside the menus, and About on three pages.
// Places were measured in photos of real ones; see section 3 of docs/ipod-nano-3-spec.md.
import { START_LOGO } from './brands.js?v=765aa2e26e';
import { BLACK, HEIGHT, WHITE, WIDTH, mix, polygon, rounded, shaded, stroke } from './drawing.js?v=765aa2e26e';
import { DARK_BAR, HALF, ROW, SMALL, TITLE, backdrop, besideOf, drawDarkBar, drawSeam } from './screen6.js?v=765aa2e26e';
import { current, dateText, rowsOf, storage } from './ipod.js?v=765aa2e26e';
import { measure } from './smooth.js?v=765aa2e26e';

const MIDDLE = 240; // of the right half
const PALE = [214, 220, 230];
const LOGO = shaded([0, [212, 220, 234]], [70, [140, 156, 186]]);
const NUMERAL = { ...SMALL, size: 9.5 };

// The land behind the clock, from 180 degrees west, each sign 9 degrees across and 8 down.
const WORLD = [
  '..........###.#####.........#..###......',
  '.##..########.####......##..##########.#',
  '.##############.##..#..################.',
  '...#..#########....#...###############..',
  '......########.....#..#################.',
  '.......######......##.###############.#.',
  '.......######.......#...############.#..',
  '........##.##......#####.###.######.....',
  '.........#........#######.##..#.##.#....',
  '...........##.....########....#..#.#....',
  '...........####.....#####........#.##...',
  '...........#####....####..........#..##.',
  '...........#####....####.#..........##..',
  '............###......##..#.........####.',
  '............##.......##............####.',
  '............##.......................#.#',
  '............#.........................#.',
];

const ring = (radius, width, from = 0, to = 360) => stroke(width, Array.from({ length: 25 }, (_, i) => {
  const angle = ((from + ((to - from) * i) / 24) * Math.PI) / 180;
  return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}));
const dot = (x, y, radius) => (px, py) => Math.hypot(px - x, py - y) - radius;
const all = (...shapes) => (x, y) => Math.min(...shapes.map((away) => away(x, y)));
const line = (width, ...points) => stroke(width, points);
const lines = all(...[-12, 0, 12].flatMap((y) => [dot(-17, y, 2.6), line(5, [-8, y], [18, y])]));
const speaker = all(polygon([[-19, -6], [-12, -6], [-12, 6], [-19, 6]]), polygon([[-13, -6], [-2, -16], [-2, 16], [-13, 6]]));
const sun = all(dot(0, 0, 8), ...Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4).map((turn) => line(4, [13 * Math.sin(turn), 13 * Math.cos(turn)], [19 * Math.sin(turn), 19 * Math.cos(turn)])));
// One sign for each setting. The one of Reset Settings is seen in a photo; the others are estimated.
const SIGNS = {
  about: all(ring(20, 3.5), dot(0, -10, 3.2), line(5.5, [0, -2], [0, 11])),
  shuffle: all(line(5, [-19, -9], [-9, -9], [6, 9], [11, 9]), line(5, [-19, 9], [-9, 9], [6, -9], [11, -9]), ...[-9, 9].map((y) => polygon([[10, y - 8], [21, y], [10, y + 8]]))),
  repeat: all(line(5, [-17, 2], [-17, -4], [-12, -9], [8, -9]), line(5, [17, -2], [17, 4], [12, 9], [-8, 9]), polygon([[7, -17], [18, -9], [7, -1]]), polygon([[-7, 1], [-7, 17], [-18, 9]])),
  mainMenu: lines, musicMenu: lines, sortBy: lines,
  volumeLimit: all(speaker, ring(9, 4, 40, 140), ring(18, 4, 45, 135)),
  backlight: sun, brightness: sun,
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

// A dark tile with the sign on it, and its reflection.
function drawTile({ plot }, sign) {
  const [left, top, size] = [202, 82, 78];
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

function drawDial({ shape, text }, x, y, radius, now) {
  const box = [x - radius - 7, y - radius - 6, x + radius + 7, y + radius + 10].map(Math.round);
  const disc = (size) => (px, py) => Math.hypot(px - x, py - y) - size;
  shape(box, (px, py) => disc(radius)(px, py - 3), BLACK, 0.4, 7);
  shape(box, disc(radius), shaded([y - radius, [246, 247, 249]], [y + radius, [150, 156, 166]]));
  shape(box, disc(radius - 4), shaded([y - radius, [232, 235, 240]], [y + radius, WHITE]));
  const at = (turns, length) => [x + length * Math.sin(turns * 2 * Math.PI), y - length * Math.cos(turns * 2 * Math.PI)];
  for (let hour = 1; hour <= 12; hour++) {
    const [px, py] = at(hour / 12, radius - 12);
    text(hour, px - measure(hour, NUMERAL) / 2, Math.round(py + 3.5), [40, 42, 48], NUMERAL);
  }
  const [seconds, minutes] = [now.getSeconds() / 60, now.getMinutes() / 60];
  const hours = (now.getHours() + minutes) / 12;
  for (const [width, turns, long, color] of [[3.4, hours, 23, [20, 20, 24]], [2.4, minutes, 34, [20, 20, 24]], [1.1, seconds, 37, [214, 40, 30]]]) shape(box, stroke(width, [at(turns + 0.5, 7), at(turns, long)]), color);
}

const centered = ({ text, fit }, words, y, style) => {
  const fitted = fit(words, WIDTH - HALF - 12, style);
  text(fitted, MIDDLE - measure(fitted, style) / 2, y, WHITE, style);
};
const drawLogo = ({ enlarged }, middle, top, high) => {
  const scale = high / START_LOGO.length;
  enlarged(START_LOGO, middle - (START_LOGO[0].length * scale) / 2, top, scale, (x, y) => LOGO(x, (y * 70) / high));
};
function drawBar({ shape }, x, y, wide, high) {
  const box = [x, y, x + wide, y + high];
  const outline = rounded(x, y, wide, high, 2);
  shape(box, outline, shaded([y, [44, 50, 62]], [y + high, [84, 94, 110]]));
  shape(box, (px, py) => Math.max(outline(px, py), px - x - wide * storage().part), shaded([y, [238, 240, 246]], [y + high, [158, 166, 186]]));
}

// These screens stand still for long and take many shapes to draw, so the last one is kept for the next frames.
let kept = {};
export function once({ words }, about, paint) {
  const key = JSON.stringify(about);
  if (kept.key === key) return words.set(kept.words);
  paint();
  kept = { key, words: words.slice() };
}

// The right half where it is not covers: true if this drew it.
export function drawPanel(pen, ipod, screen) {
  const row = besideOf(ipod, screen);
  const shown = screen.id === 'main' ? row.open?.id : screen.id;
  if (!['settings', 'extras'].includes(shown)) return false;
  const key = row.cycle ?? row.open?.setting ?? row.open?.id;
  const value = row.value ?? ipod.settings[key] ?? (key === 'reset' ? 'Reset All Settings' : undefined);
  const now = ipod.now();
  once(pen, [screen.id, shown, row.label, value, storage(), shown === 'extras' && String(now)], () => paintPanel(pen, screen, shown, { label: row.label, key, value }, now));
  return true;
}
function paintPanel(pen, screen, shown, { label, key, value }, now) {
  pen.fill(HALF, 0, WIDTH - HALF, HEIGHT, (x, y) => backdrop((x - HALF) * 2, y));
  if (shown === 'extras') {
    pen.enlarged(WORLD, HALF + 2, 42, 3.9, (x, y) => mix(backdrop(x * 2, y + 42), WHITE, 0.3));
    drawDial(pen, MIDDLE, 117, 49, now);
    centered(pen, dateText(now).replace(',', ''), 218, ROW);
  } else if (screen.id === 'main') {
    centered(pen, screen.title, 34, ROW);
    drawLogo(pen, MIDDLE, 74, 70);
    drawBar(pen, 180, 173, 119, 11);
    centered(pen, `${storage().free} Free`, 210, ROW);
  } else {
    centered(pen, label, 34, ROW);
    drawTile(pen, SIGNS[key] ?? FALLBACK);
    if (value) centered(pen, value, 216, ROW);
  }
  drawSeam(pen);
}

// About: what is used and what is free, and under it one of three pages.
export function drawAbout(pen, ipod) {
  const { page = 0 } = current(ipod);
  const rows = rowsOf(ipod);
  once(pen, ['about', page, rows, storage(), ipod.battery.level, ipod.queue?.playing], () => paintAbout(pen, ipod, page, rows));
}
function paintAbout(pen, ipod, page, [name, ...rows]) {
  const { fill, shape, text } = pen;
  fill(0, DARK_BAR, WIDTH, HEIGHT - DARK_BAR, backdrop);
  fill(0, 51, WIDTH, 52, BLACK, 0.12);
  drawDarkBar(pen, name.label, ipod);
  drawLogo(pen, 160, 43, 60);
  const { used, free } = storage();
  for (const [words, x] of [[`${used} Used`, 68], [`${free} Free`, 250]]) text(words, x - measure(words, TITLE) / 2, 82, WHITE, TITLE);
  if (page === 0) {
    drawBar(pen, 22, 146, 276, 16);
    for (const [words, x] of [[rows[0].value, 22], [rows[1].value, 298 - measure(rows[1].value, TITLE)]]) text(words, x, 184, PALE, TITLE);
  } else {
    rows.forEach(({ label, value }, i) => {
      const [x, right] = page === 2 ? [20, null] : i < 3 ? [22, 153] : [176, 305];
      const y = 162 + (i % 3) * 17;
      text(label, x, y, WHITE, TITLE);
      text(value, right ? right - measure(value, TITLE) : 190, y, WHITE, TITLE);
    });
  }
  [147, 160, 173].forEach((x, i) => shape([x - 4, 213, x + 4, 221], (px, py) => Math.hypot(px - x, py - 217) - 2.5, i === page ? WHITE : [40, 48, 60]));
}
