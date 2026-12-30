// What only the seventh generation's screen shows: Genius Mixes and Search. The rest is in screen5.js and screen6.js.
// The mixes' places and colors were measured in a screen of Apple's guide. It does not show Search. See section 3 of docs/ipod-7g-spec.md.
import { BLACK, HEIGHT, WHITE, WIDTH, polygon, rounded, shaded, stroke } from './drawing.js?v=fd957ea528';
import { IS_CURVED, IS_NANO_5 } from './generation.js?v=fd957ea528';
import { SEARCH_KEYS, rowsOf } from './ipod.js?v=fd957ea528';
import { ROW, SMALL, TITLE, pictureOf, rowBlue } from './screen6.js?v=fd957ea528';
import { measure } from './smooth.js?v=fd957ea528';

const PALE = [186, 187, 190];
const COVERS = { x: 92, y: 59, size: 67, apart: 70 };

// One mix fills the screen: its name, who is in it, four covers, and a dot for each mix.
export function drawMixes({ fill, plot, shape, centered }, ipod, screen) {
  const mixes = rowsOf(ipod, screen);
  const mix = mixes[screen.selected];
  fill(0, 0, WIDTH, HEIGHT, BLACK);
  fill(0, 0, WIDTH, 48, shaded([0, [78, 78, 80]], [16, [48, 48, 50]], [47, BLACK]));
  shape([297, 7, 314, 18], rounded(291, 7, 20, 10, 1), PALE);
  shape([290, 6, 313, 19], (x, y) => Math.abs(rounded(291, 7, 20, 11, 1.5)(x, y)) - 0.6, PALE);
  fill(292, 8, 18, 9, [30, 30, 32]);
  fill(293, 9, Math.max(Math.round(ipod.battery.level * 16), 1), 7, PALE);
  fill(312, 10, 2, 5, PALE);
  if (ipod.queue?.playing) shape([273, 6, 286, 18], polygon([[274, 6.5], [285, 12], [274, 17.5]]), PALE);
  if (!mix) return centered('No Genius Mixes', 124, TITLE, 300, WHITE);

  if (ipod.queue?.mix === mix.label) {
    const box = [8, 3, 32, 21];
    shape(box, polygon([[10, 9], [13, 9], [13, 15], [10, 15]]), WHITE);
    shape(box, polygon([[12.5, 9], [18, 4.5], [18, 19.5], [12.5, 15]]), WHITE);
    for (const far of [5.5, 9.5]) shape(box, (x, y) => Math.max(Math.abs(Math.hypot(x - 16, y - 12) - far) - 0.7, Math.abs(y - 12) - (x - 16)), WHITE);
  }
  centered(mix.label, 17, ROW, 220, WHITE);
  centered([...new Set(mix.play.map(({ artist }) => artist))].slice(0, 4).join(', '), 33, TITLE, 300, PALE);

  const albums = [...new Map(mix.play.map((song) => [song.album, song])).values()];
  const { x, y, size, apart } = COVERS;
  fill(x - 2, y - 2, apart + size + 4, apart + size + 4, [236, 236, 236]);
  for (let i = 0; i < 4; i++) {
    const [left, top] = [x + (i % 2) * apart, y + Math.floor(i / 2) * apart];
    pictureOf(albums[i % albums.length], size).forEach((color, at) => plot(left + (at % size), top + Math.floor(at / size), color));
  }
  mixes.forEach((_, i) => {
    const at = WIDTH / 2 + (i - (mixes.length - 1) / 2) * 12;
    shape([Math.floor(at) - 4, 213, Math.ceil(at) + 4, 221], (px, py) => Math.hypot(px - at, py - 217) - 2.8, i === screen.selected ? WHITE : [96, 96, 98]);
  });
}

// The sign in front of a result, which tells its kind.
export function drawSign({ shape }, sign, x, y, color) {
  const box = [x - 1, y, x + 16, y + 18];
  const draw = (away) => shape(box, away, color);
  if (sign === 'song') {
    draw((px, py) => Math.hypot(px - x - 5, (py - y - 13.5) * 1.2) - 2.9);
    draw(stroke(1.6, [[x + 7.2, y + 13], [x + 7.2, y + 3.5], [x + 11.5, y + 6.5]]));
  } else if (sign === 'artist') {
    draw((px, py) => Math.hypot(px - x - 7, py - y - 6.2) - 3);
    draw((px, py) => Math.max(Math.hypot(px - x - 7, py - y - 15.6) - 5.4, py - y - 15.6));
  } else if (sign === 'album') {
    draw((px, py) => Math.abs(Math.hypot(px - x - 7, py - y - 9.5) - 3.9) - 2);
  } else for (const down of [5, 9.5, 14]) draw(rounded(x + 1.5, y + down - 1, 11, 2, 0.5));
}

export const TYPING_ROWS = IS_NANO_5 ? 9 : IS_CURVED ? 7 : 6; // how many results show above the letters
const PANEL_Y = HEIGHT - 69;
const AROUND = Math.floor(WIDTH / 40); // letters to each side of the chosen one
// What has been typed, and under it the letters, which pass a mark in the middle.
export function drawTyping({ fill, shape, text }, { typed, at }) {
  fill(0, PANEL_Y, WIDTH, HEIGHT - PANEL_Y, shaded([PANEL_Y, [214, 217, 221]], [HEIGHT, [160, 164, 170]]));
  fill(0, PANEL_Y, WIDTH, 1, [120, 124, 130]);
  const box = [8, PANEL_Y + 6, WIDTH - 8, PANEL_Y + 32];
  shape(box, rounded(10, PANEL_Y + 7, WIDTH - 20, 23, 4), [130, 134, 140]);
  shape(box, rounded(11, PANEL_Y + 8, WIDTH - 22, 21, 3.5), WHITE);
  text(typed, 17, PANEL_Y + 24, BLACK, ROW);
  fill(18 + Math.round(measure(typed, ROW)), PANEL_Y + 11, 1, 15, [36, 105, 198]);
  shape([WIDTH / 2 - 12, PANEL_Y + 35, WIDTH / 2 + 12, PANEL_Y + 65], rounded(WIDTH / 2 - 11, PANEL_Y + 37, 22, 24, 3), rowBlue(PANEL_Y + 37));
  for (let i = -AROUND; i <= AROUND; i++) {
    const key = SEARCH_KEYS[at + i];
    if (!key) continue;
    const style = i ? SMALL : ROW;
    text(key, WIDTH / 2 + i * 17 + Math.sign(i) * 4 - measure(key, style) / 2, PANEL_Y + 55, i ? [50, 52, 56] : WHITE, style);
  }
}
