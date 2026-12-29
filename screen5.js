// Draws the iPod's state for the color screens. What only the later ones show is in screen6.js and screen7.js, and what this file does
// otherwise for it follows "plain". Places and colors were measured in the screens of Apple's guide; see section 3 of docs/ipod-5g-spec.md.
import { START_LOGO } from './brands.js?v=146357921c';
import { BALL, BRICK, COLUMNS, FIELD, PADDLE } from './brick.js?v=146357921c';
import { coverOf } from './covers.js?v=146357921c';
import { BLACK, HEIGHT, WHITE, WIDTH, mix, penFor, polygon, rounded, shaded, star, stroke } from './drawing.js?v=146357921c';
import { HAS_METAL_FRONT } from './generation.js?v=146357921c';
import { VISIBLE_LINES, VISIBLE_ROWS, cableMessage, current, dateText, isPlain, noteOf, nowPlaying, rowsOf, titleOf, tuned } from './ipod.js?v=146357921c';
import { BOLT, LOCK, SPOTIFY_LOGO, clock } from './screen.js?v=146357921c';
import * as plain from './screen6.js?v=146357921c';
import { TYPING_ROWS, drawMixes, drawSign, drawTyping } from './screen7.js?v=146357921c';
import { BOLD, REGULAR, eachPixel, measure } from './smooth.js?v=146357921c';
export { HEIGHT, WIDTH };

const INK = [36, 36, 38]; // the signs beside the song
const GRAY = [140, 144, 150];
const { TITLE, ROW, LINE, SMALL, BIG } = HAS_METAL_FRONT ? plain : {
  TITLE: { size: 15.9, weight: REGULAR },
  ROW: { size: 18, weight: BOLD },
  LINE: { size: 18, weight: REGULAR },
  SMALL: { size: 15, weight: REGULAR },
  BIG: { size: 54, weight: BOLD },
};

const BAR_HIGH = 23;
const LIST_Y = HAS_METAL_FRONT ? plain.BAR_HIGH : 24;
const ROW_HEIGHT = HAS_METAL_FRONT ? 24.8 : 24;
const LINE_HEIGHT = 21;
const BASELINE = HAS_METAL_FRONT ? 16 : 18; // within a row
const MARGIN = HAS_METAL_FRONT ? 6 : 12;
const SCROLLBAR = { x: 308, wide: 12 };
const ART = { x: 14, y: 60, size: 96 };
const BARE = { x: 13, wide: 294 };
const SONG = { x: 119, wide: 191, lines: [87, 116, 145] };
const PROGRESS = { x: 19, y: 182, wide: 281, high: 14 };
const TIMES_Y = 218;
// Names too long for the screen wait, then move left, and come round again.
const SCROLL_WAIT = 2;
const SCROLL_SPEED = 45;
const SCROLL_GAP = 45;

