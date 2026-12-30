// What the sixth and seventh generations' screens show: menus on its left half, tilted covers, Cover Flow, and gray-blue screens for messages.
// screen5.js draws the rest. Places and colors were measured in the screens of Apple's guide; see section 3 of docs/ipod-6g-spec.md.
import { coverOf } from './covers.js?v=765aa2e26e';
import { BLACK, HEIGHT, WHITE, WIDTH, mix, penFor, polygon, rounded, shaded, star, stroke } from './drawing.js?v=765aa2e26e';
import { IS_NANO_3, IS_NANO_5, IS_CURVED, IS_SEVENTH } from './generation.js?v=765aa2e26e';
import { current, nowPlaying, rowsOf, rowsShown, songsWithCovers } from './ipod.js?v=765aa2e26e';
import { DOORS } from './slide.js?v=765aa2e26e';
import { LIGHT, measure } from './smooth.js?v=765aa2e26e';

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
// The row that what is beside the menu belongs to, which waits until the wheel rests.
export const besideOf = (ipod, screen) => {
  const rows = rowsOf(ipod, screen);
  return rows[(ipod.animated && screen.side?.at) ?? screen.selected] ?? rows[screen.selected];
};
// Whether that is covers, and not a panel of its own.
export const hasCovers = (ipod) => {
  const screen = current(ipod);
  const shown = IS_NANO_3 && screen.id === 'main' ? besideOf(ipod, screen).open?.id : screen.id;
  return shown !== 'settings' && !(IS_NANO_3 && shown === 'extras');
};
export const isHalf = ({ id }) => !IS_CURVED && ['main', 'music', 'videos', 'photos', 'extras', 'settings'].includes(id);

const ROW_BLUES = {
  7: [[0, [139, 195, 216]], [2, [64, 171, 224]], [8, [60, 163, 224]], [21, [25, 133, 210]], [22, [24, 100, 160]]],
  6: [[0, [145, 199, 235]], [1, [78, 155, 209]], [2, [64, 154, 217]], [20, [36, 105, 198]], [21, [44, 104, 182]], [22, [36, 77, 129]]],
};
export const rowBlue = (y) => shaded(...ROW_BLUES[IS_SEVENTH ? 7 : 6].map(([at, color]) => [y + at, color]));
// The fourth and the fifth nano's.
export const curvedBlue = (y, high = 30) => shaded([y, [158, 192, 217]], [y + 1, [107, 161, 199]], [y + 2, [81, 154, 207]], [y + 3, [76, 158, 218]], [y + high - 3, [50, 107, 197]], [y + high - 2, [30, 95, 177]], [y + high - 1, [72, 122, 181]]);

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

