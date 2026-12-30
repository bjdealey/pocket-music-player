// The screens of the photo and the nanos for photos: the pictures in rows, one picture alone, and the slideshow. See section 3 of docs/ipod-photo-spec.md and docs/ipod-nano-spec.md.
import { BLACK, HEIGHT, WHITE, WIDTH } from './drawing.js?v=fd957ea528';
import { IS_NANO, IS_NANO_3, IS_CURVED } from './generation.js?v=fd957ea528';
import { PHOTOS_ACROSS, PHOTOS_DOWN, TRANSITION_SECONDS } from './ipod.js?v=fd957ea528';
import { photoAt } from './photos.js?v=fd957ea528';

const [ACROSS, DOWN] = IS_NANO ? [35, 28] : IS_CURVED ? [60, 50] : IS_NANO_3 ? [61, 44] : [42, 31]; // from one small picture to the next
const HIGH = IS_NANO ? 132 : IS_CURVED ? 180 : IS_NANO_3 ? 240 : 165;
const FULL = { high: HIGH, top: Math.floor((HEIGHT - HIGH) / 2) };

export function drawThumbs({ plot, fill }, { photos, selected, top }, listY) {
  photos.slice(top, top + PHOTOS_DOWN * PHOTOS_ACROSS).forEach((photo, i) => {
    const [x, y] = [(i % PHOTOS_ACROSS) * ACROSS, listY + Math.floor(i / PHOTOS_ACROSS) * DOWN];
    const wide = ACROSS - 1;
    if (top + i === selected) fill(x, y, wide, DOWN - 1, [250, 214, 40]);
    photoAt(photo, wide, DOWN - 1).forEach((color, at) => {
      const [dx, dy] = [at % wide, Math.floor(at / wide)];
      const isEdge = top + i === selected && (dx < 2 || dy < 2 || dx > wide - 3 || dy > DOWN - 4);
      if (!isEdge) plot(x + dx, y + dy, color);
    });
  });
}

// How far a place is into the new picture, over 0 once it shows there, or how far both pictures have moved.
const middle = (at, size) => Math.abs(2 * at / size - 1);
const WIPES = {
  'Wipe Across': (x, y, part) => part * WIDTH - x,
  'Wipe Down': (x, y, part) => part * FULL.high - y,
  'Wipe From Center': (x, y, part) => part - Math.max(middle(x, WIDTH), middle(y, FULL.high)),
};
const PUSHES = { 'Push Across': [1, 0], 'Push Down': [0, 1] };

export function drawPhoto({ plot, fill }, { photos, selected, before, seconds, transition }) {
  fill(0, 0, WIDTH, HEIGHT, BLACK);
  const picture = photoAt(photos[selected], WIDTH, FULL.high);
  const part = before ? Math.min(seconds / TRANSITION_SECONDS, 1) : 1;
  if (part === 1) return picture.forEach((color, i) => plot(i % WIDTH, FULL.top + Math.floor(i / WIDTH), color));
  const old = photoAt(before, WIDTH, FULL.high);
  const [moveX, moveY] = (PUSHES[transition] ?? [0, 0]).map((way, i) => Math.round(way * part * [WIDTH, FULL.high][i]));
  for (let y = 0; y < FULL.high; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const [to, line] = [FULL.top + y, y * WIDTH + x];
      if (PUSHES[transition]) {
        const [u, v] = [x - moveX, y - moveY];
        const isOld = u >= 0 && v >= 0;
        plot(x, to, isOld ? old[v * WIDTH + u] : picture[(moveY ? v + FULL.high : v) * WIDTH + (moveX ? u + WIDTH : u)]);
      } else if (WIPES[transition]) plot(x, to, WIPES[transition](x, y, part) > 0 ? picture[line] : old[line]);
      else {
        plot(x, to, old[line]);
        plot(x, to, picture[line], part);
      }
    }
  }
}

// Shown in the middle while a slideshow is paused.
export function drawPause({ fill }) {
  for (const x of [WIDTH / 2 - 9, WIDTH / 2 + 3]) {
    fill(x - 1, HEIGHT / 2 - 10, 8, 20, BLACK, 0.5);
    fill(x, HEIGHT / 2 - 9, 6, 18, WHITE, 0.9);
  }
}
