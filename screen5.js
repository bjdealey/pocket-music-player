// Draws the iPod's state for the color screens. What only the later ones show is in screen6.js and screen7.js, and what this file does
// otherwise for it follows "plain". Places and colors were measured in the screens of Apple's guide; see section 3 of docs/ipod-5g-spec.md.
// The iPod photo and the nano have the same look on smaller screens, with places of their own; see section 3 of docs/ipod-photo-spec.md and
// of docs/ipod-nano-spec.md. What only the nanos show is in screennano.js,
// and what only the later ones show in screennano3.js, screennano4.js and screennano5.js. What stands beside the menus is in panels.js.
import { START_LOGO } from './brands.js?v=773474a659';
import { BALL, BRICK, COLUMNS, FIELD, PADDLE } from './brick.js?v=773474a659';
import { coverOf } from './covers.js?v=773474a659';
import { BLACK, HEIGHT, WHITE, WIDTH, mix, penFor, polygon, rounded, shaded, star, stroke } from './drawing.js?v=773474a659';
import { HAS_METAL_FRONT, HAS_PHOTOS, IS_NANO, IS_NANO_2, IS_NANO_3, IS_NANO_5, IS_CURVED, IS_PHOTO } from './generation.js?v=773474a659';
import { PHOTOS_ACROSS, PHOTOS_DOWN, VISIBLE_CLOCKS, VISIBLE_LINES, VISIBLE_ROWS, cableMessage, current, dateText, hasSide, isPlain, isTall, noteOf, nowPlaying, rowsOf, rowsShown, sayingOf, sideOf, timeText, titleOf, tuned } from './ipod.js?v=773474a659';
import { BOLT, LOCK, SPOTIFY_LOGO, clock } from './screen.js?v=773474a659';
import { drawBeside } from './panels.js?v=773474a659';
import * as plain from './screen6.js?v=773474a659';
import { drawPause, drawPhoto, drawThumbs } from './screenphoto.js?v=773474a659';
import * as nano from './screennano.js?v=773474a659';
import * as short from './screennano3.js?v=773474a659';
import * as tall from './screennano4.js?v=773474a659';
import * as own from './screennano5.js?v=773474a659';
import * as last from './screen7.js?v=773474a659';
import { BANNER_SECONDS, PANEL_SECONDS, changeBanner, changeSide, closeDoors, openDoors, pushMenu, slideList, swung } from './slide.js?v=773474a659';
import { BOLD, REGULAR, eachPixel, measure } from './smooth.js?v=773474a659';
export { HEIGHT, WIDTH };

const THUMBS = PHOTOS_DOWN * PHOTOS_ACROSS; // small photos on one screen
const INK = [36, 36, 38]; // the signs beside the song
const GRAY = [140, 144, 150];
const { TITLE, ROW, LINE, SMALL, BIG } = HAS_METAL_FRONT ? plain : IS_NANO ? {
  TITLE: { size: 14.2, weight: REGULAR },
  ROW: { size: 13.8, weight: BOLD },
  LINE: { size: 14, weight: BOLD },
  SMALL: { size: 12.5, weight: REGULAR },
  BIG: { size: 42, weight: BOLD },
} : IS_PHOTO ? {
  TITLE: { size: 15.9, weight: REGULAR },
  ROW: { size: 15, weight: BOLD },
  LINE: { size: 15, weight: BOLD },
  SMALL: { size: 13.5, weight: REGULAR },
  BIG: { size: 54, weight: BOLD },
} : {
  TITLE: { size: 15.9, weight: REGULAR },
  ROW: { size: 18, weight: BOLD },
  LINE: { size: 18, weight: REGULAR },
  SMALL: { size: 15, weight: REGULAR },
  BIG: { size: 54, weight: BOLD },
};

const PROSE = HAS_PHOTOS && !HAS_METAL_FRONT ? { ...LINE, weight: REGULAR } : LINE; // contacts and notes

