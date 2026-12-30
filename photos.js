// The pictures on the iPod photo, painted here because the real one came without any. Each is as wide as 4/3 of its height, and
// places in it go from 0 at the top to 1 at the bottom.
import { mix } from './drawing.js?v=1e3d93bbcd';

const fract = (n) => n - Math.floor(n);
const noise = (n) => fract(Math.sin(n * 91.7) * 4373.3);
const down = (from, to) => (part) => mix(from, to, Math.min(Math.max(part, 0), 1));
// A wavy line across the picture, for hills and shores.
const wave = (x, seed) => 0.5 * Math.sin(x * 4.1 + seed * 2.3) + 0.3 * Math.sin(x * 9.7 + seed * 5.1) + 0.2 * Math.sin(x * 23 + seed);
const paint = (color, over, part) => (part > 0 ? mix(color, over, Math.min(part, 1)) : color);

// Each gives the color at a place. on(away) tells how much of a pixel a shape covers, from how far its edge is.
const sea = (top, low, sun, [sunX, sunY], water) => (x, y, on) => {
  const horizon = 0.58;
  if (y > horizon) {
    const far = (y - horizon) / (1 - horizon);
    const glitter = Math.max(1 - Math.abs(x - sunX) / (0.05 + 0.3 * far), 0) * (0.5 + 0.5 * Math.sin(y * 190 + 5 * Math.sin(x * 40)));
    return mix(down(water, water.map((c) => c * 0.45))(far), sun, 0.75 * glitter);
  }
  const away = Math.hypot(x - sunX, y - sunY) - 0.075;
  return paint(mix(down(top, low)(y / horizon), sun, 0.5 * Math.exp(-Math.max(away, 0) * 7)), sun, on(away));
};
const hills = (top, low, colors, snow) => (x, y, on) => colors.reduce((color, hill, i) => {
  const line = 0.42 + i * 0.16 + (0.13 - i * 0.025) * wave(x * (1.4 - i * 0.2), i * 3 + colors[0][0]);
  const isSnow = snow && i === 0 && y < line + 0.07 + 0.025 * Math.sin(x * 60);
  return paint(color, isSnow ? [240, 244, 250] : hill.map((c) => c * (1.1 - 0.35 * (y - line))), on(line - y));
}, down(top, low)(y * 1.6));
const city = (top, low, wall, lamp, seed) => (x, y, on) => {
  let color = down(top, low)(y * 1.2);
  for (const layer of [0, 1]) {
    const across = x * (7 - 2 * layer) + layer * 0.4;
    const roof = 0.62 + layer * 0.16 - 0.42 * noise(Math.floor(across) + seed + layer * 31);
    color = paint(color, wall.map((c) => c * (layer ? 0.55 : 1)), on(roof - y));
    const [u, v] = [fract(across) * 5, (y - roof) * 26];
    if (v > 1 && fract(u) > 0.3 && fract(v) > 0.45 && u > 0.3 && u < 4.8 && noise(Math.floor(u) + 7 * Math.floor(v) + 13 * Math.floor(across) + seed) > 0.55) color = lamp;
  }
  return color;
};
const tree = (top, low, grass, leaves, treeX) => (x, y, on) => {
  const ground = 0.74 + 0.03 * wave(x, treeX);
  let color = paint(down(top, low)(y * 1.3), mix(grass, grass.map((c) => c * 0.6), (y - ground) * 3), on(ground - y));
  color = paint(color, [84, 60, 44], on(Math.max(Math.abs(x - treeX) - 0.018, 0.4 - y, y - ground - 0.02)));
  const crown = Math.min(...[[0, 0.3, 0.17], [-0.13, 0.4, 0.12], [0.13, 0.41, 0.13], [0.03, 0.44, 0.14]].map(([dx, cy, r]) => Math.hypot(x - treeX - dx, y - cy) - r));
  return paint(color, leaves.map((c) => c * (1.15 - 0.6 * y + 0.12 * Math.sin(x * 70) * Math.sin(y * 80))), on(crown + 0.006 * Math.sin(x * 90 + y * 70)));
};
const balloons = (top, low, ...all) => (x, y, on) => all.reduce((color, [cx, cy, r, one, other]) => {
  const [dx, dy] = [(x - cx) / r, (y - cy) / r];
  const shape = Math.hypot(dx * (dy > 0 ? 1 + 0.55 * dy * dy : 1), dy * (dy > 0 ? 0.82 : 1)) - 1;
  const stripe = Math.sin(Math.asin(Math.min(Math.max(dx / Math.sqrt(Math.max(1 - dy * dy * 0.7, 0.05)), -1), 1)) * 6) > 0 ? one : other;
  const basket = Math.max(Math.abs(dx) - 0.16, Math.abs(dy - 1.55) - 0.12) * r;
  return paint(paint(color, [96, 66, 40], on(basket)), stripe.map((c) => c * (1.05 - 0.3 * dx)), on(shape * r));
}, down(top, low)(y));
const flower = (back, petal, heart, count) => (x, y, on) => {
  const [dx, dy] = [x - 0.62, y - 0.5];
  const [far, angle] = [Math.hypot(dx, dy), Math.atan2(dy, dx)];
  const edge = (0.27 + 0.17 * Math.abs(Math.cos((angle * count) / 2))) - far;
  const color = paint(back.map((c) => c * (0.8 + 0.25 * Math.sin(x * 9) * Math.sin(y * 7))), petal.map((c) => c * (0.7 + 0.8 * far)), on(-edge));
  return paint(color, heart.map((c) => c * (0.9 + 0.2 * Math.sin(x * 160) * Math.sin(y * 160))), on(far - 0.13));
};
const sails = (top, water, ...boats) => (x, y, on) => boats.reduce((color, [bx, by, size, sail]) => {
  const [u, v] = [(x - bx) / size, (y - by) / size];
  const [left, right] = [Math.max(-u - 0.62 - 0.6 * (v - 0.02), v + 0.02, u + 0.03), Math.max(u - 0.42 - 0.4 * v, v + 0.02, 0.03 - u)];
  const hull = Math.max(Math.abs(u) - 0.62 + 0.6 * v, -v, v - 0.17);
  return paint(paint(paint(color, sail, on(left * size)), [250, 250, 246], on(right * size)), [150, 52, 40], on(hull * size));
}, y < 0.5 ? down(top, [226, 238, 246])(y * 2) : down(water, water.map((c) => c * 0.6))((y - 0.5) * 2).map((c) => c * (1 + 0.05 * Math.sin(y * 130 + 3 * Math.sin(x * 25)))));

