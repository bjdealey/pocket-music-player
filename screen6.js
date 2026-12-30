// What the sixth and seventh generations' screens show: menus on its left half, tilted covers, Cover Flow, and gray-blue screens for messages.
// screen5.js draws the rest. Places and colors were measured in the screens of Apple's guide; see section 3 of docs/ipod-6g-spec.md.
import { coverOf } from './covers.js?v=0e409d6ae5';
import { BLACK, HEIGHT, WHITE, WIDTH, mix, polygon, rounded, shaded, star, stroke } from './drawing.js?v=0e409d6ae5';
import { IS_NANO_3, IS_NANO_5, IS_CURVED, IS_SEVENTH } from './generation.js?v=0e409d6ae5';
import { nowPlaying, rowsOf, songsWithCovers } from './ipod.js?v=0e409d6ae5';
import { LIGHT, measure } from './smooth.js?v=0e409d6ae5';

const BOLD = 2.4; // of the second set of letters
const styled = (size, weight = BOLD) => ({ size, weight, face: 'plain' });
export const TITLE = styled(IS_CURVED ? 15 : 14);
export const ROW = styled(IS_CURVED ? 18.4 : 17.3);
export const LINE = styled(16.2, LIGHT);
export const SMALL = styled(14, LIGHT);
export const BIG = styled(52);
const HEADING = styled(18.4);
const TIME = styled(13);
const DIM = [82, 82, 84];

export const BAR_HIGH = 20;
export const HALF = 160;
export const isHalf = ({ id }) => !IS_CURVED && ['main', 'music', 'videos', 'photos', 'extras', 'settings'].includes(id);

const ROW_BLUES = {
  7: [[0, [139, 195, 216]], [2, [64, 171, 224]], [8, [60, 163, 224]], [21, [25, 133, 210]], [22, [24, 100, 160]]],
  6: [[0, [145, 199, 235]], [1, [78, 155, 209]], [2, [64, 154, 217]], [20, [36, 105, 198]], [21, [44, 104, 182]], [22, [36, 77, 129]]],
};
export const rowBlue = (y) => shaded(...ROW_BLUES[IS_SEVENTH ? 7 : 6].map(([at, color]) => [y + at, color]));

// The bar along the top, whose signs keep their distance from its right end. "words" stand at the left.
export function drawTitle({ fill, shape, text, fit }, ipod, wide, words, drawLock) {
  fill(0, 0, wide, BAR_HIGH, shaded([0, [253, 253, 253]], [5, [233, 234, 236]], [9, [213, 216, 219]], [12, [194, 198, 202]], [17, [168, 169, 174]], [18, [130, 132, 137]], [19, [104, 108, 114]]));
  text(fit(words, wide - 70, TITLE), 7, 14, BLACK, TITLE);
  if (ipod.queue) {
    const x = wide - 45;
    const blue = shaded([4, [126, 208, 246]], [9, [52, 152, 222]], [14, [24, 104, 186]]);
    if (ipod.queue.playing) {
      const box = [x, 2, x + 13, 17];
      shape(box, polygon([[x + 0.5, 3.2], [x + 12, 9.3], [x + 0.5, 15.4]]), [36, 92, 140]);
      shape(box, polygon([[x + 1.4, 4.7], [x + 10, 9.3], [x + 1.4, 13.9]]), blue);
    } else for (const at of [x + 1, x + 6]) shape([at, 4, at + 4, 15], rounded(at, 4, 3.6, 10.5, 0.5), blue);
  }
  if (ipod.locked) drawLock(wide - 60, 3);
  const [x, y, across, high] = [wide - 29, 4, 19, 10];
  const isLow = ipod.battery.level < 0.15;
  shape([x + across, y + 2, x + across + 3, y + 8], rounded(x + across - 1, y + 3, 3, 4, 1), [84, 104, 76]);
  shape([x, y, x + across, y + high], rounded(x, y, across, high, 1), [84, 118, 66]);
  fill(x + 1, y + 1, across - 2, high - 2, [226, 230, 226]);
  fill(x + 1, y + 1, Math.max(Math.round(ipod.battery.level * (across - 2)), 1), high - 2, isLow ? shaded([y + 1, [250, 170, 150]], [y + 8, [190, 30, 20]]) : shaded([y + 1, [196, 238, 160]], [y + 4, [150, 220, 104]], [y + 5, [96, 188, 48]], [y + 8, [120, 204, 70]]));
}