const BAR_HIGH = IS_NANO ? 17 : IS_PHOTO ? 21 : 23;
const LIST_Y = HAS_METAL_FRONT ? plain.BAR_HIGH : BAR_HIGH + 1;
const ROW_HEIGHT = IS_CURVED ? 30 : IS_NANO ? 19 : IS_PHOTO ? 22 : IS_NANO_3 ? 24.4 : HAS_METAL_FRONT ? 24.8 : 24;
const LINE_HEIGHT = IS_NANO ? 17 : IS_PHOTO ? 19 : 21;
const BASELINE = IS_CURVED ? 21 : IS_NANO ? 14 : HAS_METAL_FRONT || IS_PHOTO ? 16 : 18; // within a row
const MARGIN = IS_NANO ? 5 : HAS_METAL_FRONT || IS_PHOTO ? 6 : 12;
const SCROLLBAR = IS_NANO ? { x: 168, wide: 8 } : IS_CURVED ? { x: 228, wide: 12 } : IS_PHOTO ? { x: 210, wide: 10 } : { x: 308, wide: 12 };
// In the title: how much nearer its signs are to the corner than on the fifth, where the battery lies and its size, how much room the
// title has, and where a game's two numbers are.
const BAR = IS_NANO ? { left: 6, up: 2, baseline: 13, wide: 124, battery: 152, cell: [18, 10], balls: 40, score: 140 } : IS_PHOTO ? { left: 6, up: 1, baseline: 16, wide: 150, battery: 191, cell: [23, 12], balls: 40, score: 180 } : { left: 0, up: 0, baseline: 18, wide: 210, battery: 286, cell: [23, 12], balls: 72, score: 248 };
// Now Playing: the song's place in the list, the signs, the cover alone and small, the three lines beside it or without it, and the time.
const PLACE = IS_NANO ? [8, 33] : IS_PHOTO ? [9, 43] : [13, 47];
const SIGNS = IS_NANO ? { repeat: 139, shuffle: 154, y: 24, scale: 0.65 } : IS_PHOTO ? { repeat: 179, shuffle: 196, y: 33, scale: 0.7 } : { repeat: 252, shuffle: 280, y: 33, scale: 1 };
const LARGE = IS_NANO ? { size: 106, y: 22 } : IS_PHOTO ? { size: 146, y: 26 } : { size: 200, y: 32 };
const ART = IS_NANO ? { x: 8, y: 42, size: 45 } : IS_PHOTO ? { x: 9, y: 60, size: 55 } : { x: 14, y: 60, size: 96 };
const BARE = IS_CURVED ? { x: 10, wide: 220 } : IS_NANO ? { x: 8, wide: 160 } : IS_PHOTO ? { x: 9, wide: 202 } : { x: 13, wide: 294 };
const SONG = IS_NANO ? { x: 58, wide: 111, lines: [51, 69, 87] } : IS_PHOTO ? { x: 73, wide: 139, lines: [76, 98, 119] } : { x: 119, wide: 191, lines: [87, 116, 145] };
const PROGRESS = IS_CURVED ? { x: 20, y: 140, wide: 200, high: 14 } : IS_NANO ? { x: 9, y: 103, wide: 158, high: 10 } : IS_PHOTO ? { x: 9, y: 140, wide: 203, high: 11 } : { x: 19, y: 182, wide: 281, high: 14 };
const TIMES_Y = IS_NANO ? 128 : IS_PHOTO ? 170 : 218;
const STARS = IS_NANO ? { x: 24, y: 98, apart: 26 } : IS_PHOTO ? { x: 46, y: 139, apart: 26 } : { x: 88, y: 178, apart: 30 };
// The other screens.
const TUNE = IS_CURVED ? { value: 120, bar: 140, note: 190 } : IS_NANO ? { value: 48, bar: 58, note: 86 } : IS_PHOTO ? { value: 56, bar: 72, note: 108 } : { value: 74, bar: 96, note: 146 };
const BARRED = IS_NANO ? { x: 88, y: 66, text: 126 } : IS_PHOTO ? { x: 110, y: 82, text: 160 } : { x: 161, y: 107, text: 192 };
const ARROW = IS_NANO ? { y: 9, long: 3.5, width: 2 } : { y: 10.6, long: 4.3, width: 2.4 }; // beside a row that opens a page
const NOTE_HIGH = IS_NANO ? 14 : 19;
const DIAL = IS_CURVED ? { y: 120, radius: 62, date: 220 } : IS_PHOTO ? { y: 74, radius: 44, date: 138 } : { y: 98, radius: 62, date: 190 };
const MONTH = IS_CURVED ? { left: 1, top: 48, wide: 34, high: IS_NANO_5 ? 50 : 40, letters: 40, number: 25 } : IS_NANO ? { left: 4, top: 33, wide: 24, high: 16, letters: 30, number: 12 } : IS_PHOTO ? { left: 5, top: 42, wide: 30, high: 22, letters: 37, number: 16 } : { left: 13, top: 48, wide: 42, high: 32, letters: 42, number: 21 };
const LETTER = IS_CURVED ? [84, HEIGHT / 2 - 36, 72] : IS_NANO ? [60, 47, 56] : [124, 84, 72]; // its box: left, top and size
const LOGO_Y = IS_CURVED ? HEIGHT / 2 - 50 : IS_NANO ? 25 : IS_PHOTO ? 47 : 72;
// Names too long for the screen wait, then move left, and come round again.
const SCROLL_WAIT = 2;
const SCROLL_SPEED = 45;
const SCROLL_GAP = 45;

