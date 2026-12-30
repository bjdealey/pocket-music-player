// The nanos' own screens: clocks for several cities, the stopwatch, the screen lock and the second one's Search. Places and colors were measured in photos of the
// real screens; see section 3 of docs/ipod-nano-spec.md
// and of docs/ipod-nano-2-spec.md.
import { BLACK, HEIGHT, WHITE, WIDTH, mix, polygon, rounded, shaded, stroke } from './drawing.js?v=57014aaa5b';
import { SEARCH_KEYS, VISIBLE_CLOCKS, rowsOf, stopwatchOf, timeText } from './ipod.js?v=57014aaa5b';
import { timeOn } from './cities.js?v=57014aaa5b';
import { BOLD, REGULAR, measure } from './smooth.js?v=57014aaa5b';

const CITY = { size: 14, weight: BOLD };
const HANDS = { long: 16, short: 10 };
const CLOCK_HIGH = 57;

// One clock to a row, with its dial, white by day and black at night.
export function drawClocks({ fill, shape, text, fit }, ipod, { selected, top }, listY, wide) {
  rowsOf(ipod).slice(top, top + VISIBLE_CLOCKS).forEach(({ label, clock }, i) => {
    const y = listY + i * CLOCK_HIGH;
    const isSelected = top + i === selected;
    const ink = isSelected ? WHITE : BLACK;
    if (isSelected) fill(0, y, wide, CLOCK_HIGH, shaded([y, [100, 160, 234]], [y + CLOCK_HIGH - 1, [36, 100, 212]]));
    drawDial(shape, 30, y + 28.5, clock && timeOn(clock, ipod.now()), isSelected);
    shape([wide - 14, y + 20, wide - 2, y + 37], stroke(2, [[wide - 10.5, y + 24.5], [wide - 6, y + 28.5], [wide - 10.5, y + 32.5]]), ink);
    if (!clock) return text(label, 62, y + 33, ink, CITY);
    text(timeText(ipod, timeOn(clock, ipod.now())), 62, y + 23, ink, CITY);
    text(fit(label, wide - 78, CITY), 62, y + 41, ink, CITY);
    if (clock.alarm.on) drawBell(shape, 136, y + 17);
  });
}

function drawDial(shape, x, y, time, isSelected) {
  const box = [x - 24, y - 24, x + 24, y + 24].map(Math.round);
  const disc = (size) => (px, py) => Math.hypot(px - x, py - y) - size;
  if (!time) { // an empty dial, for a new one
    const dashed = (px, py) => Math.max(Math.abs(Math.hypot(px - x, py - y) - 20) - 1, (Math.abs(((Math.atan2(py - y, px - x) / Math.PI) * 9 + 9) % 1 - 0.5) - 0.3) * 7);
    return shape(box, dashed, isSelected ? WHITE : [130, 134, 140]);
  }
  const isNight = time.getHours() < 6 || time.getHours() >= 18;
  const ink = isNight ? WHITE : [30, 32, 36];
  shape(box, disc(22), isNight ? [120, 124, 130] : [150, 154, 160]);
  shape(box, disc(21), shaded([y - 21, isNight ? [58, 60, 64] : [255, 255, 255]], [y + 21, isNight ? [20, 21, 24] : [214, 217, 221]]));
  const reach = (turns, long) => [x + long * Math.sin(turns * 2 * Math.PI), y - long * Math.cos(turns * 2 * Math.PI)];
  for (let hour = 0; hour < 12; hour++) shape(box, stroke(hour % 3 ? 0.8 : 1.6, [reach(hour / 12, 17), reach(hour / 12, 19.5)]), ink);
  const minutes = time.getMinutes() / 60;
  shape(box, stroke(2.6, [reach((time.getHours() + minutes) / 12 + 0.5, 3), reach((time.getHours() + minutes) / 12, HANDS.short)]), ink);
  shape(box, stroke(1.8, [reach(minutes + 0.5, 4), reach(minutes, HANDS.long)]), ink);
  shape(box, disc(2.4), ink);
}

function drawBell(shape, x, y) {
  const orange = shaded([y - 6, [255, 176, 92]], [y + 5, [222, 98, 24]]);
  shape([x - 7, y - 7, x + 7, y + 4], (px, py) => Math.max(Math.hypot(px - x, Math.min(py - y + 2, 0)) - 3.6, py - y - 2), orange);
  shape([x - 8, y, x + 8, y + 5], rounded(x - 6, y + 1.5, 12, 2, 0.8), orange);
  shape([x - 3, y + 3, x + 3, y + 8], (px, py) => Math.hypot(px - x, py - y - 5) - 1.6, orange);
}

// Brushed metal: fine lines along it, and a wide soft gleam.
const brushed = (x, y) => {
  const line = Math.sin(y * 12.9898 + Math.floor((x + y * 37) / 23) * 78.233) * 43758.5453;
  return mix([164, 178, 194], [214, 224, 234], 0.5 + 0.35 * Math.sin((x - y * 0.4) / 42) + 0.14 * (line - Math.floor(line)));
};

const twoDigits = (value) => String(Math.floor(value)).padStart(2, '0');
export const longTime = (seconds) => [seconds / 3600, (seconds / 60) % 60, seconds % 60].map(twoDigits).join(':');

