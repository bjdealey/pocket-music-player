// Tools for drawing on the color screens: 320 x 240 pixels, 220 x 176 on the photo, 176 x 132 on the first nanos 240 x 320 on the fourth or 240 x 376 on the fifth, each one word with red in its lowest byte.
import { distance } from './clock.js?v=765aa2e26e';
import { eachPixel, measure } from './smooth.js?v=765aa2e26e';
import { LCD } from './view.js?v=765aa2e26e';

export const { across: WIDTH, down: HEIGHT } = LCD;
export const BLACK = [0, 0, 0];
export const WHITE = [255, 255, 255];

export const mix = (a, b, part) => a.map((from, i) => from + (b[i] - from) * part);
// A color that changes down a shape, from place and color pairs.
export const shaded = (...stops) => (x, y) => {
  const next = stops.findIndex(([at]) => at > y);
  if (next === 0) return stops[0][1];
  if (next < 0) return stops.at(-1)[1];
  const [[from, a], [to, b]] = [stops[next - 1], stops[next]];
  return mix(a, b, (y - from) / (to - from));
};
// How far a place is from a shape's edge, less than 0 inside. A polygon must bulge everywhere, with its corners going clockwise.
export const polygon = (points) => (x, y) => Math.max(...points.map(([ax, ay], i) => {
  const [bx, by] = points[(i + 1) % points.length];
  return ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / Math.hypot(bx - ax, by - ay);
}));
export const rounded = (left, top, wide, high, corner) => (x, y) => {
  const [qx, qy] = [Math.abs(x - left - wide / 2) - wide / 2 + corner, Math.abs(y - top - high / 2) - high / 2 + corner];
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - corner;
};
export const stroke = (width, ...lines) => (x, y) => Math.min(...lines.flatMap((line) => line.slice(1).map((end, i) => distance([x, y], line[i], end)))) - width / 2;

// Five points around a pentagon.
export const star = (x, y, size) => {
  const corner = (i, far) => [x + far * Math.sin((i * Math.PI) / 5), y - far * Math.cos((i * Math.PI) / 5)];
  const inner = (i) => corner(i, size * 0.4);
  // The points reach a little way into the pentagon, so that no seam shows.
  const past = (i, side) => corner(i, size).map((from, axis) => from + 1.3 * (inner(i + side)[axis] - from));
  const pieces = [polygon([1, 3, 5, 7, 9].map(inner)), ...[0, 2, 4, 6, 8].map((i) => polygon([corner(i, size), past(i, 1), past(i, -1)]))];
  return (px, py) => Math.min(...pieces.map((away) => away(px, py)));
};

// A white screen and what draws on it. "style" is the lettering where none is named, "margin" what stays free beside a centered line.
// "isTurned" is for an iPod that is held sideways, with its wheel at the right: then it draws on a screen as wide as this one is high.
export function penFor(style, margin, isTurned = false) {
  const [across, down] = isTurned ? [HEIGHT, WIDTH] : [WIDTH, HEIGHT];
  const words = new Uint32Array(WIDTH * HEIGHT).fill(0xffffffff);
  const bytes = new Uint8ClampedArray(words.buffer);
  const plot = (x, y, color, part = 1) => {
    if (x < 0 || x >= across || y < 0 || y >= down || part <= 0) return;
    const at = (isTurned ? x * WIDTH + WIDTH - 1 - y : y * WIDTH + x) * 4;
    for (let i = 0; i < 3; i++) bytes[at + i] += (color[i] - bytes[at + i]) * Math.min(part, 1);
  };
  const read = (x, y) => { const at = (isTurned ? x * WIDTH + WIDTH - 1 - y : y * WIDTH + x) * 4; return [bytes[at], bytes[at + 1], bytes[at + 2]]; };
  const colorOf = (color, x, y) => (typeof color === 'function' ? color(x, y) : color);
  const fill = (x, y, wide, high, color, part) => {
    for (let dy = 0; dy < high; dy++) for (let dx = 0; dx < wide; dx++) plot(x + dx, y + dy, colorOf(color, x + dx, y + dy), part);
  };
  // Fills a shape with smooth edges, within a box. "soft" is over how many pixels its edge fades.
  const shape = ([left, top, right, bottom], away, color, part = 1, soft = 1) => {
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const cover = Math.min(Math.max(0.5 - away(x + 0.5, y + 0.5) / soft, 0), 1);
        if (cover) plot(x, y, colorOf(color, x, y), cover * part);
      }
    }
  };
  // A picture of # signs, enlarged with its edges smoothed.
  const enlarged = (rows, left, top, scale, color) => {
    const at = (x, y) => (rows[y]?.[x] === '#' ? 1 : 0);
    for (let y = 0; y < rows.length * scale; y++) {
      for (let x = 0; x < rows[0].length * scale; x++) {
        const [u, v] = [(x + 0.5) / scale - 0.5, (y + 0.5) / scale - 0.5];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const ink = (at(i, j) * (i + 1 - u) + at(i + 1, j) * (u - i)) * (j + 1 - v) + (at(i, j + 1) * (i + 1 - u) + at(i + 1, j + 1) * (u - i)) * (v - j);
        plot(Math.round(left) + x, Math.round(top) + y, colorOf(color, x, y), (ink - 0.5) * Math.max(scale, 1) + 0.5);
      }
    }
  };
  const text = (string, x, y, color = BLACK, look = style) => eachPixel(string, look, (dx, dy, part) => plot(Math.round(x) + dx, y + dy, color, part));
  const fit = (string, width, look = style) => {
    if (measure(string, look) <= width) return string;
    let cut = string;
    while (cut && measure(`${cut}...`, look) > width) cut = cut.slice(0, -1);
    return `${cut.trimEnd()}...`;
  };
  const centered = (string, y, look = style, width = across - 2 * margin, color = BLACK) => {
    const fitted = fit(string, width, look);
    text(fitted, (across - measure(fitted, look)) / 2, y, color, look);
  };
  return { words, plot, read, fill, shape, enlarged, text, fit, centered };
}