// Stands in for a cover that is missing or still to come: a note on light gray.
const blanks = new Map();
function blank(size) {
  if (!blanks.has(size)) {
    const at = (x, y) => {
      const head = (cx, cy) => Math.hypot((x - cx) * 0.85, y - cy) - 0.075;
      const stems = Math.min(...[0.44, 0.7].map((left) => Math.max(Math.abs(x - left) - 0.018, Math.abs(y - 0.49) - 0.18)));
      const away = Math.min(head(0.37, 0.68), head(0.63, 0.66), stems, Math.max(Math.abs(x - 0.57) - 0.148, Math.abs(y - 0.33 + (x - 0.57) * 0.1) - 0.045));
      return mix(mix([238, 239, 241], [204, 206, 210], y), [158, 161, 167], Math.min(Math.max(0.5 - away * size, 0), 1));
    };
    blanks.set(size, Array.from({ length: size * size }, (_, i) => at(((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size)));
  }
  return blanks.get(size);
}
export const pictureOf = (song, size) => (song && coverOf(song, size)) || blank(size);

// A cover seen at a slant, with its reflection under it. "tops" and "highs" say where its left and right edges begin and how high they are.
const slanted = new WeakMap(); // each cover as it was last drawn, because one that stands still is asked for in every frame
function drawCover({ plot }, song, size, sides, tops, highs, reach = 50) {
  const pixels = pictureOf(song, size);
  const key = [sides, tops, highs].join();
  if (slanted.get(pixels)?.key !== key) {
    const dots = [];
    slant((...dot) => dots.push(dot), pixels, size, sides, tops, highs, reach);
    slanted.set(pixels, { key, dots });
  }
  for (const dot of slanted.get(pixels).dots) plot(...dot);
}
function slant(plot, pixels, size, [left, right], tops, highs, reach) {
  const last = size - 1;
  const from = (x, y) => pixels[Math.min(Math.max(y, 0), last) * size + Math.min(Math.max(x, 0), last)];
  const smooth = (x, y) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [a, b, c, d] = [from(i, j), from(i + 1, j), from(i, j + 1), from(i + 1, j + 1)];
    return [0, 1, 2].map((part) => (a[part] * (i + 1 - x) + b[part] * (x - i)) * (j + 1 - y) + (c[part] * (i + 1 - x) + d[part] * (x - i)) * (y - j));
  };
  // The nearer edge is the higher one, so what lies halfway across is not in the middle.
  const across = (x) => { const part = (x - left) / (right - left); return (part * highs[1]) / (highs[0] + (highs[1] - highs[0]) * part); };
  for (let x = Math.floor(left); x < right; x++) {
    const part = (x + 0.5 - left) / (right - left);
    const [top, high] = [tops, highs].map(([a, b]) => a + (b - a) * part);
    const side = Math.min(x + 1 - left, right - x, 1);
    const [start, end] = [across(Math.max(x, left)) * size, across(Math.min(x + 1, right)) * size];
    const tries = Math.max(Math.ceil(end - start), 1); // where it is squeezed, one pixel takes in several
    const color = (y) => {
      const sums = [0, 0, 0];
      for (let i = 0; i < tries; i++) smooth(start + ((i + 0.5) / tries) * (end - start) - 0.5, y * size - 0.5).forEach((value, at) => { sums[at] += value / tries; });
      return sums;
    };
    const bottom = top + high;
    for (let y = Math.floor(top); y < bottom + reach; y++) {
      const inside = Math.min(y + 1 - top, bottom - y, 1);
      if (inside > 0) plot(x, y, color((y + 0.5 - top) / high), inside * side);
      if (y + 1 > bottom) plot(x, y, color(1 - (y + 0.5 - bottom) / high), 0.45 * Math.max(1 - (y - bottom) / reach, 0) * Math.min(y + 1 - bottom, 1) * side);
    }
  }
}

const SHOWN_SECONDS = 9; // how long each picture beside the menus stays, and how long the next takes to come: estimated
const FADE_SECONDS = 1;
export const backdrop = (x, y) => mix(mix([136, 152, 168], [70, 79, 86], y / HEIGHT), [84, 95, 106], 0.35 * Math.abs(x / WIDTH - 0.5) * 2);

// The right half beside a menu: covers that drift past, or in Settings what the selected one is set to.
export function drawHalf(pen, ipod, screen) {
  const { fill, plot, text, fit } = pen;
  const plainly = () => fill(HALF, 0, WIDTH - HALF, HEIGHT, (x, y) => backdrop((x - HALF) * 2, y));
  if (screen.id === 'settings') {
    plainly();
    const row = rowsOf(ipod)[screen.selected];
    const value = row.value ?? ipod.settings[row.open?.setting];
    const words = [[row.open?.title ?? row.label, 112, SMALL], ...(value ? [[value, 136, ROW]] : [])];
    for (const [line, y, style] of words) {
      const fitted = fit(line, WIDTH - HALF - 12, style);
      text(fitted, HALF + (WIDTH - HALF - measure(fitted, style)) / 2, y, WHITE, style);
    }
  } else {
    const songs = songsWithCovers();
    const size = 264;
    const turn = Math.floor(ipod.artSeconds / SHOWN_SECONDS);
    const rest = ipod.artSeconds - turn * SHOWN_SECONDS;
    const show = (index, seconds, part) => {
      const pixels = songs.length && coverOf(songs[index % songs.length], size);
      if (!pixels) return part === 1 && plainly();
      // It moves by whole pixels, one way and then the other.
      const along = seconds / (SHOWN_SECONDS + FADE_SECONDS);
      const [left, top] = [Math.round((size - WIDTH + HALF) * (index % 2 ? along : 1 - along)), Math.round((size - HEIGHT) * along)];
      for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH - HALF; x++) plot(HALF + x, y, pixels[(y + top) * size + x + left], part);
    };
    const isFading = turn > 0 && rest < FADE_SECONDS;
    if (isFading) show(turn - 1, rest + SHOWN_SECONDS, 1);
    show(turn, rest, isFading ? rest / FADE_SECONDS : 1);
  }
  drawSeam(pen);
}
// The menu's shadow on the right half.
export function drawSeam({ fill }) {
  for (let x = 0; x < 6; x++) fill(HALF + x, 0, 1, HEIGHT, BLACK, 0.4 * (1 - x / 6) ** 2);
}

