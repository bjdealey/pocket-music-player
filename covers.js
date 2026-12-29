// Album covers for the color screen. A song's "cover" is the address of a picture, or a function that finds one. The invented albums
// have covers painted here instead.
import { eachPixel, measure } from './smooth.js?v=6183026430';

const mix = (a, b, part) => a.map((from, i) => from + (b[i] - from) * Math.min(Math.max(part, 0), 1));
const fract = (n) => n - Math.floor(n);
const noise = (n) => fract(Math.sin(n * 91.7) * 4373.3);

// Each paints a square, 0 to 1 across and down. on(away) tells how much of a pixel a shape covers, from how far its edge is.
const PAINTED = {
  'Paper Lanterns': {
    paint(x, y, on) {
      let color = mix([24, 26, 66], [206, 96, 84], y * 1.1 - 0.1);
      for (const [cx, cy, r] of [[0.27, 0.3, 0.15], [0.7, 0.22, 0.11], [0.62, 0.56, 0.19]]) {
        const away = Math.hypot(x - cx, (y - cy) * 0.82) - r;
        color = mix(color, [255, 176, 84], 0.5 * Math.exp(-Math.max(away, 0) * 14));
        color = mix(color, [40, 24, 40], on(Math.max(Math.abs(x - cx) - 0.004, y - cy + r)));
        const rib = 0.82 + 0.18 * Math.abs(Math.cos(((y - cy) / r) * 7));
        color = mix(color, mix([255, 232, 150], [228, 84, 44], (Math.abs(x - cx) / r) ** 2).map((c) => c * rib), on(away));
        color = mix(color, [60, 28, 36], on(Math.max(Math.abs(x - cx) - r * 0.4, Math.abs(Math.abs(y - cy) - r * 1.16) - 0.016)));
      }
      return color;
    },
    text: ['PAPER LANTERNS', 0.92, [255, 236, 204]],
  },
  'Second Shift': {
    paint(x, y, on) {
      let color = mix([14, 30, 46], [44, 92, 104], y);
      color = mix(color, [240, 236, 214], on(Math.hypot(x - 0.8, y - 0.16) - 0.07));
      const roof = [0.52, 0.3, 0.42, 0.62][Math.floor(x * 4)] ?? 0.62;
      if (y < roof) return color;
      const [column, row] = [Math.floor(x * 12), Math.floor(y * 14)];
      const isPane = fract(x * 12) > 0.28 && fract(x * 12) < 0.78 && fract(y * 14) > 0.25 && fract(y * 14) < 0.75 && y > roof + 0.04;
      return isPane && y < 0.82 ? (noise(column + row * 13) > 0.72 ? [255, 208, 96] : [30, 42, 54]) : [12, 18, 26];
    },
    text: ['SECOND SHIFT', 0.94, [255, 208, 96]],
  },
  'Études for Rain': {
    paint(x, y, on) {
      let color = mix([222, 228, 230], [150, 168, 180], y);
      const lane = (x + y * 0.22) * 15;
      const drop = fract(y * 1.6 + noise(Math.floor(lane)) * 5);
      if (y < 0.7) color = mix(color, [62, 88, 112], on(Math.max(Math.abs(fract(lane) - 0.5) / 15 - 0.005, (drop - 0.45) / 1.6)) * drop * 2);
      for (const [cx, cy, r] of [[0.3, 0.8, 0.2], [0.72, 0.75, 0.13]]) {
        const far = Math.hypot(x - cx, (y - cy) * 2.6);
        for (const ring of [r, r * 0.6, r * 0.25]) color = mix(color, [52, 76, 100], 0.8 * on(Math.abs(far - ring) - 0.006));
      }
      return color;
    },
    text: ['Études for Rain', 0.13, [38, 54, 74]],
  },
  'Kilometre Zero': {
    paint(x, y, on) {
      const horizon = 0.52;
      let color = mix([62, 28, 96], [255, 132, 92], y / horizon);
      color = mix(color, mix([255, 238, 140], [255, 92, 120], (y - 0.24) / 0.28), on(Math.hypot(x - 0.5, y - 0.44) - 0.19));
      if (y < horizon) return color;
      const near = (y - horizon) / (1 - horizon);
      const side = Math.abs(x - 0.5);
      color = mix([88, 36, 92], [28, 16, 44], near);
      color = mix(color, [44, 40, 56], on(side - 0.02 - near * 0.42));
      color = mix(color, [250, 240, 230], on(Math.abs(side - 0.015 - near * 0.38) - 0.002 - near * 0.008));
      return fract(1.1 / (near + 0.12)) < 0.5 ? mix(color, [255, 214, 90], on(side - 0.002 - near * 0.018)) : color;
    },
    text: ['KILOMETRE ZERO', 0.13, [255, 240, 224]],
  },
  'Big Yellow Field': {
    paint(x, y, on) {
      const hill = 0.56 + 0.035 * Math.sin(x * 5 + 0.6);
      let color = mix([84, 158, 214], [206, 232, 240], y / 0.56);
      for (const [cx, cy, r] of [[0.66, 0.33, 0.07], [0.75, 0.3, 0.09], [0.85, 0.34, 0.06]]) color = mix(color, [250, 252, 252], on(Math.max(Math.hypot(x - cx, y - cy) - r, y - 0.36)));
      color = mix(color, [70, 96, 52], on(Math.hypot(x - 0.2, y - 0.46) - 0.065));
      color = mix(color, [84, 62, 44], on(Math.max(Math.abs(x - 0.2) - 0.009, 0.5 - y)));
      const furrow = 0.5 + 0.5 * Math.sin(((x - 0.5) / (y - 0.4)) * 34);
      return mix(color, mix([250, 206, 44], [214, 146, 20], furrow * 0.6 + y * 0.3), on(hill - y));
    },
    text: ['Big Yellow Field', 0.15, [255, 255, 255]],
  },
  'Extra Mustard': {
    paint(x, y, on) {
      let color = [226, 168, 28];
      color = mix(color, [246, 232, 204], on(Math.hypot(x - 0.5, y - 0.56) - 0.33));
      color = mix(color, [196, 62, 40], on(Math.max(Math.abs(y - 0.56) - 0.095, Math.abs(x - 0.5) - 0.38, Math.hypot(Math.max(Math.abs(x - 0.5) - 0.285, 0), y - 0.56) - 0.095)));
      return mix(color, [250, 208, 40], on(Math.max(Math.abs(y - 0.56 - 0.05 * Math.sin(x * 38)) - 0.022, Math.abs(x - 0.5) - 0.33)));
    },
    text: ['EXTRA MUSTARD', 0.15, [92, 34, 20]],
  },
};

