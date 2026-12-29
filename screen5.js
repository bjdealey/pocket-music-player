// Draws the iPod's state for the color screen of the fifth generation: 320 x 240 pixels, each one word with red in its lowest byte.
// Places and colors were measured in the screens of Apple's guide; see section 3 of docs/ipod-5g-spec.md.
import { START_LOGO } from './brands.js?v=6bfee2b972';
import { BALL, BRICK, COLUMNS, FIELD, PADDLE } from './brick.js?v=6bfee2b972';
import { distance } from './clock.js?v=6bfee2b972';
import { VISIBLE_LINES, VISIBLE_ROWS, cableMessage, current, dateText, isPlain, noteOf, nowPlaying, rowsOf, titleOf, tuned } from './ipod.js?v=6bfee2b972';
import { BOLT, LOCK, SPOTIFY_LOGO, clock } from './screen.js?v=6bfee2b972';
import { BOLD, REGULAR, eachPixel, measure } from './smooth.js?v=6bfee2b972';

export const WIDTH = 320;
export const HEIGHT = 240;
const BLACK = [0, 0, 0];
const WHITE = [255, 255, 255];
const INK = [36, 36, 38]; // the signs beside the song
const GRAY = [140, 144, 150];
const TITLE = { size: 15.9, weight: REGULAR };
const ROW = { size: 18, weight: BOLD };
const LINE = { size: 18, weight: REGULAR };
const SMALL = { size: 15, weight: REGULAR };
const BIG = { size: 54, weight: BOLD };

const BAR_HIGH = 23;
const LIST_Y = 24;
const ROW_HEIGHT = 24;
const LINE_HEIGHT = 21;
const BASELINE = 18; // within a row
const MARGIN = 12;
const SCROLLBAR = { x: 308, wide: 12 };
const ART = { x: 14, y: 60, size: 96 };
const SONG = { x: 119, wide: 191, lines: [87, 116, 145] };
const PROGRESS = { x: 19, y: 182, wide: 281, high: 14 };
const TIMES_Y = 218;
// Names too long for the screen wait, then move left, and come round again.
const SCROLL_WAIT = 2;
const SCROLL_SPEED = 45;
const SCROLL_GAP = 45;