// A bar for the song's place or the volume, with a faint reflection.
const BAR = { x: 58, y: 206, wide: 204, high: 14 };
const FILLED = shaded([206, [153, 176, 220]], [208, [115, 163, 229]], [211, [119, 166, 244]], [213, [77, 158, 240]], [216, [66, 184, 255]], [219, [84, 180, 214]], [220, [156, 216, 240]], [229, [250, 252, 255]]);
const EMPTY = shaded([206, [233, 233, 233]], [207, [252, 252, 252]], [212, [238, 238, 238]], [214, [228, 228, 228]], [218, [239, 239, 239]], [219, [206, 206, 206]], [220, [240, 240, 240]], [222, WHITE]);
export function drawProgress({ fill, shape }, part, scrubbing, { x, y, wide, high } = BAR) {
  const [filled, empty] = [FILLED, EMPTY].map((color) => (px, py) => color(px, py - y + BAR.y));
  const done = Math.round(Math.min(Math.max(part, 0), 1) * wide);
  if (scrubbing) {
    fill(x, y, wide, high + 9, empty);
    const at = Math.min(Math.max(x + done, x + 8), x + wide - 8);
    return shape([at - 9, y - 2, at + 10, y + high + 2], polygon([[at, y - 1.5], [at + 8.5, y + 7], [at, y + 15.5], [at - 8.5, y + 7]]), shaded([y, [126, 190, 248]], [y + high, [36, 104, 214]]));
  }
  fill(x + done, y, wide - done, high + 9, empty);
  fill(x, y, done, high + 9, filled);
}