// Stands in for a cover that is missing or still to come: a white note on blue-gray, or on dark gray from the fourth nano on.
const blanks = new Map();
const [BLANK, NOTE] = IS_CURVED ? [[[74, 75, 79], [40, 43, 47]], [[214, 218, 221], [160, 174, 190]]] : [[[152, 182, 198], [82, 118, 140]], [WHITE, [232, 240, 244]]];
function blank(size) {
  if (!blanks.has(size)) {
    const head = (x, y, cx, cy) => (Math.hypot(x - cx, (y - cy) * 1.25) - 0.095) / 1.1;
    const stem = (x, y, left, top, bottom) => Math.max(left - x, x - left - 0.042, top - y, y - bottom);
    const beam = (x, y) => Math.max(0.36 - x, x - 0.742, 0.236 - (x - 0.36) * 0.13 - y, y - 0.41 + (x - 0.36) * 0.12);
    const note = (x, y) => Math.min(head(x, y, 0.297, 0.74), head(x, y, 0.647, 0.685), stem(x, y, 0.36, 0.24, 0.74), stem(x, y, 0.7, 0.2, 0.685), beam(x, y));
    const at = (x, y) => {
      const shade = Math.min(Math.max(0.5 - note(x - 0.008, y - 0.016) / 0.03, 0), 1) * 0.3;
      return mix(mix(mix(...BLANK, y), BLACK, shade), mix(...NOTE, y), Math.min(Math.max(0.5 - note(x, y) * size, 0), 1));
    };
    blanks.set(size, Array.from({ length: size * size }, (_, i) => at(((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size)));
  }
  return blanks.get(size);
}
export const pictureOf = (song, size) => (song && coverOf(song, size)) || blank(size);

// A picture seen at a slant, with its reflection under it. "sides" is where its left and right edges are, "tops" and "highs" where each
// begins and how high it is. The reflection starts with "part" of the picture's strength and fades over "reach" times its height, or over
// 50 pixels.
const slanted = new WeakMap(); // each picture as it was last drawn, because one that stands still is asked for in every frame
function drawSlanted({ plot }, pixels, wide, { sides, tops, highs, part = 0.45, reach }) {
  const key = [sides, tops, highs].join();
  const last = slanted.get(pixels);
  if (last?.key === key && last.dots) return last.dots.forEach((dot) => plot(...dot));
  const dots = last?.key === key ? [] : undefined; // kept from the second time on
  slanted.set(pixels, { key, dots });
  slant(dots ? (...dot) => { dots.push(dot); plot(...dot); } : plot, pixels, wide, sides, tops, highs, part, reach);
}
function slant(plot, pixels, wide, [left, right], tops, highs, strength, reaching) {
  const deep = pixels.length / wide;
  // The nearer edge is the higher one, so what lies halfway across is not in the middle.
  const across = (x) => { const part = (x - left) / (right - left); return (part * highs[1]) / (highs[0] + (highs[1] - highs[0]) * part); };
  const inside = (value, most) => Math.min(Math.max(value, 0), most);
  for (let x = Math.max(Math.floor(left), 0); x < Math.min(right, Math.max(WIDTH, HEIGHT)); x++) {
    const part = (x + 0.5 - left) / (right - left);
    const top = tops[0] + (tops[1] - tops[0]) * part;
    const high = highs[0] + (highs[1] - highs[0]) * part;
    const side = Math.min(x + 1 - left, right - x, 1);
    const [start, end] = [across(Math.max(x, left)) * wide, across(Math.min(x + 1, right)) * wide];
    const tries = Math.max(Math.ceil(end - start), 1); // where it is squeezed, one pixel takes in several
    const color = (v) => {
      const [y, sums] = [v * deep - 0.5, [0, 0, 0]];
      const j = Math.floor(y);
      const [upper, lower, down] = [inside(j, deep - 1) * wide, inside(j + 1, deep - 1) * wide, y - j];
      for (let i = 0; i < tries; i++) {
        const u = start + ((i + 0.5) / tries) * (end - start) - 0.5;
        const [from, along] = [Math.floor(u), u - Math.floor(u)];
        const [a, b] = [inside(from, wide - 1), inside(from + 1, wide - 1)];
        const [p, q, r, t] = [pixels[upper + a], pixels[upper + b], pixels[lower + a], pixels[lower + b]];
        for (let k = 0; k < 3; k++) sums[k] += ((p[k] * (1 - along) + q[k] * along) * (1 - down) + (r[k] * (1 - along) + t[k] * along) * down) / tries;
      }
      return sums;
    };
    const bottom = top + high;
    const reach = reaching === undefined ? 50 : high * reaching;
    // The bar along the top stays in front.
    for (let y = Math.max(Math.floor(top), BAR_HIGH); y < Math.min(bottom + reach, HEIGHT); y++) {
      const covered = Math.min(y + 1 - top, bottom - y, 1);
      // It hides what is behind it, as if it were painted on white.
      if (strength && y + 1 > bottom) plot(x, y, mix(WHITE, color(1 - (y + 0.5 - bottom) / high), strength * Math.max(1 - (y - bottom) / reach, 0)), Math.min(y + 1 - bottom, 1) * side);
      if (covered > 0) plot(x, y, color((y + 0.5 - top) / high), covered * side);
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
    const row = besideOf(ipod, screen);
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

const SONG_COVER = { sides: [10, 147], tops: [33.7, 43.6], highs: [142.6, 124.6] };
// "scrolling" draws a line that moves when it is too long.
export function drawNowPlaying(pen, ipod, clock, scrolling) {
  const { text, shape } = pen;
  const { queue } = ipod;
  const song = nowPlaying(ipod);
  drawSlanted(pen, pictureOf(song, 144), 144, SONG_COVER);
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

// Cover Flow, measured in films of real ones; see section 3 of docs/ipod-6g-spec.md. It is one scene in space, seen from FAR away with
// the horizon halfway down: the chosen cover stands there as large as it is, and the others stand edge on beside it, a little further back.
const FLOW_X = IS_NANO_5 ? HEIGHT / 2 : HALF; // the fifth nano's screen is longer
const FLOW_Y = 120;
const FAR = 160;
const FLOW = { size: 128, top: -80, first: 102, next: 27.5, back: 61, seen: IS_NANO_5 ? 5 : 4, name: 204, artist: 222 };
const MIRROR = IS_NANO_5 ? { part: 0.35, reach: 0.45 } : { part: 0.33, reach: 0.33 };
const FLOW_NAME = styled(18.4);
const FLOW_ARTIST = IS_CURVED ? styled(13.5, IS_NANO_5 ? 2 : LIGHT) : FLOW_NAME;
const PASSING = { wait: 1.2, speed: 33 }; // how long a name too long for its place stands still, and how fast it moves

// Draws an upright picture with its middle at x and z, turned round by "angle", 0 facing you. "top" is up from the horizon.
// "near" may still move its two ends.
function stand(pen, pixels, wide, { x, z, angle, top, near, ...mirror }) {
  const ends = [-1, 1].map((end) => {
    const [px, pz] = [x + (end * Math.cos(angle) * FLOW.size) / 2, z + (end * Math.sin(angle) * FLOW.size) / 2];
    return { x: FLOW_X + (px * FAR) / pz, top: FLOW_Y + (top * FAR) / pz, high: (((pixels.length / wide) * FLOW.size) / wide) * (FAR / pz) };
  });
  if (ends[1].x - ends[0].x < 0.05) return;
  near?.(ends);
  drawSlanted(pen, pixels, wide, { sides: ends.map((end) => end.x), tops: ends.map((end) => end.top), highs: ends.map(({ high }) => high), ...mirror });
}

// Where a cover stands that is "off" places from the middle.
function placeOf(off) {
  const [beside, side] = [Math.min(Math.abs(off), 1), Math.sign(off)];
  return { x: side * (beside * FLOW.first + Math.max(Math.abs(off) - 1, 0) * FLOW.next), z: FAR + beside * FLOW.back, angle: (-side * beside * Math.PI) / 2, top: FLOW.top };
}

// A song was chosen on an album's back: it turns on, to its place on Now Playing, which lies in the same space, and the others make way.
export function drawSwing(pen, ipod, part, clock) {
  const [{ at, selected }, card] = ipod.stack.slice(-2);
  const rows = rowsOf(ipod, { id: 'coverFlow' });
  for (let away = FLOW.seen; away > 0; away--) for (const i of [selected - away, selected + away]) {
    const place = placeOf(i - at);
    if (rows[i]) stand(pen, pictureOf(rows[i].play[0], FLOW.size), FLOW.size, { ...place, x: place.x + Math.sign(place.x) * part * 2 * HALF, ...MIRROR });
  }
  const place = { x: -74 * part, z: FAR / 2 + 74 * part, angle: Math.PI * (1 - part) + 0.163 * part, top: -46 - 32 * part };
  if (Math.cos(place.angle) < 0) return stand(pen, cardPixels(ipod, card, clock), CARD.wide, { ...place, angle: place.angle - Math.PI, part: 0, reach: 0 });
  const near = (ends) => ends.forEach((end, i) => { for (const [key, places] of [['x', 'sides'], ['top', 'tops'], ['high', 'highs']]) end[key] += (SONG_COVER[places][i] - end[key]) * part; });
  stand(pen, pictureOf(rowsOf(ipod, card)[card.selected].start.song, 144), 144, { ...place, near });
}

// Albums side by side. "at" is where the row has glided to, and "flip" is the album that is turning round: { card, turned }.
export function drawFlow(pen, ipod, screen, scrolling, clock, flip = screen.closing) {
  const rows = rowsOf(ipod, { id: 'coverFlow' });
  const { at } = screen;
  const middle = Math.round(at);
  const near = [];
  for (let i = Math.max(middle - FLOW.seen, 0); i <= Math.min(middle + FLOW.seen, rows.length - 1); i++) near.push(i);
  near.sort((a, b) => Math.abs(b - at) - Math.abs(a - at));
  for (const i of near) {
    const off = i - at;
    const place = placeOf(off);
    const turned = flip && i === screen.selected ? flip.turned : 0;
    if (turned) {
      // It comes to half as far away, which shows its back twice as large.
      place.z -= turned * (FAR / 2);
      place.top += turned * (-FLOW.top - (FLOW_Y - CARD.y) / 2);
      place.angle -= turned * Math.PI;
    }
    if (turned === 1) drawCard(pen, ipod, flip.card, scrolling, clock);
    else if (turned > 0.5) stand(pen, cardPixels(ipod, flip.card, clock), CARD.wide, { ...place, angle: place.angle + Math.PI, part: 0, reach: 0 });
    else stand(pen, pictureOf(rows[i].play[0], FLOW.size), FLOW.size, { ...place, ...MIRROR });
  }
  const row = rows[middle];
  if (!row || flip && flip !== screen.closing || ipod.slide?.seconds < DOORS.names) return;
  if (ipod.letter) return drawLetter(pen, ipod.letter.text);
  if (screen.shown > 0.3 && Math.abs(at - middle) < 0.02) cardPixels(ipod, { ...row.open, selected: 0, top: 0 }, clock); // ready before Select asks for it
  const lines = [[row.label, FLOW.name, FLOW_NAME], [row.play[0].artist ?? '', FLOW.artist, FLOW_ARTIST]];
  for (const [line, y, style] of lines) {
    const wide = Math.min(measure(line, style), 2 * FLOW_X - 20);
    scrolling(line, y, { x: FLOW_X - wide / 2, wide }, style, BLACK, { ...PASSING, seconds: screen.shown ?? 0 });
  }
}

// In place of the names while the albums rush by.
function drawLetter({ shape, text }, letter) {
  const [x, y, size] = [FLOW_X - 22, 180, 44];
  const box = [x - 3, y - 3, x + size + 4, y + size + 5];
  shape(box, rounded(x, y + 1, size, size, 4), BLACK, 0.45, 3);
  shape(box, rounded(x, y, size, size, 4), shaded([y, [250, 250, 250]], [y + size, [218, 219, 221]]));
  const style = styled(35);
  text(letter, FLOW_X - measure(letter, style) / 2, y + 33, [40, 41, 44], style);
}

// The back of an album: its songs.
const CARD = { x: FLOW_X - 128, y: 28, wide: 256, high: 212, head: 44, row: 24, left: 12, title: 180, right: 244 };
const CARD_NAME = styled(18.4);
const CARD_ARTIST = styled(15, LIGHT);
const CARD_ROW = styled(15.3);
const CARD_HEAD = IS_CURVED ? [[0, [72, 108, 142]], [39, [114, 158, 182]], [42, [84, 124, 148]], [43, [66, 104, 128]]] : [[0, [80, 112, 138]], [2, [65, 105, 140]], [13, [63, 114, 164]], [38, [107, 155, 194]], [41, [79, 124, 160]], [43, [50, 91, 125]]];
function drawCard(pen, ipod, screen, scrolling, clock) {
  const { shape, fill, text, fit } = pen;
  const rows = rowsOf(ipod, screen);
  const visible = rowsShown(screen);
  const { x, y: top, wide, high, head, row: rowHigh, left, title, right } = CARD;
  fill(x, top, wide, high, WHITE);
  fill(x, top, wide, head, shaded(...CARD_HEAD.map(([at, color]) => [top + at, color])));
  text(fit(screen.card, right - left, CARD_NAME), x + left, top + 20, WHITE, CARD_NAME);
  text(fit(rows[0]?.start.song.artist ?? '', right - left, CARD_ARTIST), x + left, top + 35, [226, 234, 240], CARD_ARTIST);
  rows.slice(screen.top, screen.top + visible).forEach((row, i) => {
    const y = top + head + i * rowHigh;
    const { song } = row.start;
    const isSelected = screen.top + i === screen.selected;
    const color = isSelected ? WHITE : BLACK;
    if (isSelected) fill(x, y, wide, rowHigh, IS_CURVED ? curvedBlue(y, rowHigh) : rowBlue(y + 1));
    else if (IS_NANO_5 && !((screen.top + i) % 2)) fill(x, y, wide, rowHigh, [236, 236, 237]);
    if (isSelected && Math.floor(ipod.flash * 8) % 2) return;
    if (ipod.queue && song === nowPlaying(ipod)) shape([x + 2, y + 6, x + 11, y + 18], polygon([[x + 3.5, y + 8], [x + 9.5, y + 12], [x + 3.5, y + 16]]), color);
    if (isSelected) scrolling(row.label, y + 17, { x: x + left, wide: title }, CARD_ROW, color, { ...PASSING, seconds: screen.shown ?? 0 });
    else text(fit(row.label, title, CARD_ROW), x + left, y + 17, color, CARD_ROW);
    const length = clock(song.seconds);
    text(length, x + right - measure(length, CARD_ROW), y + 17, color, CARD_ROW);
  });
  for (const edge of [x, x + wide - 1]) fill(edge, top + head, 1, high - head, [92, 96, 102], 0.8);
  if (rows.length > visible && screen.rolled > 0) {
    // Only while the songs move, and you can see through it.
    const track = visible * rowHigh - 8;
    const [thumb, from] = [(track * visible) / rows.length, top + head + 4 + (track * screen.top) / rows.length];
    shape([x + 248, Math.floor(from) - 1, x + 254, Math.ceil(from + thumb) + 1], rounded(x + 249, from, 4, thumb, 2), BLACK, 0.55 * Math.min(screen.rolled / 0.2, 1));
  }
}
// The same as a picture, for as long as it turns. Only the last one is kept.
const kept = {};
function cardPixels(ipod, card, clock) {
  const key = [card.selected, card.top, ipod.queue && nowPlaying(ipod).title].join();
  if (kept.songs !== card.songs || kept.key !== key) {
    const pen = penFor(CARD_ROW, 0, IS_CURVED);
    const cut = (line, y, { x, wide }, style, color) => pen.text(pen.fit(line, wide, style), x, y, color, style);
    drawCard(pen, ipod, { ...card, rolled: 0 }, cut, clock);
    Object.assign(kept, { songs: card.songs, key, pixels: Array.from({ length: CARD.wide * CARD.high }, (_, i) => pen.read(CARD.x + (i % CARD.wide), CARD.y + Math.floor(i / CARD.wide))) });
  }
  return kept.pixels;
}

// The fourth nano's signs at the left of the bar when it lies on its side.
export function drawBarSigns({ shape }, { shuffle, repeat }) {
  const across = shuffle !== 'Off' && repeat !== 'Off' ? 262 : 287;
  const moved = ([left, top, right, bottom], away, ...rest) => shape([left - across, top - 20, right - across, bottom - 20], (x, y) => away(x + across, y + 20), ...rest);
  drawSigns({ shape: moved, text: () => {} }, { shuffle, repeat });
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