export function draw(ipod) {
  const pen = penFor(ROW, MARGIN);
  const { words, plot, fill, shape, enlarged, text, fit, centered } = pen;
  if (!ipod.on) return words.fill(0xff000000);
  if (ipod.booting) {
    enlarged(START_LOGO, (WIDTH - START_LOGO[0].length * 1.5) / 2, 72, 1.5, [70, 72, 76]);
    return words;
  }

  const screen = current(ipod);
  const message = cableMessage(ipod);
  if (HAS_METAL_FRONT && !message) {
    const half = plain.isHalf(screen);
    if (half) plain.drawHalf(pen, ipod, screen);
    const title = screen.game ? `${screen.game.balls}    ${screen.game.score}` : ipod.settings.timeInTitle === 'On' ? timeText(ipod.now()) : titleOf(screen);
    plain.drawTitle(pen, ipod, half ? plain.HALF : WIDTH, title, (x, y) => enlarged(LOCK, x, y, 1.1, [56, 58, 62]));
  } else if (!HAS_METAL_FRONT) drawTitle();
  if (message && HAS_METAL_FRONT) plain.drawMessage(pen, titleOf({ id: 'main' }), message);
  else if (message) drawCable(message);
  else if (screen.game) drawBrick(screen.game);
  else if (screen.id === 'nowPlaying' && HAS_METAL_FRONT) plain.drawNowPlaying(pen, ipod, clock, scrolling);
  else if (screen.id === 'nowPlaying') drawNowPlaying();
  else if (screen.id === 'geniusMixes') drawMixes(pen, ipod, screen);
  else if (screen.typing) {
    drawList(rowsOf(ipod).slice(0, TYPING_ROWS), { selected: -1, top: 0 });
    drawTyping(pen, screen);
  } else if (screen.id === 'coverFlow') plain.drawFlow(pen, ipod, screen);
  else if (screen.card) plain.drawCard(pen, ipod, screen, VISIBLE_ROWS);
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
    const isHalf = HAS_METAL_FRONT && plain.isHalf(screen);
    const edge = isHalf ? plain.HALF : WIDTH;
    const wide = scrolls ? edge - SCROLLBAR.wide : edge;
    const right = wide - (scrolls ? 5 : 7);
    rows.slice(top, top + VISIBLE_ROWS).forEach((row, i) => {
      const y = Math.round(listY + 0.2 + i * ROW_HEIGHT);
      if (row.centered) return centered(row.label, y + BASELINE);
      const isSelected = !isPlain(screen) && top + i === selected;
      const color = isSelected ? WHITE : BLACK;
      if (isSelected && HAS_METAL_FRONT) fill(0, y, wide, 23, plain.rowBlue(y));
      else if (isSelected) fill(0, y, wide, ROW_HEIGHT, shaded([y, [100, 160, 234]], [y + ROW_HEIGHT - 2, [36, 100, 212]], [y + ROW_HEIGHT - 1, [44, 92, 176]]));
      const value = isHalf ? undefined : row.value; // the right half tells it
      const isCheck = HAS_METAL_FRONT && (row.onMenu || row.onMusicMenu);
      const extra = row.open ? 8 : isCheck ? 12 : value ? measure(value, ROW) : 0;
      if (isCheck) {
        if (value === 'On') shape([right - 14, y + 4, right + 1, y + 19], stroke(2.6, [[right - 11, y + 11.5], [right - 7.5, y + 15.5], [right - 1.5, y + 6.5]]), color);
      } else if (row.open && HAS_METAL_FRONT) isSelected && shape([right - 9, y + 4, right + 4, y + 19], stroke(3, [[right - 4, y + 7.4], [right + 0.7, y + 12], [right - 4, y + 16.6]]), color);
      else if (row.open) shape([right - 9, y + 4, right + 1, y + 19], stroke(2.4, [[right - 5, y + 6.3], [right - 0.7, y + 10.6], [right - 5, y + 14.9]]), color);
      else if (value) text(value, right - extra, y + BASELINE, color);
      if (isSelected && Math.floor(ipod.flash * 8) % 2) return; // just added to the On-The-Go playlist
      const left = MARGIN + (row.sign ? 19 : 0);
      if (row.sign) drawSign(pen, row.sign, MARGIN, y + 1, isSelected ? WHITE : GRAY);
      text(fit(row.label, right - left - (extra && extra + 8)), left, y + BASELINE, color);
    });
    if (scrolls) drawScrollbar(top, VISIBLE_ROWS, rows.length, wide);
  }

  function drawScrollbar(top, visible, all, x = SCROLLBAR.x) {
    const { wide } = SCROLLBAR;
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

  function drawArt(pixels, left, top, size) {
    shape([left - 6, top - 4, left + size + 6, top + size + 9], rounded(left, top + 3, size, size, 2), BLACK, 0.4, 7);
    pixels.forEach((color, i) => plot(left + (i % size), top + Math.floor(i / size), color));
  }

  // Without an area to stay in, it stands in the middle.
  function scrolling(string, y, area, style = LINE, color = BLACK) {
    const long = measure(string, style);
    const { x, wide } = area ?? (long < BARE.wide ? { x: (WIDTH - long) / 2, wide: long } : BARE);
    if (ipod.simulator.underlined) fill(x, y + 3, Math.round(Math.min(long, wide)), 1, color);
    if (long <= wide) return text(string, x, y, color, style);
    const round = long + SCROLL_GAP;
    const moved = Math.max((ipod.queue.shownFor % (SCROLL_WAIT + round / SCROLL_SPEED)) - SCROLL_WAIT, 0) * SCROLL_SPEED;
    for (const start of [x - moved, x - moved + round]) {
      if (start < x + wide) eachPixel(string, style, (dx, dy, part) => { const at = Math.round(start) + dx; if (at >= x && at < x + wide) plot(at, y + dy, color, part); });
    }
  }

  function drawNowPlaying() {
    const { queue } = ipod;
    const song = nowPlaying(ipod);
    const large = queue.art && coverOf(song, 200);
    if (large) return drawArt(large, (WIDTH - 200) / 2, 32, 200);
    const small = coverOf(song, ART.size);
    text(`${queue.index + 1} of ${queue.list.length}`, 13, 47, BLACK, LINE);
    if (small) drawArt(small, ART.x, ART.y, ART.size);
    [song.title, song.artist, song.album].forEach((line, i) => line && scrolling(line, SONG.lines[i], small === undefined ? undefined : SONG));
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
    if (HAS_METAL_FRONT) return plain.drawProgress(pen, part, false, { ...PROGRESS, y });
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