// Shuffle and repeat, side by side at the top right.
function drawSigns({ shape, text }, { shuffle, repeat }) {
  if (shuffle !== 'Off') {
    const [x, box] = [repeat === 'Off' ? 291 : 267, [repeat === 'Off' ? 289 : 265, 22, 313, 40]];
    shape(box, stroke(2.3, [[x + 1, 26.8], [x + 4.6, 26.8], [x + 11.4, 34], [x + 14.5, 34]], [[x + 1, 34], [x + 4.6, 34], [x + 11.4, 26.8], [x + 14.5, 26.8]]), DIM);
    for (const y of [26.8, 34]) shape(box, polygon([[x + 14.4, y - 3.5], [x + 20, y], [x + 14.4, y + 3.5]]), DIM);
  }
  if (repeat === 'Off') return;
  const box = [290, 20, 314, 42];
  shape(box, stroke(2.5, [[293.7, 31.5], [293.7, 29], [295.8, 27], [305, 27]], [[309.3, 30], [309.3, 32.2], [307.2, 34.4], [298, 34.4]]), DIM);
  shape(box, polygon([[304.4, 23.2], [309.4, 27], [304.4, 30.8]]), DIM);
  shape(box, polygon([[298.6, 30.6], [298.6, 38.2], [293.6, 34.4]]), DIM);
  if (repeat === 'One') text('1', 299, 35, [36, 100, 212], TIME);
}

// "scrolling" draws a line that moves when it is too long.
export function drawNowPlaying(pen, ipod, clock, scrolling) {
  const { text, shape } = pen;
  const { queue } = ipod;
  const song = nowPlaying(ipod);
  drawCover(pen, song, 144, [10, 147], [33.7, 43.6], [142.6, 124.6]);
  const area = { x: 159, wide: 153 };
  [[song.title, 72, ROW, BLACK], [song.artist, 90, TITLE, DIM], [song.album, 108, TITLE, DIM]].forEach(([line, y, style, color]) => line && scrolling(line, y, area, style, color));
  const stars = ipod.ratings.get(song) ?? 0;
  for (let i = 0; i < stars; i++) shape([158 + Math.floor(i * 12.6), 115, 172 + Math.floor(i * 12.6), 129], star(164.7 + i * 12.6, 122.2, 5.6), DIM);
  text(`${queue.index + 1} of ${queue.list.length}`, 159, 143, BLACK, TITLE);
  drawSigns(pen, ipod.settings);

  if (ipod.volumeBar) {
    // A loudspeaker at each end, the right one with sound coming out of it.
    for (const [x, waves] of [[38, 0], [272, 2]]) {
      const box = [x - 1, 203, x + 20, 224];
      shape(box, polygon([[x, 210.5], [x + 3, 210.5], [x + 3, 216], [x, 216]]), DIM);
      shape(box, polygon([[x + 2.5, 210.5], [x + 8, 206], [x + 8, 220.5], [x + 2.5, 216]]), DIM);
      for (let i = 1; i <= waves; i++) shape(box, (px, py) => Math.max(Math.abs(Math.hypot(px - x - 6, py - 213.2) - 2 - i * 3.6) - 0.8, Math.abs(py - 213.2) - (px - x - 6)), DIM);
    }
    return drawProgress(pen, ipod.volume / 100);
  }
  if (queue.rating) {
    for (let i = 0; i < 5; i++) {
      const x = 90 + i * 30;
      if (i < stars) shape([x, 201, x + 23, 224], star(x + 11.5, 213, 11), shaded([202, [100, 160, 234]], [223, [36, 100, 212]]));
      else shape([x + 6, 209, x + 17, 220], (px, py) => Math.hypot(px - x - 11, py - 214) - 3, [140, 144, 150]);
    }
    return;
  }
  if (queue.shuffling || queue.genius) {
    // The guide names these steps but does not show them.
    const choices = queue.genius ? ['Genius', 'Start'] : ['Off', 'Songs', 'Albums'];
    choices.forEach((choice, i) => {
      const x = 160 - choices.length * 35 + 3 + i * 70;
      const isChosen = choice === (queue.genius ? 'Genius' : ipod.settings.shuffle);
      if (isChosen) shape([x, 202, x + 64, 224], rounded(x, 202, 64, 21, 10), rowBlue(202));
      text(choice, x + (64 - measure(choice, TITLE)) / 2, 217, isChosen ? WHITE : DIM, TITLE);
    });
    return;
  }
  drawProgress(pen, queue.seconds / song.seconds, queue.scrubbing);
  const left = `-${clock(song.seconds - Math.floor(queue.seconds))}`;
  const gone = clock(queue.seconds);
  text(gone, 48 - measure(gone, TIME), 218, BLACK, TIME);
  text(left, 303 - measure(left, TIME), 218, BLACK, TIME);
}

