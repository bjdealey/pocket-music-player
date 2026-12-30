// What only the third nano's screens show, for the sixth generation's software on it: About on three pages.
// Places were measured in photos of real ones; see section 3 of docs/ipod-nano-3-spec.md.
import { BLACK, HEIGHT, WHITE, WIDTH } from './drawing.js?v=773474a659';
import { current, rowsOf, storage } from './ipod.js?v=773474a659';
import { drawBar, drawLogo, once } from './panels.js?v=773474a659';
import { DARK_BAR, TITLE, backdrop, drawDarkBar } from './screen6.js?v=773474a659';
import { measure } from './smooth.js?v=773474a659';

const PALE = [214, 220, 230];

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