const [DAY, PALE, DUSK, NIGHT] = [[70, 136, 214], [206, 228, 244], [86, 62, 128], [10, 16, 44]];
const COAST = [
  ['Evening', sea(DUSK, [250, 150, 90], [255, 226, 150], [0.7, 0.46], [120, 70, 104])],
  ['Sails', sails(DAY, [30, 104, 160], [0.42, 0.62, 0.4, [250, 250, 246]], [1.05, 0.54, 0.16, [236, 120, 60]])],
  ['Noon', sea(DAY, PALE, [255, 252, 232], [1.05, 0.16], [24, 120, 170])],
  ['Moonrise', sea(NIGHT, [50, 66, 112], [236, 238, 226], [0.4, 0.26], [26, 40, 80])],
  ['Regatta', sails([120, 170, 220], [46, 128, 150], [0.25, 0.56, 0.2, [240, 200, 60]], [0.66, 0.6, 0.26, [70, 130, 200]], [1.1, 0.66, 0.3, [214, 60, 60]])],
  ['Dawn', sea([120, 150, 200], [252, 206, 186], [255, 244, 214], [0.3, 0.5], [128, 150, 180])],
];
const HILLS = [
  ['Ridge', hills(DAY, PALE, [[112, 126, 150], [70, 104, 84], [44, 84, 50]], true)],
  ['Old Oak', tree(DAY, PALE, [122, 176, 70], [58, 122, 46], 0.8)],
  ['Balloons', balloons([90, 150, 220], [230, 238, 240], [0.45, 0.4, 0.24, [226, 60, 50], [250, 214, 80]], [1.02, 0.28, 0.13, [60, 120, 190], [240, 240, 236]])],
  ['Last Light', hills([96, 70, 130], [252, 170, 110], [[126, 88, 130], [80, 58, 96], [40, 32, 58]])],
  ['October', tree([150, 186, 214], [240, 232, 214], [176, 160, 82], [214, 112, 36], 0.55)],
  ['Snow', hills([120, 160, 206], [232, 240, 248], [[134, 152, 178], [206, 218, 232], [236, 242, 248]], true)],
  ['Daisy', flower([66, 122, 56], [226, 226, 222], [240, 190, 40], 13)],
  ['Sunflower', flower([84, 140, 200], [250, 196, 36], [96, 58, 28], 16)],
];
const TOWN = [
  ['Downtown', city(NIGHT, [70, 60, 104], [40, 46, 70], [255, 214, 120], 3)],
  ['Lunch Hour', city(DAY, PALE, [178, 164, 150], [92, 118, 146], 11)],
  ['Blue Hour', city([30, 50, 110], [220, 140, 130], [54, 60, 92], [255, 226, 160], 23)],
  ['Fair', balloons([250, 170, 110], [250, 224, 180], [0.3, 0.34, 0.16, [70, 160, 150], [250, 240, 220]], [0.75, 0.44, 0.22, [150, 70, 150], [250, 200, 90]], [1.14, 0.26, 0.11, [214, 60, 60], [250, 240, 220]])],
  ['Park', tree([176, 210, 240], [242, 246, 240], [96, 160, 72], [232, 150, 178], 0.75)],
  ['Rooftops', city([236, 150, 110], [252, 214, 170], [130, 78, 78], [255, 236, 180], 41)],
  ['Window Box', flower([120, 74, 60], [206, 48, 92], [250, 210, 90], 9)],
];

const named = (list) => list.map(([name, colorAt]) => ({ name, colorAt }));
export const ALBUMS = [['Coast', named(COAST)], ['Hills', named(HILLS)], ['Town', named(TOWN)]];
export const PHOTOS = ALBUMS.flatMap(([, photos]) => photos);

// A photo's colors, row by row, for a place of this size. What does not fit is cut off at both sides alike.
const kept = new Map();
export function photoAt({ name, colorAt }, wide, high) {
  const key = `${name} ${wide} ${high}`;
  if (!kept.has(key)) {
    const scale = Math.max(wide / (4 / 3), high);
    const [left, top] = [(4 / 3 - wide / scale) / 2, (1 - high / scale) / 2];
    kept.set(key, Array.from({ length: wide * high }, (_, i) => colorAt(left + ((i % wide) + 0.5) / scale, top + (Math.floor(i / wide) + 0.5) / scale, (away) => Math.min(Math.max(0.5 - away * scale, 0), 1))));
  }
  return kept.get(key);
}