// The front cover; how high the near edge of the others is, and the far one as a part of that, and how wide they look; how far the first of
// them and the next ones are, and how much higher they stand; and the two lines.
const FLOW_X = IS_NANO_5 ? HEIGHT / 2 : HALF; // the fifth nano's screen is longer
const FLOW_SEEN = IS_NANO_5 ? 5 : 4; // albums to each side
const FLOW = IS_CURVED ? { size: 128, top: 42, side: 132, far: 0.86, beside: 40, first: 84, next: 28, lift: -1, name: 206, artist: 224 } : { size: 124, top: 34, side: 100, far: 0.76, beside: 44, first: 88, next: 30, lift: 6, name: 212, artist: 230 };
// Albums side by side, the one in the middle facing you. "at" is where the row has glided to.
export function drawFlow(pen, ipod, { at }, hidden) {
  const rows = rowsOf(ipod, { id: 'coverFlow' });
  const middle = Math.round(at);
  const near = [];
  for (let i = Math.max(middle - FLOW_SEEN, 0); i <= Math.min(middle + FLOW_SEEN, rows.length - 1); i++) near.push(i);
  near.sort((a, b) => Math.abs(b - at) - Math.abs(a - at));
  for (const i of near) {
    if (hidden && i === middle) continue;
    const off = i - at;
    const turned = Math.min(Math.abs(off), 1);
    const x = FLOW_X + Math.sign(off) * (turned * FLOW.first + Math.max(Math.abs(off) - 1, 0) * FLOW.next);
    const wide = FLOW.size + (FLOW.beside - FLOW.size) * turned;
    const [far, close] = [FLOW.far, 1].map((part) => FLOW.size + (FLOW.side * part - FLOW.size) * turned);
    const highs = off < 0 ? [close, far] : [far, close];
    const base = FLOW.top + FLOW.size;
    // The outer edge is nearer, so it reaches lower too.
    const drop = (high) => base - (close - high) / 2 - FLOW.lift * turned;
    drawCover(pen, rows[i].play[0], FLOW.size, [x - wide / 2, x + wide / 2], highs.map((high) => drop(high) - high), highs, 44);
  }
  const row = rows[middle];
  if (!row || hidden) return;
  pen.centered(row.label, FLOW.name, ROW);
  pen.centered(row.play[0].artist, FLOW.artist, IS_CURVED ? LINE : TITLE, 288, IS_CURVED ? BLACK : DIM);
}