export function drawTimer({ fill, shape, text }, ipod, screen, listY) {
  const { total, lap } = stopwatchOf(ipod);
  fill(0, listY, WIDTH, HEIGHT - listY, brushed);
  shape([6, 19, 170, 91], rounded(7, 20, 162, 70, 5), [132, 142, 150]);
  shape([7, 20, 169, 90], rounded(8, 21, 160, 68, 4), shaded([21, [246, 246, 214]], [54, [236, 236, 186]], [55, [222, 222, 150]], [89, [240, 240, 186]]));
  const ink = [44, 44, 36];
  text(longTime(total), 38, 53, ink, { size: 21.9, weight: REGULAR });
  text(twoDigits((total * 100) % 100), 121, 53, ink, { size: 14, weight: REGULAR });
  text(longTime(lap), 57, 76, ink, { size: 16.8, weight: REGULAR });
  const buttons = rowsOf(ipod);
  buttons.forEach(({ label }, i) => {
    const x = buttons.length === 1 ? 48 : 7 + i * 83;
    if (i === screen.selected) shape([x - 3, 96, x + 82, 127], rounded(x - 1.5, 98.5, 82, 26, 5), [32, 124, 214]);
    else shape([x - 1, 98, x + 81, 126], rounded(x, 100, 79, 24, 4), [128, 136, 146]);
    shape([x, 100, x + 79, 124], rounded(x + 1, 101, 77, 21, 3.5), shaded([101, WHITE], [122, [218, 222, 226]]));
    const style = { size: 13.8, weight: REGULAR };
    text(label, x + 39.5 - measure(label, style) / 2, 116, [40, 44, 50], style);
  });
}

export const KEY = ['.###..........', '#...#.........', '#...##########', '#...#.....#.#.', '.###......#.#.'];

export function drawCode({ fill, shape, text }, { digits, at }, listY, isWrong) {
  fill(0, listY, WIDTH, HEIGHT - listY, brushed);
  const style = { size: 18, weight: BOLD };
  digits.forEach((digit, i) => {
    const x = 32 + i * 30;
    if (i === at || isWrong) shape([x - 3, 21, x + 25, 49], (px, py) => Math.abs(rounded(x - 1.5, 22.5, 24, 24, 1)(px, py)) - 0.6, [214, 40, 44]);
    fill(x, 24, 21, 21, isWrong ? [206, 36, 40] : shaded([24, [74, 78, 84]], [34, [40, 43, 48]], [35, [28, 30, 34]], [44, [56, 60, 66]]));
    text(digit, x + 10.5 - measure(digit, style) / 2, 41, WHITE, style);
  });
  // The dial turns with the number.
  const [x, y] = [88, 89];
  const disc = (size, down = 0) => (px, py) => Math.hypot(px - x, py - y - down) - size;
  const box = [x - 42, y - 41, x + 42, HEIGHT];
  shape(box, disc(37, 2), BLACK, 0.35, 5);
  shape(box, disc(37), shaded([y - 37, [246, 249, 251]], [y + 37, [150, 160, 170]]));
  shape(box, disc(31), shaded([y - 31, [30, 32, 36]], [y + 31, [58, 62, 68]]));
  const turned = digits[at] / 10;
  for (let mark = 0; mark < 20; mark++) {
    const angle = (mark / 20 + turned) * 2 * Math.PI;
    const reach = (long) => [x + long * Math.sin(angle), y - long * Math.cos(angle)];
    shape(box, stroke(mark % 2 ? 0.8 : 1.6, [reach(mark % 2 ? 27 : 24), reach(30)]), [222, 226, 230]);
  }
  shape(box, disc(15), shaded([y - 15, [120, 128, 136]], [y + 15, [236, 240, 243]]));
  shape(box, disc(13), shaded([y - 13, [244, 247, 249]], [y + 13, [176, 185, 194]]));
}

export const TYPING_ROWS = 4; // how many results show above the letters
const PANEL_Y = 94;
const KEYS = { left: 7, wide: 15, shown: 162, style: { size: 13.8, weight: BOLD } };
// Where each key of Search begins. The last one is a word.
const placeOf = (at) => at * KEYS.wide;
const KEYS_WIDE = placeOf(SEARCH_KEYS.length - 1) + 36;
// What has been typed, and under it the letters, which move along once the chosen one passes the middle.
export function drawTyping({ fill, shape, text }, { typed, at }) {
  fill(0, PANEL_Y, WIDTH, HEIGHT - PANEL_Y, shaded([PANEL_Y, [226, 229, 232]], [HEIGHT, [172, 177, 184]]));
  fill(0, PANEL_Y, WIDTH, 1, [128, 132, 138]);
  shape([7, 96, 116, 115], rounded(8, 97, 106, 16, 8), [110, 114, 120]);
  shape([7, 96, 116, 115], rounded(9, 98, 104, 14, 7), WHITE);
  const shown = [...typed.toLowerCase()];
  while (measure(shown.join(''), KEYS.style) > 88) shown.shift();
  text(shown.join(''), 15, 110, BLACK, KEYS.style);
  fill(16 + Math.round(measure(shown.join(''), KEYS.style)), 99, 1, 12, [70, 74, 80]);
  const passed = Math.min(Math.max(placeOf(at - 5), 0), KEYS_WIDE - KEYS.shown);
  SEARCH_KEYS.forEach((key, i) => {
    const wide = key === 'Done' ? 36 : KEYS.wide;
    const x = KEYS.left + placeOf(i) - passed;
    if (x < 0 || x + wide > WIDTH) return;
    if (i === at) shape([x - 1, 115, x + wide + 1, 131], rounded(x, 116, wide - 1, 14, 3), shaded([116, [112, 180, 236]], [129, [44, 120, 206]]));
    const color = i === at ? WHITE : [40, 42, 46];
    const middle = x + (wide - 1) / 2;
    if (key === 'Delete') shape([x, 116, x + wide, 131], stroke(1.8, [[middle + 1, 119.5], [middle - 3, 123], [middle + 1, 126.5], [middle - 3, 123], [middle + 4.5, 123]]), color);
    else {
      const word = key === 'Done' ? key : key.toLowerCase();
      text(word, middle - measure(word, KEYS.style) / 2, 127, color, KEYS.style);
    }
  });
}