const shortDate = (date) => [date.getDate(), dateText(date).slice(0, 3), date.getFullYear()].join(' ');

export function draw(ipod) {
  const screen = current(ipod);
  if (!ipod.on || ipod.booting || cableMessage(ipod)) return drawPage(ipod);
  const { slide } = ipod;
  const isHalf = (state) => !IS_CURVED && hasSide(state);
  const pictures = (state) => { const { kind } = sideOf(state); return ['songs', 'photos'].includes(kind) && kind; };
  if (!slide) {
    const { side } = screen;
    const words = drawPage(ipod);
    if (!ipod.animated || !hasSide(ipod) || !side || side.was === side.at || side.seconds >= (IS_CURVED ? BANNER_SECONDS : PANEL_SECONDS)) return words;
    const before = { ...ipod, stack: [...ipod.stack.slice(0, -1), { ...screen, side: { ...side, at: side.was } }] };
    if (sideOf(before).kind !== sideOf(ipod).kind) before.artSeconds = ipod.artWas;
    if (IS_CURVED) changeBanner(words, drawPage(before), words.slice(), side.seconds, tall.PREVIEW.y);
    else changeSide(words, drawPage(before), words.slice(), side.seconds, plain.HALF, pictures(before), pictures(ipod));
    return words;
  }
  const { from } = slide;
  if (current(from).card) {
    const pen = penFor(ROW, MARGIN);
    plain.drawTitle(pen, from, WIDTH, titleOf(current(from)), drawLock(pen));
    plain.drawSwing(pen, from, swung(slide), clock);
    return pen.words;
  }
  if (screen.id === 'coverFlow' && current(from).id === 'nowPlaying') return drawPage(ipod);
  const isClosing = current(from).id === 'coverFlow';
  const old = slide.picture ??= drawPage(isClosing ? { ...from, slide: { seconds: 0 } } : from); // the albums without their names
  const next = drawPage(ipod);
  if (screen.id === 'coverFlow') return openDoors(old, next, slide, plain.HALF, plain.BAR_HIGH);
  if (isClosing) return closeDoors(old, next, slide, plain.HALF, plain.BAR_HIGH);
  const [was, is] = [isHalf(from), isHalf(ipod)];
  if (was !== is) return pushMenu(old, next, slide, plain.HALF, was);
  const words = slideList(old, next, slide, HAS_METAL_FRONT ? plain.BAR_HIGH : BAR_HIGH + 1, is ? plain.HALF : WIDTH);
  if (is) changeSide(words, old, next, slide.seconds, plain.HALF, pictures(from), pictures(ipod));
  return words;
}

const drawLock = ({ enlarged }) => (x, y) => enlarged(LOCK, x, y, 1.1, [56, 58, 62]);