const mix = (a, b, part) => a.map((from, i) => from + (b[i] - from) * part);
// A color that changes down a shape, from place and color pairs.
const shaded = (...stops) => (x, y) => {
  const next = stops.findIndex(([at]) => at > y);
  if (next === 0) return stops[0][1];
  if (next < 0) return stops.at(-1)[1];
  const [[from, a], [to, b]] = [stops[next - 1], stops[next]];
  return mix(a, b, (y - from) / (to - from));
};
// How far a place is from a shape's edge, less than 0 inside. A polygon must bulge everywhere, with its corners going clockwise.
const polygon = (points) => (x, y) => Math.max(...points.map(([ax, ay], i) => {
  const [bx, by] = points[(i + 1) % points.length];
  return ((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / Math.hypot(bx - ax, by - ay);
}));
const rounded = (left, top, wide, high, corner) => (x, y) => {
  const [qx, qy] = [Math.abs(x - left - wide / 2) - wide / 2 + corner, Math.abs(y - top - high / 2) - high / 2 + corner];
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - corner;
};
const stroke = (width, ...lines) => (x, y) => Math.min(...lines.flatMap((line) => line.slice(1).map((end, i) => distance([x, y], line[i], end)))) - width / 2;

// Five points around a pentagon.
const star = (x, y, size) => {
  const corner = (i, far) => [x + far * Math.sin((i * Math.PI) / 5), y - far * Math.cos((i * Math.PI) / 5)];
  const inner = (i) => corner(i, size * 0.4);
  const pieces = [polygon([1, 3, 5, 7, 9].map(inner)), ...[0, 2, 4, 6, 8].map((i) => polygon([corner(i, size), inner(i + 1), inner(i - 1)]))];
  return (px, py) => Math.min(...pieces.map((away) => away(px, py)));
};

// The same picture for the same album, every time.
function artOf(album) {
  let seed = [...album].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) >>> 0, 7);
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  const color = (light) => { const hue = random() * 6; return [0, 4, 2].map((turn) => 255 * light * (0.45 + 0.55 * Math.min(Math.max(Math.abs(((hue + turn) % 6) - 3) - 1, 0), 1))); };
  const [above, below] = [color(0.95), color(0.45)];
  const discs = Array.from({ length: 5 }, () => ({ x: random(), y: random(), radius: 0.1 + random() * 0.3, ring: random() < 0.5, color: color(0.9) }));
  return (x, y) => discs.reduce((under, disc) => {
    const away = Math.hypot(x - disc.x, y - disc.y) - disc.radius;
    return mix(under, disc.color, 0.85 * Math.min(Math.max(0.5 - (disc.ring ? Math.abs(away) - 0.02 : away) * 96, 0), 1));
  }, mix(above, below, y));
}
const pictures = new Map();
function artPixels(album, size) {
  const key = `${size} ${album}`;
  if (pictures.has(key)) return pictures.get(key);
  if (pictures.size > 20) pictures.clear();
  const art = artOf(album);
  const pixels = Array.from({ length: size * size }, (_, i) => art(((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size));
  pictures.set(key, pixels);
  return pixels;
}

export function draw(ipod) {
  const words = new Uint32Array(WIDTH * HEIGHT).fill(0xffffffff);
  const bytes = new Uint8ClampedArray(words.buffer);
  const plot = (x, y, color, part = 1) => {
    if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT || part <= 0) return;
    const at = (y * WIDTH + x) * 4;
    for (let i = 0; i < 3; i++) bytes[at + i] += (color[i] - bytes[at + i]) * Math.min(part, 1);
  };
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
        plot(Math.round(left) + x, Math.round(top) + y, colorOf(color, x, y), (ink - 0.5) * scale + 0.5);
      }
    }
  };
  const text = (string, x, y, color = BLACK, style = ROW) => eachPixel(string, style, (dx, dy, part) => plot(Math.round(x) + dx, y + dy, color, part));
  const fit = (string, width, style = ROW) => {
    if (measure(string, style) <= width) return string;
    let cut = string;
    while (cut && measure(`${cut}...`, style) > width) cut = cut.slice(0, -1);
    return `${cut.trimEnd()}...`;
  };
  const centered = (string, y, style = ROW, width = WIDTH - 2 * MARGIN, color = BLACK) => {
    const fitted = fit(string, width, style);
    text(fitted, (WIDTH - measure(fitted, style)) / 2, y, color, style);
  };

  if (!ipod.on) return words.fill(0xff000000);
  if (ipod.booting) {
    enlarged(START_LOGO, (WIDTH - START_LOGO[0].length * 1.5) / 2, 72, 1.5, [70, 72, 76]);
    return words;
  }

  const screen = current(ipod);
  const message = cableMessage(ipod);
  drawTitle();
  if (message) drawCable(message);
  else if (screen.game) drawBrick(screen.game);
  else if (screen.id === 'nowPlaying') drawNowPlaying();
  else if (screen.id === 'clock') drawClock(ipod.now());
  else if (screen.id === 'calendar') drawCalendar(screen.day);
  else if (screen.id === 'contact') drawText(rowsOf(ipod), screen.top);
  else if (screen.id === 'tune') {
    centered(tuned(ipod).text, 74);
    drawBar(tuned(ipod).part, 96);
  } else drawList(rowsOf(ipod), screen);
  if (!message && noteOf(ipod)) drawNote(noteOf(ipod), screen.id === 'tune' ? 146 : LIST_Y + rowsOf(ipod).length * ROW_HEIGHT + 24);
  if (!message && screen.id === 'spotify') enlarged(SPOTIFY_LOGO, 100, 186, 1.5, BLACK);
  if (ipod.letter && !message) {
    shape([124, 84, 196, 156], rounded(124, 84, 72, 72, 10), [60, 64, 72], 0.8);
    text(ipod.letter.text, (WIDTH - measure(ipod.letter.text, BIG)) / 2, 138, WHITE, BIG);
  }
  return words;

  function drawTitle() {
    fill(0, 0, WIDTH, BAR_HIGH, shaded([0, [244, 248, 250]], [BAR_HIGH - 1, [203, 211, 214]]));
    fill(0, BAR_HIGH, WIDTH, 1, [104, 124, 146]);
    const showsTime = ipod.settings.timeInTitle === 'On' && !screen.game;
    if (screen.game && !message) {
      text(screen.game.balls, 72, 18, BLACK, TITLE);
      text(screen.game.score, 248 - measure(screen.game.score, TITLE), 18, BLACK, TITLE);
    } else centered(message ? titleOf({ id: 'main' }) : showsTime ? timeText(ipod.now()) : titleOf(screen), 18, TITLE, 210);
    if (ipod.queue && !message) {
      const blue = shaded([5, [112, 200, 250]], [17, [28, 128, 220]]);
      if (ipod.queue.playing) shape([12, 4, 27, 19], polygon([[13, 5], [26, 11.5], [13, 18]]), blue);
      else for (const x of [14, 20]) shape([x, 5, x + 5, 18], rounded(x, 5, 4, 13, 0.6), blue);
    }
    if (ipod.locked) enlarged(LOCK, 35, 4, 1.4, shaded([0, [112, 114, 120]], [14, [44, 46, 50]]));
    drawBattery();
  }

  function timeText(now) {
    const minutes = String(now.getMinutes()).padStart(2, '0');
    if (ipod.settings.time === '24-hour') return `${now.getHours()}:${minutes}`;
    return `${now.getHours() % 12 || 12}:${minutes} ${now.getHours() < 12 ? 'AM' : 'PM'}`;
  }

  function drawBattery() {
    const charging = (ipod.battery.charging || ipod.cable !== null) && ipod.battery.level < 1 || message;
    const [x, y, wide, high] = [286, 6, 23, 12];
    shape([x + wide, y + 2, x + wide + 3, y + 10], rounded(x + wide - 1, y + 3, 3, 6, 1), [120, 128, 120]);
    shape([x, y, x + wide, y + high], rounded(x, y, wide, high, 1.5), [104, 122, 98]);
    fill(x + 1, y + 1, wide - 2, high - 2, [226, 230, 226]);
    const isLow = ipod.battery.level < 0.15;
    const green = isLow ? shaded([7, [240, 150, 130]], [11, [220, 70, 50]], [16, [190, 30, 20]]) : shaded([7, [190, 240, 150]], [11, [120, 210, 70]], [12, [84, 186, 36]], [16, [130, 214, 80]]);
    fill(x + 1, y + 1, Math.max(Math.round(ipod.battery.level * (wide - 2)), 1), high - 2, green);
    if (charging) enlarged(BOLT, x + 7, y + 1, 1.05, [24, 34, 20]);
  }

  function drawList(rows, { selected, top }, listY = LIST_Y) {
    const scrolls = rows.length > VISIBLE_ROWS;
    const plain = isPlain(screen);
    const wide = scrolls ? SCROLLBAR.x : WIDTH;
    const right = wide - (scrolls ? 5 : 7);
    rows.slice(top, top + VISIBLE_ROWS).forEach((row, i) => {
      const y = listY + i * ROW_HEIGHT;
      if (row.centered) return centered(row.label, y + BASELINE);
      const isSelected = !plain && top + i === selected;
      const color = isSelected ? WHITE : BLACK;
      if (isSelected) fill(0, y, wide, ROW_HEIGHT, shaded([y, [100, 160, 234]], [y + ROW_HEIGHT - 2, [36, 100, 212]], [y + ROW_HEIGHT - 1, [44, 92, 176]]));
      const extra = row.open ? 8 : row.value ? measure(row.value) : 0;
      if (row.open) shape([right - 9, y + 4, right + 1, y + 19], stroke(2.4, [[right - 5, y + 6.3], [right - 0.7, y + 10.6], [right - 5, y + 14.9]]), color);
      else if (row.value) text(row.value, right - extra, y + BASELINE, color);
      if (isSelected && Math.floor(ipod.flash * 8) % 2) return; // just added to the On-The-Go playlist
      text(fit(row.label, right - MARGIN - (extra && extra + 8)), MARGIN, y + BASELINE, color);
    });
    if (scrolls) drawScrollbar(top, VISIBLE_ROWS, rows.length);
  }

  function drawScrollbar(top, visible, all) {
    const { x, wide } = SCROLLBAR;
    const high = HEIGHT - LIST_Y;
    fill(x, LIST_Y, wide, high, (px) => mix([206, 210, 216], [244, 246, 248], Math.min((px - x) / 6, 1)));
    const thumb = Math.max(Math.round((high * visible) / all), 16);
    const y = LIST_Y + Math.round(((high - thumb) * top) / (all - visible));
    shape([x, y, x + wide, y + thumb], rounded(x + 1, y + 1, wide - 2, thumb - 2, 4), (px) => mix([126, 182, 244], [36, 104, 214], Math.abs(px - x - 4) / 7));
  }

  function drawNote(note, y) {
    const lines = [''];
    for (const word of note.split(' ')) {
      const longer = `${lines.at(-1)} ${word}`.trim();
      if (measure(longer, SMALL) <= WIDTH - 2 * MARGIN) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    lines.forEach((line, i) => text(line, MARGIN, y + i * 19, BLACK, SMALL));
  }

  function drawText(lines, top) {
    const scrolls = lines.length > VISIBLE_LINES;
    const right = scrolls ? SCROLLBAR.x - 5 : WIDTH - 7;
    let y = LIST_Y + 18;
    for (const { label, value, bold, space } of lines.slice(top, top + VISIBLE_LINES)) {
      if (space) y += 5;
      const style = bold ? ROW : LINE;
      text(label, MARGIN, y, BLACK, style);
      if (value) text(value, right - measure(value, LINE), y, BLACK, LINE);
      y += LINE_HEIGHT;
    }
    if (scrolls) drawScrollbar(top, VISIBLE_LINES, lines.length);
  }

  // A red barred circle, 87 px across, with the message under it.
  function drawCable({ text: words_ }) {
    const [x, y] = [161, 107];
    const barred = (px, py) => {
      const far = Math.hypot(px - x, py - y);
      return Math.min(Math.abs(far - 37.5) - 6, Math.max(Math.abs((px - x) - (py - y)) * Math.SQRT1_2 - 5, far - 36));
    };
    const box = [x - 50, y - 48, x + 50, y + 54];
    shape(box, (px, py) => barred(px, py - 2), BLACK, 0.35, 5);
    shape(box, barred, shaded([y - 44, [250, 34, 72]], [y, [214, 18, 48]], [y + 44, [158, 4, 14]]));
    centered(words_, 192);
  }

  // A plain dial: the guide names the clock but shows no picture of it.
  function drawClock(now) {
    const [x, y, radius] = [WIDTH / 2, 98, 62];
    const isNight = now.getHours() < 6 || now.getHours() >= 18;
    const [face, ink] = isNight ? [[34, 36, 42], WHITE] : [[250, 250, 250], [30, 32, 36]];
    const box = [x - 70, y - 68, x + 70, y + 72];
    const disc = (size) => (px, py) => Math.hypot(px - x, py - y) - size;
    shape(box, (px, py) => disc(radius)(px, py - 2), BLACK, 0.4, 6);
    shape(box, disc(radius), shaded([y - radius, [214, 218, 224]], [y + radius, [128, 134, 144]]));
    shape(box, disc(radius - 4), face);
    const reach = (turns, length) => [x + length * Math.sin(turns * 2 * Math.PI), y - length * Math.cos(turns * 2 * Math.PI)];
    const hand = (width, from, to, color) => shape([[from, to].map(([at]) => at), [from, to].map(([, at]) => at)].flatMap((ends, i, all) => (i ? [] : [Math.min(...ends), Math.min(...all[1]), Math.max(...ends), Math.max(...all[1])])).map((at, i) => Math.round(at) + (i < 2 ? -4 : 4)), stroke(width, [from, to]), color);
    for (let hour = 0; hour < 12; hour++) hand(hour % 3 ? 1.5 : 3, reach(hour / 12, 48), reach(hour / 12, 54), ink);
    const [seconds, minutes] = [now.getSeconds() / 60, now.getMinutes() / 60];
    hand(4.5, reach((now.getHours() + minutes) / 12 + 0.5, 8), reach((now.getHours() + minutes) / 12, 30), ink);
    hand(3.2, reach(minutes + 0.5, 8), reach(minutes, 47), ink);
    hand(1.4, reach(seconds + 0.5, 12), reach(seconds, 50), [220, 40, 30]);
    shape(box, disc(3), [220, 40, 30]);
    centered(`${timeText(now)}, ${dateText(now)}`, 190, LINE);
    drawList(rowsOf(ipod), screen, HEIGHT - ROW_HEIGHT * rowsOf(ipod).length - 4);
  }

  function drawCalendar(day) {
    const [left, top, wide, high] = [13, 48, 42, 32];
    const DAYS = { ...SMALL, weight: BOLD };
    [...'SMTWTFS'].forEach((letter, i) => text(letter, left + i * wide + (wide - measure(letter, DAYS)) / 2, 42, GRAY, DAYS));
    const month = [day.getFullYear(), day.getMonth()];
    const first = new Date(...month, 1).getDay();
    const days = new Date(month[0], month[1] + 1, 0).getDate();
    for (let date = 1; date <= days; date++) {
      const cell = first + date - 1;
      const [x, y] = [left + (cell % 7) * wide, top + Math.floor(cell / 7) * high];
      const isSelected = date === day.getDate();
      fill(x, y, wide + 1, high + 1, [196, 202, 210]);
      fill(x + 1, y + 1, wide - 1, high - 1, isSelected ? shaded([y, [100, 160, 234]], [y + high, [36, 100, 212]]) : WHITE);
      text(date, x + (wide - measure(date, SMALL)) / 2, y + 21, isSelected ? WHITE : BLACK, SMALL);
    }
  }

  function drawArt(album, left, top, size) {
    shape([left - 6, top - 4, left + size + 6, top + size + 9], rounded(left, top + 3, size, size, 2), BLACK, 0.4, 7);
    artPixels(album, size).forEach((color, i) => plot(left + (i % size), top + Math.floor(i / size), color));
  }

  function scrolling(string, y) {
    const { x, wide } = SONG;
    const long = measure(string, LINE);
    if (ipod.simulator.underlined) fill(x, y + 3, Math.round(Math.min(long, wide)), 1, BLACK);
    if (long <= wide) return text(string, x, y, BLACK, LINE);
    const round = long + SCROLL_GAP;
    const moved = Math.max((ipod.queue.shownFor % (SCROLL_WAIT + round / SCROLL_SPEED)) - SCROLL_WAIT, 0) * SCROLL_SPEED;
    for (const start of [x - moved, x - moved + round]) {
      if (start < x + wide) eachPixel(string, LINE, (dx, dy, part) => { const at = Math.round(start) + dx; if (at >= x && at < x + wide) plot(at, y + dy, BLACK, part); });
    }
  }

  function drawNowPlaying() {
    const { queue } = ipod;
    const song = nowPlaying(ipod);
    if (queue.art) return drawArt(song.album ?? song.title, (WIDTH - 200) / 2, 32, 200);
    text(`${queue.index + 1} of ${queue.list.length}`, 13, 47, BLACK, LINE);
    drawArt(song.album ?? song.title, ART.x, ART.y, ART.size);
    [song.title, song.artist, song.album].forEach((line, i) => line && scrolling(line, SONG.lines[i]));
    if (ipod.settings.repeat !== 'Off') drawRepeat(252, 33);
    if (ipod.settings.shuffle !== 'Off') drawShuffle(280, 33);

    if (ipod.volumeBar) return drawBar(ipod.volume / 100, PROGRESS.y);
    if (queue.rating) {
      const stars = ipod.ratings.get(song) ?? 0;
      for (let i = 0; i < 5; i++) {
        const x = 88 + i * 30;
        if (i < stars) shape([x, 178, x + 23, 201], star(x + 11.5, 190, 11), shaded([179, [100, 160, 234]], [200, [36, 100, 212]]));
        else shape([x + 6, 187, x + 17, 198], (px, py) => Math.hypot(px - x - 11, py - 192) - 3, GRAY);
      }
      return;
    }
    drawBar(queue.seconds / song.seconds, PROGRESS.y, queue.scrubbing);
    const left = `-${clock(song.seconds - Math.floor(queue.seconds))}`;
    text(clock(queue.seconds), PROGRESS.x, TIMES_Y, BLACK, LINE);
    text(left, PROGRESS.x + PROGRESS.wide - measure(left, LINE), TIMES_Y, BLACK, LINE);
  }

  function drawRepeat(x, y) {
    const box = [x - 1, y - 2, x + 23, y + 17];
    shape(box, stroke(3, [[x + 2.5, y + 9], [x + 2.5, y + 6], [x + 5, y + 3.5], [x + 15, y + 3.5]], [[x + 18.5, y + 6], [x + 18.5, y + 9], [x + 16, y + 11.5], [x + 6, y + 11.5]]), INK);
    shape(box, polygon([[x + 14, y - 1], [x + 20, y + 3.5], [x + 14, y + 8]]), INK);
    shape(box, polygon([[x + 7, y + 7], [x + 7, y + 16], [x + 1, y + 11.5]]), INK);
    if (ipod.settings.repeat === 'One') text('1', x + 7, y + 13, [36, 100, 212], { size: 14, weight: BOLD });
  }

  function drawShuffle(x, y) {
    const box = [x - 1, y - 2, x + 24, y + 17];
    shape(box, stroke(2.8, [[x + 1.4, y + 3.5], [x + 5, y + 3.5], [x + 13, y + 11.5], [x + 16, y + 11.5]], [[x + 1.4, y + 11.5], [x + 5, y + 11.5], [x + 13, y + 3.5], [x + 16, y + 3.5]]), INK);
    for (const middle of [y + 3.5, y + 11.5]) shape(box, polygon([[x + 15, middle - 4.5], [x + 21.5, middle], [x + 15, middle + 4.5]]), INK);
  }

  // How far along something is: a song, the volume or one of the simulator's values.
  function drawBar(part, y, scrubbing = false) {
    const { x, wide, high } = PROGRESS;
    fill(x, y + high, wide, 3, shaded([y + high, [186, 188, 192]], [y + high + 2, [240, 240, 242]]));
    fill(x, y, wide, high, shaded([y, [226, 228, 230]], [y + 5, [238, 238, 240]], [y + 6, [212, 214, 218]], [y + 8, [240, 241, 242]], [y + high - 1, [250, 250, 250]]));
    const done = Math.round(Math.min(Math.max(part, 0), 1) * wide);
    if (scrubbing) {
      const at = Math.min(Math.max(x + done, x + 8), x + wide - 8);
      return shape([at - 9, y - 2, at + 10, y + high + 2], polygon([[at, y - 1.5], [at + 8.5, y + 7], [at, y + 15.5], [at - 8.5, y + 7]]), shaded([y, [126, 190, 248]], [y + high, [36, 104, 214]]));
    }
    const blue = shaded([y, [150, 206, 250]], [y + 5, [128, 196, 252]], [y + 6, [92, 172, 242]], [y + 8, [130, 198, 250]], [y + high - 1, [170, 220, 254]]);
    fill(x, y, done, high, (px, py) => mix(blue(px, py), WHITE, 0.12 + 0.12 * Math.sin((px - x) * 0.55)));
  }

  function drawBrick({ bricks, paddle, ball, balls }) {
    const [across, down] = [WIDTH / FIELD.width, (HEIGHT - LIST_Y) / FIELD.height];
    const block = (left, top, wide, high, color) => shape([Math.floor(left * across), Math.floor(LIST_Y + top * down), Math.ceil((left + wide) * across), Math.ceil(LIST_Y + (top + high) * down)], rounded(left * across, LIST_Y + top * down, wide * across, high * down, 1), color);
    fill(0, LIST_Y, WIDTH, HEIGHT - LIST_Y, shaded([LIST_Y, [232, 240, 250]], [HEIGHT, [176, 200, 232]]));
    bricks.forEach((whole, i) => {
      const row = Math.floor(i / COLUMNS);
      if (whole) block(BRICK.left + (i % COLUMNS) * BRICK.width, BRICK.top + row * BRICK.height, BRICK.width - 2, BRICK.height - 3, row ? [70, 160, 60] : [214, 60, 50]);
    });
    block(paddle, PADDLE.y, PADDLE.width, PADDLE.height, [40, 90, 190]);
    if (balls) block(ball.x, ball.y, BALL, BALL, [40, 44, 50]);
    else centered('Game Over', 140);
  }
}
