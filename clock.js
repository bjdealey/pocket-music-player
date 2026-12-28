// The Clock screen's large digits, drawn as strokes 3 px wide with gray edges. Sizes were measured in a photo.
export const BIG_ADVANCE = 20;
const WIDTH = 19;
const HEIGHT = 27;
const SOLID = 1.25;
const EDGE = 1.85;

const arc = (cx, cy, rx, ry, from, to) => Array.from({ length: 25 }, (_, i) => {
  const angle = ((from + ((to - from) * i) / 24) * Math.PI) / 180;
  return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)];
});

// Angles run clockwise from the right, because y grows downward.
const STROKES = {
  0: [arc(9.5, 13, 7, 11.5, 0, 360)],
  1: [[[4, 7], [8, 5.5], [10, 1.5], [10, 24.5]]],
  2: [[...arc(9.5, 8.5, 6.8, 7, 180, 385), [3, 21], [2.5, 24.5], [16.5, 24.5]]],
  3: [arc(9.3, 7.3, 5.9, 5.8, 190, 450), arc(9.3, 18.6, 7, 5.9, 270, 530)],
  4: [[[12.5, 24.5], [12.5, 1.5], [2.5, 18], [17, 18]]],
  5: [[[15.5, 1.5], [5, 1.5], [3.5, 12.5], ...arc(9.3, 16.8, 7, 7.7, 218, 520)]],
  6: [[...arc(10, 8.5, 6, 7, 330, 200), ...arc(9.5, 14, 7, 10.5, 200, 90)], arc(9.5, 17.3, 7, 7.2, 0, 360)],
  7: [[[2.5, 1.5], [16.5, 1.5], [10.5, 11], [7, 24.5]]],
  8: [arc(9.5, 7.2, 5.8, 5.7, 0, 360), arc(9.5, 18.7, 7, 5.8, 0, 360)],
  9: [[...arc(9, 17.5, 6, 7, 150, 20), ...arc(9.5, 12, 7, 10.5, 20, -90)], arc(9.5, 8.7, 7, 7.2, 0, 360)],
};

export function distance([x, y], [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const along = Math.min(Math.max(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0), 1);
  return Math.hypot(x - ax - along * dx, y - ay - along * dy);
}

// Each digit is a list of [x, y, solid].
function trace(strokes) {
  const pixels = [];
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const nearest = Math.min(...strokes.flatMap((line) => line.slice(1).map((end, i) => distance([x, y], line[i], end))));
      if (nearest < EDGE) pixels.push([x, y, nearest < SOLID]);
    }
  }
  return pixels;
}

const DOT = [0, 1, 2].flatMap((dy) => [0, 1, 2].map((dx) => [dx, dy]));
export const BIG_DIGITS = {
  ...Object.fromEntries(Object.entries(STROKES).map(([digit, strokes]) => [digit, trace(strokes)])),
  ':': [7, 23].flatMap((top) => DOT.map(([dx, dy]) => [3 + dx, top + dy, true])),
};