function painted({ paint, text: [words, baseline, ink] }, size) {
  const on = (away) => Math.min(Math.max(0.5 - away * size, 0), 1);
  const pixels = Array.from({ length: size * size }, (_, i) => paint(((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size, on));
  const style = { size: (18 * 0.84 * size) / measure(words), weight: 2.45 };
  const [left, top] = [Math.round((size - measure(words, style)) / 2), Math.round(baseline * size)];
  eachPixel(words, style, (x, y, part) => {
    const at = (top + y) * size + left + x;
    if (pixels[at]) pixels[at] = mix(pixels[at], ink, part);
  });
  return pixels;
}

const RETRY_MS = 10000;
const MOST_KEPT = 40;
const kept = new Map(); // by song or painted album: { image, bySize, askedAt, failed }
async function load(cover, entry) {
  entry.askedAt = Date.now();
  const image = new Image();
  image.crossOrigin = 'anonymous'; // without this the browser does not let us read its pixels
  image.src = typeof cover === 'function' ? await cover() : cover;
  await image.decode();
  entry.image = image;
}
function shrunk(image, size) {
  const context = Object.assign(document.createElement('canvas'), { width: size, height: size }).getContext('2d');
  context.imageSmoothingQuality = 'high';
  const scale = size / Math.max(image.width, image.height); // whole, also when it is not square
  context.fillStyle = '#fff';
  context.fillRect(0, 0, size, size);
  context.drawImage(image, (size - image.width * scale) / 2, (size - image.height * scale) / 2, image.width * scale, image.height * scale);
  const { data } = context.getImageData(0, 0, size, size);
  return Array.from({ length: size * size }, (_, i) => data.subarray(i * 4, i * 4 + 3));
}

export const hasCover = ({ cover, album }) => Boolean(cover ?? PAINTED[album]);

// The colors of a song's cover, row by row. null while it loads, undefined when there is none or it cannot be had.
export function coverOf(song, size) {
  if (!hasCover(song)) return undefined;
  const key = song.cover ?? song.album;
  let entry = kept.get(key);
  if (!entry) {
    if (kept.size >= MOST_KEPT) kept.delete(kept.keys().next().value);
    kept.set(key, entry = { bySize: new Map() });
  }
  if (song.cover && !entry.image) {
    if (!entry.askedAt || (entry.failed && Date.now() - entry.askedAt > RETRY_MS)) load(song.cover, entry).catch(() => { entry.failed = true; });
    return entry.failed ? undefined : null;
  }
  if (!entry.bySize.has(size)) entry.bySize.set(size, song.cover ? shrunk(entry.image, size) : painted(PAINTED[song.album], size));
  return entry.bySize.get(size);
}