function drawPage(ipod) {
  const isSideways = IS_CURVED && ipod.on && !ipod.booting && !cableMessage(ipod) && (current(ipod).id === 'coverFlow' || Boolean(current(ipod).card));
  const pen = penFor(ROW, MARGIN, isSideways);
  const { words, plot, fill, shape, enlarged, text, fit, centered } = pen;
  if (!ipod.on) return words.fill(0xff000000);
  if (ipod.booting) {
    enlarged(START_LOGO, (WIDTH - START_LOGO[0].length * 1.5) / 2, LOGO_Y, 1.5, [70, 72, 76]);
    return words;
  }

  const screen = current(ipod);
  if (['photo', 'slides'].includes(screen.id) && !cableMessage(ipod)) {
    drawPhoto(pen, screen);
    if (screen.playing === false) drawPause(pen);
    return words;
  }
  const message = cableMessage(ipod);
  if (IS_NANO_3 && screen.id === 'about' && !message) {
    short.drawAbout(pen, ipod);
    return words;
  }
  if (IS_CURVED && !message) {
    if (screen.id === 'about') return tall.drawAbout(pen, ipod), words;
    if (['commands', 'radioChoices', 'memoChoices'].includes(screen.id)) {
      words.set(draw({ ...ipod, stack: ipod.stack.slice(0, -1) }));
      return tall.drawCommands(pen, ipod, screen, ROW_HEIGHT), words;
    }
    if (IS_NANO_5 && own.drawOwn(pen, ipod, clock, scrolling)) return words;
    if (screen.id === 'nowPlaying') return tall.drawNowPlaying(pen, ipod, clock, scrolling), words;
  }
  if (HAS_METAL_FRONT && !message) {
    const half = !IS_CURVED && hasSide(ipod);
    if (half) drawBeside(pen, ipod);
    const title = screen.game ? `${screen.game.balls}    ${screen.game.score}` : ipod.settings.timeInTitle === 'On' ? timeText(ipod, ipod.now()) : titleOf(screen);
    plain.drawTitle(pen, ipod, half ? plain.HALF : isSideways ? HEIGHT : WIDTH, isSideways || IS_NANO_5 && ipod.locked ? '' : title, (x, y) => enlarged(LOCK, IS_NANO_5 && !isSideways ? 8 : x, y, 1.1, [56, 58, 62]));
    if (ipod.walk?.on) tall.drawShoe(pen.shape, (isSideways ? HEIGHT : WIDTH) - 70, 5, [84, 86, 90]);
    if (isSideways && !IS_NANO_5) plain.drawBarSigns(pen, ipod.settings);
    if (isSideways) centered(IS_NANO_5 ? timeText(ipod, ipod.now()) : titleOf(ipod.stack.at(screen.card ? -2 : -1)), 14, TITLE, 200);
  } else if (!HAS_METAL_FRONT) drawTitle();
  if (message && IS_CURVED) tall.drawMessage(pen, titleOf({ id: 'main' }), message, ipod.battery);
  else if (message && HAS_METAL_FRONT) plain.drawMessage(pen, titleOf({ id: 'main' }), message);
  else if (message) drawCable(message);
  else if (screen.game) drawBrick(screen.game);
  else if (screen.id === 'nowPlaying' && HAS_METAL_FRONT) plain.drawNowPlaying(pen, ipod, clock, scrolling);
  else if (screen.id === 'nowPlaying') drawNowPlaying();
  else if (screen.id === 'geniusMixes') last.drawMixes(pen, ipod, screen);
  else if (screen.typing) {
    const { TYPING_ROWS, drawTyping } = IS_NANO_2 ? nano : last;
    drawList(rowsOf(ipod).slice(0, TYPING_ROWS), { selected: -1, top: 0 });
    drawTyping(pen, screen);
  } else if (screen.id === 'coverFlow') plain.drawFlow(pen, ipod, screen, scrolling, clock);
  else if (screen.card) plain.drawFlow(pen, ipod, ipod.stack.at(-2) ?? screen, scrolling, clock, { card: screen, turned: screen.turned });
  else if (isTall(screen)) {
    const all = rowsOf(ipod).length;
    const scrolls = all > rowsShown(screen);
    tall.drawSongs(pen, ipod, screen, scrolls ? SCROLLBAR.x : WIDTH);
    if (scrolls) drawScrollbar(screen.top, rowsShown(screen), all);
  } else if (IS_CURVED && screen.id === 'main') drawMain();
  else if (screen.id === 'clock' && IS_NANO) {
    const rows = rowsOf(ipod).length;
    const scrolls = rows > VISIBLE_CLOCKS;
    nano.drawClocks(pen, ipod, screen, LIST_Y, scrolls ? SCROLLBAR.x : WIDTH);
    if (scrolls) drawScrollbar(screen.top, VISIBLE_CLOCKS, rows);
  } else if (screen.id === 'timer') nano.drawTimer(pen, ipod, screen, LIST_Y);
  else if (screen.id === 'code') nano.drawCode(pen, screen, LIST_Y, ipod.flash > 0);
  else if (screen.id === 'alarmTime') centered(sayingOf(ipod), 78, { size: 28, weight: BOLD });
  else if (screen.id === 'clock') drawClock(ipod.now());
  else if (screen.id === 'calendar') drawCalendar(screen.day);
  else if (screen.id === 'contact') drawText(rowsOf(ipod), screen.top);
  else if (screen.id === 'tune') {
    centered(tuned(ipod).text, TUNE.value);
    drawBar(tuned(ipod).part, TUNE.bar);
  } else if (screen.id === 'thumbs') {
    drawThumbs(pen, screen, LIST_Y);
    if (!IS_CURVED || screen.photos.length > THUMBS) drawScrollbar(Math.min(screen.top, Math.max(screen.photos.length - THUMBS, 0)), THUMBS, Math.max(screen.photos.length, THUMBS + 1));
  } else drawList(rowsOf(ipod), screen);
  if (!message && noteOf(ipod)) drawNote(noteOf(ipod), screen.id === 'tune' ? TUNE.note : LIST_Y + rowsOf(ipod).length * ROW_HEIGHT + NOTE_HIGH + 5);
  if (!message && screen.id === 'spotify') enlarged(SPOTIFY_LOGO, WIDTH / 2 - (IS_NANO ? 40 : 60), HEIGHT - (IS_NANO ? 30 : 54), IS_NANO ? 1 : 1.5, BLACK);
  if (ipod.letter && !message && screen.id !== 'coverFlow') {
    const [left, top, size] = LETTER;
    shape([left, top, left + size, top + size], rounded(left, top, size, size, 10), [60, 64, 72], 0.8);
    text(ipod.letter.text, (WIDTH - measure(ipod.letter.text, BIG)) / 2, top + size * 0.75, WHITE, BIG);
  }
  return words;

  function drawTitle() {
    fill(0, 0, WIDTH, BAR_HIGH, shaded([0, [244, 248, 250]], [BAR_HIGH - 1, [203, 211, 214]]));
    fill(0, BAR_HIGH, WIDTH, 1, [104, 124, 146]);
    const showsTime = ipod.settings.timeInTitle === 'On' && !screen.game;
    if (screen.game && !message) {
      text(screen.game.balls, BAR.balls, BAR.baseline, BLACK, TITLE);
      text(screen.game.score, BAR.score - measure(screen.game.score, TITLE), BAR.baseline, BLACK, TITLE);
    } else centered(message ? titleOf({ id: 'main' }) : showsTime ? timeText(ipod, ipod.now()) : IS_NANO && screen.id === 'clock' ? shortDate(ipod.now()) : titleOf(screen), BAR.baseline, TITLE, BAR.wide);
    if (ipod.queue && !message) {
      const blue = shaded([5, [112, 200, 250]], [17, [28, 128, 220]]);
      const [left, up] = [BAR.left, BAR.up];
      if (ipod.queue.playing) shape([12 - left, 4 - up, 27 - left, 19 - up], polygon([[13 - left, 5 - up], [26 - left, 11.5 - up], [13 - left, 18 - up]]), blue);
      else for (const x of [14 - left, 20 - left]) shape([x, 5 - up, x + 5, 18 - up], rounded(x, 5 - up, 4, 13, 0.6), blue);
    }
    if (screen.id === 'code' && !ipod.queue && !message) enlarged(nano.KEY, 7, 6, 1, [84, 106, 130]);
    if (ipod.locked) enlarged(LOCK, 35 - 1.5 * BAR.left, 4 - BAR.up, 1.4, shaded([0, [112, 114, 120]], [14, [44, 46, 50]]));
    drawBattery();
  }

  function drawBattery() {
    const charging = (ipod.battery.charging || ipod.cable !== null) && ipod.battery.level < 1 || message;
    const [x, y, wide, high] = [BAR.battery, 6 - BAR.up, ...BAR.cell];
    shape([x + wide, y + 2, x + wide + 3, y + high - 2], rounded(x + wide - 1, y + 3, 3, high - 6, 1), [120, 128, 120]);
    shape([x, y, x + wide, y + high], rounded(x, y, wide, high, 1.5), [104, 122, 98]);
    fill(x + 1, y + 1, wide - 2, high - 2, [226, 230, 226]);
    const isLow = ipod.battery.level < 0.15;
    const green = isLow ? shaded([7, [240, 150, 130]], [11, [220, 70, 50]], [16, [190, 30, 20]]) : shaded([7, [190, 240, 150]], [11, [120, 210, 70]], [12, [84, 186, 36]], [16, [130, 214, 80]]);
    fill(x + 1, y + 1, Math.max(Math.round(ipod.battery.level * (wide - 2)), 1), high - 2, green);
    if (charging) enlarged(BOLT, x + (wide - 9) / 2, y + 1, (1.05 * high) / 12, [24, 34, 20]);
  }

  // The fourth and the fifth nano's, with pictures under it unless they are turned off.
  function drawMain() {
    const rows = rowsOf(ipod);
    if (ipod.settings.previewPanel === 'Off') return drawList(rows, { selected: screen.selected, top: Math.min(screen.top, Math.max(rows.length - VISIBLE_ROWS, 0)) }, LIST_Y, VISIBLE_ROWS, ROW_HEIGHT, tall.MENU);
    drawList(rows, screen, LIST_Y, rowsShown(screen), (tall.PREVIEW.y - LIST_Y) / rowsShown(screen), tall.MENU);
    tall.drawPreview(pen, ipod, sideOf(ipod));
  }

  function drawList(rows, { selected, top }, listY = LIST_Y, visible = VISIBLE_ROWS, rowHigh = ROW_HEIGHT, look = ROW) {
    const scrolls = rows.length > visible;
    const isHalf = !IS_CURVED && hasSide(ipod);
    const edge = isHalf ? plain.HALF : WIDTH;
    const wide = scrolls ? edge - SCROLLBAR.wide : edge;
    const right = wide - (scrolls ? 5 : 7) - (IS_PHOTO ? 2 : IS_NANO ? -2 : 0);
    rows.slice(top, top + visible).forEach((row, i) => {
      const y = Math.round(listY + 0.2 + i * rowHigh);
      const down = IS_CURVED ? y + 3 : y; // of the signs at the right
      if (row.centered) return centered(row.label, y + BASELINE);
      const isSelected = !isPlain(screen) && top + i === selected;
      const color = isSelected ? WHITE : BLACK;
      if (isSelected && IS_CURVED) fill(0, y, wide, 30, tall.rowBlue(y));
      else if (isSelected && HAS_METAL_FRONT) fill(0, y, wide, 23, plain.rowBlue(y));
      else if (isSelected) fill(0, y, wide, ROW_HEIGHT, shaded([y, [100, 160, 234]], [y + ROW_HEIGHT - 2, [36, 100, 212]], [y + ROW_HEIGHT - 1, [44, 92, 176]]));
      const { value } = row;
      const small = isHalf || IS_CURVED ? TITLE : ROW;
      const isCheck = HAS_METAL_FRONT && (row.onMenu || row.onMusicMenu);
      const extra = row.open ? 8 : isCheck ? 12 : value ? measure(value, small) : 0;
      if (isCheck) {
        if (value === 'On') shape([right - 14, down + 4, right + 1, down + 19], stroke(2.6, [[right - 11, down + 11.5], [right - 7.5, down + 15.5], [right - 1.5, down + 6.5]]), color);
      } else if (row.open && HAS_METAL_FRONT) isSelected && shape([right - 9, down + 4, right + 4, down + 19], stroke(3, [[right - 4, down + 7.4], [right + 0.7, down + 12], [right - 4, down + 16.6]]), color);
      else if (row.open) drawArrow(right, y + ARROW.y, color);
      else if (value) text(value, right - extra, y + BASELINE, (isHalf || IS_CURVED) && !isSelected ? [36, 100, 212] : color, small);
      if (isSelected && Math.floor(ipod.flash * 8) % 2) return; // just added to the On-The-Go playlist
      if (row.apart) fill(0, y, wide, 1, [176, 184, 194]);
      const left = MARGIN + (row.sign ? 19 : 0);
      if (row.sign) last.drawSign(pen, row.sign, MARGIN, down + 1, isSelected ? WHITE : GRAY);
      text(fit(row.label, right - left - (extra && extra + 8), look), left, y + BASELINE, color, look);
    });
    if (scrolls) drawScrollbar(top, visible, rows.length, wide, rowHigh === ROW_HEIGHT ? undefined : Math.round(visible * rowHigh));
  }

  function drawArrow(right, middle, color) {
    shape([right - 9, Math.floor(middle) - 6, right + 1, Math.floor(middle) + 9], stroke(ARROW.width, [[right - 0.7 - ARROW.long, middle - ARROW.long], [right - 0.7, middle], [right - 0.7 - ARROW.long, middle + ARROW.long]]), color);
  }

  function drawScrollbar(top, visible, all, x = SCROLLBAR.x, high = HEIGHT - LIST_Y) {
    const { wide } = SCROLLBAR;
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
    lines.forEach((line, i) => text(line, MARGIN, y + i * NOTE_HIGH, BLACK, SMALL));
  }

  function drawText(lines, top) {
    const scrolls = lines.length > VISIBLE_LINES;
    const right = scrolls ? SCROLLBAR.x - 5 : WIDTH - 7;
    let y = LIST_Y + (IS_NANO ? 14 : 18);
    for (const { label, value, bold, space } of lines.slice(top, top + VISIBLE_LINES)) {
      if (space) y += 5;
      const style = bold ? ROW : PROSE;
      text(label, MARGIN, y, BLACK, style);
      if (value) text(value, right - measure(value, PROSE), y, BLACK, PROSE);
      y += LINE_HEIGHT;
    }
    if (scrolls) drawScrollbar(top, VISIBLE_LINES, lines.length);
  }

  // A red barred circle, 87 px across, with the message under it.
  function drawCable({ text: words_ }) {
    const { x, y } = BARRED;
    const barred = (px, py) => {
      const far = Math.hypot(px - x, py - y);
      return Math.min(Math.abs(far - 37.5) - 6, Math.max(Math.abs((px - x) - (py - y)) * Math.SQRT1_2 - 5, far - 36));
    };
    const box = [x - 50, y - 48, x + 50, y + 54];
    shape(box, (px, py) => barred(px, py - 2), BLACK, 0.35, 5);
    shape(box, barred, shaded([y - 44, [250, 34, 72]], [y, [214, 18, 48]], [y + 44, [158, 4, 14]]));
    centered(words_, BARRED.text);
  }

  // A plain dial: the guide names the clock but shows no picture of it.
  function drawClock(now) {
    const [x, y, radius] = [WIDTH / 2, DIAL.y, DIAL.radius];
    const isNight = now.getHours() < 6 || now.getHours() >= 18;
    const [face, ink] = isNight ? [[34, 36, 42], WHITE] : [[250, 250, 250], [30, 32, 36]];
    const box = [x - 70, y - 68, x + 70, y + 72];
    const disc = (size) => (px, py) => Math.hypot(px - x, py - y) - size;
    shape(box, (px, py) => disc(radius)(px, py - 2), BLACK, 0.4, 6);
    shape(box, disc(radius), shaded([y - radius, [214, 218, 224]], [y + radius, [128, 134, 144]]));
    shape(box, disc(radius - 4), face);
    const reach = (turns, long, length = (long * radius) / 62) => [x + length * Math.sin(turns * 2 * Math.PI), y - length * Math.cos(turns * 2 * Math.PI)];
    const hand = (width, from, to, color) => shape([[from, to].map(([at]) => at), [from, to].map(([, at]) => at)].flatMap((ends, i, all) => (i ? [] : [Math.min(...ends), Math.min(...all[1]), Math.max(...ends), Math.max(...all[1])])).map((at, i) => Math.round(at) + (i < 2 ? -4 : 4)), stroke(width, [from, to]), color);
    for (let hour = 0; hour < 12; hour++) hand(hour % 3 ? 1.5 : 3, reach(hour / 12, 48), reach(hour / 12, 54), ink);
    const [seconds, minutes] = [now.getSeconds() / 60, now.getMinutes() / 60];
    hand(4.5, reach((now.getHours() + minutes) / 12 + 0.5, 8), reach((now.getHours() + minutes) / 12, 30), ink);
    hand(3.2, reach(minutes + 0.5, 8), reach(minutes, 47), ink);
    hand(1.4, reach(seconds + 0.5, 12), reach(seconds, 50), [220, 40, 30]);
    shape(box, disc(3), [220, 40, 30]);
    centered(`${timeText(ipod, now)}, ${dateText(now)}`, DIAL.date, LINE);
    drawList(rowsOf(ipod), screen, HEIGHT - ROW_HEIGHT * rowsOf(ipod).length - 4);
  }

  function drawCalendar(day) {
    const { left, top, wide, high } = MONTH;
    const DAYS = { ...SMALL, weight: BOLD };
    [...'SMTWTFS'].forEach((letter, i) => text(letter, left + i * wide + (wide - measure(letter, DAYS)) / 2, MONTH.letters, GRAY, DAYS));
    const month = [day.getFullYear(), day.getMonth()];
    const first = new Date(...month, 1).getDay();
    const days = new Date(month[0], month[1] + 1, 0).getDate();
    for (let date = 1; date <= days; date++) {
      const cell = first + date - 1;
      const [x, y] = [left + (cell % 7) * wide, top + Math.floor(cell / 7) * high];
      const isSelected = date === day.getDate();
      fill(x, y, wide + 1, high + 1, [196, 202, 210]);
      fill(x + 1, y + 1, wide - 1, high - 1, isSelected ? shaded([y, [100, 160, 234]], [y + high, [36, 100, 212]]) : WHITE);
      text(date, x + (wide - measure(date, SMALL)) / 2, y + MONTH.number, isSelected ? WHITE : BLACK, SMALL);
    }
  }

  function drawArt(pixels, left, top, size) {
    if (!HAS_PHOTOS) shape([left - 6, top - 4, left + size + 6, top + size + 9], rounded(left, top + 3, size, size, 2), BLACK, 0.4, 7);
    pixels.forEach((color, i) => plot(left + (i % size), top + Math.floor(i / size), color));
  }

  // Without an area to stay in, it stands in the middle.
  function scrolling(string, y, area, style = LINE, color = BLACK, { seconds = ipod.queue.shownFor, wait = SCROLL_WAIT, speed = SCROLL_SPEED } = {}) {
    const long = measure(string, style);
    const { x, wide } = area ?? (long < BARE.wide ? { x: (WIDTH - long) / 2, wide: long } : BARE);
    if (ipod.simulator.underlined) fill(Math.round(x), y + 3, Math.round(Math.min(long, wide)), 1, color);
    if (long <= wide) return text(string, x, y, color, style);
    const round = long + SCROLL_GAP;
    const moved = Math.max((seconds % (wait + round / speed)) - wait, 0) * speed;
    for (const start of [x - moved, x - moved + round]) {
      if (start < x + wide) eachPixel(string, style, (dx, dy, part) => { const at = Math.round(start) + dx; if (at >= x && at < x + wide) plot(at, y + dy, color, part); });
    }
  }

  function drawNowPlaying() {
    const { queue } = ipod;
    const song = nowPlaying(ipod);
    const large = queue.art && coverOf(song, LARGE.size);
    if (large) return drawArt(large, (WIDTH - LARGE.size) / 2, LARGE.y, LARGE.size);
    const small = coverOf(song, ART.size);
    text(`${queue.index + 1} of ${queue.list.length}`, ...PLACE, BLACK, LINE);
    if (small) drawArt(small, ART.x, ART.y, ART.size);
    [song.title, song.artist, song.album].forEach((line, i) => line && scrolling(line, SONG.lines[i], small === undefined ? undefined : SONG));
    if (ipod.settings.repeat !== 'Off') drawRepeat(SIGNS.repeat, SIGNS.y);
    if (ipod.settings.shuffle !== 'Off') drawShuffle(SIGNS.shuffle, SIGNS.y);

    if (ipod.volumeBar) return drawBar(ipod.volume / 100, PROGRESS.y);
    if (queue.rating) {
      const stars = ipod.ratings.get(song) ?? 0;
      for (let i = 0; i < 5; i++) {
        const [x, y] = [STARS.x + i * STARS.apart, STARS.y];
        if (i < stars) shape([x, y, x + 23, y + 23], star(x + 11.5, y + 12, 11), shaded([y + 1, [100, 160, 234]], [y + 22, [36, 100, 212]]));
        else shape([x + 6, y + 9, x + 17, y + 20], (px, py) => Math.hypot(px - x - 11, py - y - 14) - 3, GRAY);
      }
      return;
    }
    drawBar(queue.seconds / song.seconds, PROGRESS.y, queue.scrubbing);
    const left = `-${clock(song.seconds - Math.floor(queue.seconds))}`;
    text(clock(queue.seconds), PROGRESS.x, TIMES_Y, BLACK, LINE);
    text(left, PROGRESS.x + PROGRESS.wide - measure(left, LINE), TIMES_Y, BLACK, LINE);
  }

  // The two signs beside the song, given at the fifth's size.
  function sign(x, y, box, away) {
    shape(box.map((at, i) => (i < 2 ? Math.floor : Math.ceil)([x, y][i % 2] + at * SIGNS.scale)), (px, py) => SIGNS.scale * away((px - x) / SIGNS.scale, (py - y) / SIGNS.scale), INK);
  }

  function drawRepeat(x, y) {
    const box = [-1, -2, 23, 17];
    sign(x, y, box, stroke(3, [[2.5, 9], [2.5, 6], [5, 3.5], [15, 3.5]], [[18.5, 6], [18.5, 9], [16, 11.5], [6, 11.5]]));
    sign(x, y, box, polygon([[14, -1], [20, 3.5], [14, 8]]));
    sign(x, y, box, polygon([[7, 7], [7, 16], [1, 11.5]]));
    if (ipod.settings.repeat === 'One') text('1', x + 7 * SIGNS.scale, y + 13 * SIGNS.scale, [36, 100, 212], { size: 14 * SIGNS.scale, weight: BOLD });
  }

  function drawShuffle(x, y) {
    const box = [-1, -2, 24, 17];
    sign(x, y, box, stroke(2.8, [[1.4, 3.5], [5, 3.5], [13, 11.5], [16, 11.5]], [[1.4, 11.5], [5, 11.5], [13, 3.5], [16, 3.5]]));
    for (const middle of [3.5, 11.5]) sign(x, y, box, polygon([[15, middle - 4.5], [21.5, middle], [15, middle + 4.5]]));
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
    else centered('Game Over', IS_NANO ? 82 : IS_PHOTO ? 105 : 140);
  }
}