const CARD = { x: FLOW_X - 120, y: 28, wide: 240, head: 34, row: IS_NANO_3 || IS_CURVED ? 18 : 20 };
// The back of an album in Cover Flow: its songs. It turns round while "turned" goes from 0 to 1.
export function drawCard(pen, ipod, screen, visible) {
  const { shape, fill, text, fit } = pen;
  const rows = rowsOf(ipod, screen);
  const at = ipod.stack.at(-2)?.selected ?? 0;
  drawFlow(pen, ipod, { at }, true);
  const open = Math.abs(Math.cos(screen.turned * Math.PI));
  if (screen.turned < 0.5) {
    const half = (FLOW.size / 2) * open;
    if (half > 0.5) drawCover(pen, rows[0]?.start.song, FLOW.size, [FLOW_X - half, FLOW_X + half], [FLOW.top, FLOW.top], [FLOW.size, FLOW.size], 44);
    return;
  }
  const [wide, high] = [CARD.wide * open, CARD.head + visible * CARD.row + 4];
  const x = FLOW_X - wide / 2;
  const box = [Math.floor(x) - 6, CARD.y - 4, Math.ceil(x + wide) + 6, CARD.y + high + 9];
  shape(box, rounded(x, CARD.y + 3, wide, high, 2), BLACK, 0.4, 7);
  shape(box, rounded(x, CARD.y, wide, high, 1), WHITE);
  fill(Math.round(x), CARD.y, Math.round(wide), CARD.head, shaded([CARD.y, [112, 128, 146]], [CARD.y + CARD.head, [66, 76, 88]]));
  if (screen.turned < 1) return;
  text(fit(screen.card, CARD.wide - 16, TITLE), CARD.x + 8, CARD.y + 14, WHITE, TITLE);
  text(fit(rows[0]?.start.song.artist ?? '', CARD.wide - 16, SMALL), CARD.x + 8, CARD.y + 28, [220, 226, 232], SMALL);
  rows.slice(screen.top, screen.top + visible).forEach((row, i) => {
    const y = CARD.y + CARD.head + 2 + i * CARD.row;
    const isSelected = screen.top + i === screen.selected;
    if (isSelected) fill(CARD.x, y, CARD.wide, CARD.row, shaded([y, [78, 155, 209]], [y + CARD.row - 1, [36, 105, 198]]));
    if (isSelected && Math.floor(ipod.flash * 8) % 2) return;
    text(fit(row.label, CARD.wide - 16, TITLE), CARD.x + 8, y + CARD.row - 5, isSelected ? WHITE : BLACK, TITLE);
  });
}

export const DARK_BAR = 22;
// The bar over gray-blue screens. With an iPod, it shows its signs too, in white.
export function drawDarkBar({ fill, shape, text }, name, ipod) {
  fill(0, 0, WIDTH, DARK_BAR, shaded([0, [54, 58, 61]], [11, [34, 38, 41]], [12, [24, 27, 30]], [21, [18, 20, 22]]));
  const light = [206, 208, 210];
  text(name, (WIDTH - measure(name, TITLE)) / 2, 15, light, TITLE);
  if (!ipod) return;
  if (ipod.queue?.playing) shape([272, 4, 284, 18], polygon([[273, 5], [283, 11], [273, 17]]), light);
  else if (ipod.queue) for (const x of [273, 279]) fill(x, 6, 3, 10, light);
  const outline = rounded(291, 6, 20, 10, 1.5);
  shape([290, 5, 312, 17], (x, y) => Math.abs(outline(x, y) + 0.7) - 0.7, light);
  fill(311, 9, 2, 4, light);
  fill(293, 8, Math.max(Math.round(ipod.battery.level * 16), 1), 6, light);
}

// While the computer fills it: two arrows chasing each other on a golden disc.
export function drawMessage(pen, name, { heading, text: words }) {
  const { fill, shape, centered } = pen;
  fill(0, DARK_BAR, WIDTH, HEIGHT - DARK_BAR, backdrop);
  drawDarkBar(pen, name);
  const [x, y] = [160, 100];
  const box = [x - 56, y - 54, x + 56, y + 60];
  const disc = (px, py) => Math.hypot(px - x, py - y) - 47.5;
  shape(box, (px, py) => disc(px, py - 3), BLACK, 0.4, 8);
  // The light from above ends in a curve across the disc.
  const gold = shaded([y - 47, [255, 240, 186]], [y, [240, 178, 28]], [y + 18, [216, 138, 4]], [y + 47, [166, 84, 18]]);
  shape(box, disc, (px, py) => (py < y + 1 - (px - x) * 0.32 + ((px - x) / 47) ** 2 * 6 ? mix(gold(px, py), WHITE, 0.24) : gold(px, py)));
  for (const way of [1, -1]) {
    const arrow = (px, py) => {
      const [dx, dy] = [(px - x) * way, (py - y) * way];
      const arc = Math.max(Math.abs(Math.hypot(dx, dy) - 24.5) - 3.7, dy + 2.4, dx > 8 ? dy + 9 : -99);
      return Math.min(arc, polygon([[28.4, -20.6], [28.4, -4.8], [12.6, -4.8]])(dx, dy));
    };
    shape(box, arrow, [12, 10, 6]);
  }
  centered(heading, 188, HEADING, 300, WHITE);
  centered(words, 205, styled(15.1, LIGHT), 300, WHITE);
}
