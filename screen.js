// Draws the iPod's state into a buffer of LCD shades, 160 x 128 or on the mini 138 x 110: 0 clear, 2 gray, 3 dark.
import { START_LOGO } from './brands.js?v=773474a659';
import { BALL, BRICK, COLUMNS, PADDLE } from './brick.js?v=773474a659';
import { BIG_ADVANCE, BIG_DIGITS, distance } from './clock.js?v=773474a659';
import { CHICAGO, CHICAGO_LATER, LIGHT as CHICAGO_LIGHT, MINI, MINI_LIGHT, SMALL_BOLD, SMALL_LIGHT, SMALL_WIDE, eachPixel, measure as widthOf } from './font.js?v=773474a659';
import { IS_MINI } from './generation.js?v=773474a659';
import { RELEASES, VISIBLE_LINES, VISIBLE_ROWS, cableMessage, current, dateText, isPlain, noteOf, nowPlaying, rowsOf, titleOf, tuned } from './ipod.js?v=773474a659';
import { slideList } from './slide.js?v=773474a659';
import { LCD } from './view.js?v=773474a659';

export const { across: WIDTH, down: HEIGHT } = LCD;
const GRAY = 2;
const DARK = 3;

const LIGHT = IS_MINI ? MINI_LIGHT : CHICAGO_LIGHT;
// The mini's places were measured in photos, but for the calendar, the clock and the cable's messages.
const TITLE_Y = IS_MINI ? 6 : 3;
const [PLAY_Y, BATTERY_Y] = IS_MINI ? [3, 4] : [2, 2];
const TITLE_WIDTH = IS_MINI ? 82 : 104; // centered, this clears the play icon and the charging bolt
const RULE_Y = IS_MINI ? 18 : 16;
const LIST_Y = RULE_Y + 2;
const ROW_HEIGHT = 18;
const TEXT_IN_ROW = 5;
const MARGIN = 6;
const SCROLLBAR_X = IS_MINI ? 130 : 151;
const SONG_LINES = IS_MINI ? [42, 58] : [38, 55, 72]; // no room for the album on the mini
const COUNT_Y = IS_MINI ? 24 : 22;
const LINE_HEIGHT = 13;

// Names too long for the screen wait, then move left, and come round again.
const SCROLL_WAIT = 2;
const SCROLL_SPEED = 30;
const SCROLL_GAP = 30;
const CALENDAR = IS_MINI ? { left: 2, top: 36, width: 19, height: 12 } : { left: 3, top: 34, width: 22, height: 15 };

const CHEVRON = ['##...', '.##..', '..##.', '...##', '..##.', '.##..', '##...'];
const LARGE_CHEVRON = ['.#....', '###...', '.###..', '..###.', '...###', '..###.', '.###..', '###...', '.#....'];

// Positions and shapes that changed between Apple's 2002 guide and photos of 1.3 and 1.5.
const LOOKS = {
  early: { face: CHICAGO, chevron: CHEVRON, mainRight: 155, scrolledValues: 145, bar: 99, times: 112, positionLeft: 5, positionFace: SMALL_WIDE },
  later: { face: CHICAGO_LATER, chevron: LARGE_CHEVRON, mainRight: 157, scrolledValues: 142, bar: 94, times: 109, positionLeft: 4, positionFace: SMALL_BOLD },
  mini: { face: MINI, chevron: LARGE_CHEVRON, mainRight: 133, scrolledValues: 121, bar: 85, times: 98, positionLeft: 7, positionFace: SMALL_BOLD },
};

const PLAY = ['#........', '###......', '#####....', '#######..', '#########', '#######..', '#####....', '###......', '#........'];
const PAUSE = Array(9).fill('###..###');
const BATTERY = [
  '###################.',
  '#.................#.',
  '#.................#.',
  '#.................##',
  '#..................#',
  '#..................#',
  '#.................##',
  '#.................#.',
  '#.................#.',
  '###################.',
];
// Spotify's own logo file, brought down to this screen's pixels.
export const SPOTIFY_LOGO = [
  '..........####..................................................................',
  '.......##########...............................................................',
  '......#############.............................................................',
  '.....###############............................................................',
  '....#################...........................................................',
  '...###################.........................................##....##.........',
  '..####################.......#######...........................##...####........',
  '..###...........#######......#######.......................#...##...##..........',
  '..###..............####.....###....#.....................###.......###..........',
  '.###############.....##.....###......###.####....#####..######.##.########...###',
  '.#######....######...##......####....#########..#######.######.##.########...##.',
  '.####...........########......#####..###....##.###...###..##...##..###..##...##.',
  '.############.....#####.........####.###....##.##.....##..##...##..###..###.##..',
  '.################..####...........######....##.##.....##..##...##..###...##.##..',
  '..####........#########.....##....######....##.###...###..##...##..###...#####..',
  '..####.######....######.....########.#########..#######...####.##..###....###...',
  '..##############..####.......######..###.####....#####....####.##..###....###...',
  '...###################...............###..................................##....',
  '....#################................###.................................###....',
  '.....###############..................#..................................##.....',
  '......#############.............................................................',
  '.......##########...............................................................',
  '..........####..................................................................',
];
const SHUFFLE = ['........#..', '##....####.', '..#..#..#..', '...##......', '..#..#..#..', '##....####.', '........#..'];
const REPEAT = ['.......##..', '.#########.', '#......##..', '#.........#', '..##......#', '.#########.', '..##.......'];
const BATTERY_BARS = 4;
export const LOCK = ['..####..', '.#....#.', '.#....#.', '.#....#.', '########', '########', '########', '########', '########', '########'];
export const STAR = ['.....#.....', '.....#.....', '....###....', '....###....', '###########', '.#########.', '..#######..', '..#######..', '.####.####.', '.##.....##.', '#.........#'];
export const BOLT = ['...####.', '...###..', '..###...', '.###....', '.#######', '#######.', '....##..', '...##...', '..##....', '..#.....'];
export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

export function draw(ipod) {
  const { slide } = ipod;
  if (!slide || cableMessage(ipod)) return drawPage(ipod);
  return slideList(slide.picture ??= drawPage(slide.from), drawPage(ipod), slide, RULE_Y + 1);
}

function drawPage(ipod) {
  const pixels = new Uint8Array(WIDTH * HEIGHT);
  const plot = (x, y, shade = DARK) => {
    if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT) pixels[y * WIDTH + x] = shade;
  };
  const fill = (x, y, w, h, shade) => {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) plot(x + dx, y + dy, shade);
  };
  const bitmap = (rows, x, y, shade) =>
    rows.forEach((row, dy) => [...row].forEach((c, dx) => c === '#' && plot(x + dx, y + dy, shade)));
  const release = RELEASES[ipod.version];
  const look = LOOKS[IS_MINI ? 'mini' : release.look ?? 'early'];
  const measure = (string, font = look.face) => widthOf(string, font);
  const text = (string, x, y, shade = DARK, font = look.face) => eachPixel(string, font, (dx, dy) => plot(x + dx, y + dy, shade));
  const centered = (string, y, width = WIDTH - 2 * MARGIN) => {
    const fitted = fit(string, width);
    text(fitted, Math.round((WIDTH - measure(fitted)) / 2), y);
  };

  if (!ipod.on) return pixels;
  if (ipod.booting) {
    bitmap(START_LOGO, Math.round((WIDTH - START_LOGO[0].length) / 2), IS_MINI ? 27 : 31);
    return pixels;
  }

  const screen = current(ipod);
  const message = cableMessage(ipod);
  if (!screen.game && !message) centered(titleOf(screen), TITLE_Y, TITLE_WIDTH);
  if (ipod.queue && !message) bitmap(ipod.queue.playing ? PLAY : PAUSE, 10, PLAY_Y);
  if (ipod.locked && release.showsLock) bitmap(LOCK, IS_MINI ? 20 : 24, PLAY_Y);
  const batteryX = WIDTH - 23;
  bitmap(BATTERY, batteryX, BATTERY_Y);
  const charging = (ipod.battery.charging || ipod.cable !== null) && ipod.battery.level < 1;
  if (release.solidBattery) fill(batteryX + 2, BATTERY_Y + 2, Math.max(Math.round(ipod.battery.level * 15), 1), 6, charging ? GRAY : DARK);
  else for (let i = 0; i < Math.ceil(ipod.battery.level * BATTERY_BARS); i++) fill(batteryX + 2 + i * 4, BATTERY_Y + 2, 3, 6, charging ? GRAY : DARK);
  if (charging) {
    BOLT.forEach((row, dy) => [...row].forEach((c, dx) => c === '#' && fill(batteryX - 4 + dx, dy + BATTERY_Y, 3, 1, 0))); // clear beside the bolt
    bitmap(BOLT, batteryX - 3, BATTERY_Y);
  }
  fill(0, RULE_Y, WIDTH, 1);

  if (message) drawCable(message);
  else if (screen.game) drawBrick(screen.game);
  else if (screen.id === 'nowPlaying') drawNowPlaying();
  else if (screen.id === 'clock') {
    drawClock(ipod.now(), IS_MINI ? [27, 66] : release.timerInClock ? [26, 78] : [48, 111]);
    if (release.timerInClock) drawList(rowsOf(ipod), screen, IS_MINI ? 88 : 104);
  }
  else if (screen.id === 'calendar') drawCalendar(screen.day);
  else if (screen.id === 'contact') drawText(rowsOf(ipod), screen.top);
  else if (screen.id === 'tune') drawTune(tuned(ipod));
  else drawList(rowsOf(ipod), screen);
  if (!message && noteOf(ipod)) drawNote(noteOf(ipod), screen.id === 'tune' ? 80 : LIST_Y + rowsOf(ipod).length * ROW_HEIGHT + (IS_MINI ? 3 : 9));
  if (!message && screen.id === 'spotify') bitmap(SPOTIFY_LOGO, Math.round((WIDTH - SPOTIFY_LOGO[0].length) / 2), IS_MINI ? 85 : 95);
  return pixels;

  function drawList(rows, { selected, top }, listY = LIST_Y) {
    const scrolls = rows.length > VISIBLE_ROWS;
    const plain = isPlain(screen);
    const listWidth = scrolls ? SCROLLBAR_X - 1 : WIDTH;
    // Photos of the main menu show its chevrons 2 px further right than those of other menus.
    const right = (row) => {
      if (!scrolls) return row.open && screen.id === 'main' ? look.mainRight : WIDTH - 5;
      return row.open ? SCROLLBAR_X - MARGIN : look.scrolledValues;
    };
    rows.slice(top, top + VISIBLE_ROWS).forEach((row, i) => {
      const y = listY + i * ROW_HEIGHT;
      if (row.centered) return centered(row.label, y + TEXT_IN_ROW);
      const isSelected = !plain && top + i === selected;
      const ink = isSelected ? 0 : DARK;
      if (isSelected) fill(0, y, listWidth, ROW_HEIGHT);
      const extra = row.open ? look.chevron[0].length : row.value ? measure(row.value) : 0;
      if (row.open) bitmap(look.chevron, right(row) - extra, y + (ROW_HEIGHT - look.chevron.length + 1) / 2, ink);
      else if (row.value) text(row.value, right(row) - extra, y + TEXT_IN_ROW, ink);
      if (isSelected && Math.floor(ipod.flash * 8) % 2) return; // just added to the On-The-Go playlist
      text(fit(row.label, right(row) - MARGIN - (extra && extra + 4)), MARGIN, y + TEXT_IN_ROW, ink);
    });
    if (scrolls) drawScrollbar(top, VISIBLE_ROWS, rows.length);
  }

  function drawTune({ text: value, part }) {
    centered(value, 32);
    drawBar(8, 56, WIDTH - 16, part, GRAY);
  }

  function drawNote(note, y) {
    const lines = [''];
    for (const word of note.split(' ')) {
      const longer = `${lines.at(-1)} ${word}`.trim();
      if (measure(longer, LIGHT) <= WIDTH - 2 * MARGIN) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    lines.forEach((line, i) => text(line, MARGIN, y + i * LINE_HEIGHT, DARK, LIGHT));
  }

  function drawScrollbar(top, visible, all) {
    const y = RULE_Y + 1;
    const height = HEIGHT - y;
    fill(SCROLLBAR_X, y, 1, height);
    fill(WIDTH - 1, y, 1, height);
    fill(SCROLLBAR_X, HEIGHT - 1, WIDTH - SCROLLBAR_X, 1);
    const track = height - 3;
    const thumb = Math.max(Math.round((track * visible) / all), 4);
    const offset = Math.round(((track - thumb) * top) / (all - visible));
    fill(SCROLLBAR_X + 2, y + 1 + offset, WIDTH - SCROLLBAR_X - 4, thumb);
  }

  function drawText(lines, top) {
    const scrolls = lines.length > VISIBLE_LINES;
    const right = scrolls ? SCROLLBAR_X - MARGIN : WIDTH - 5;
    let y = RULE_Y + 4;
    for (const { label, value, bold, space } of lines.slice(top, top + VISIBLE_LINES)) {
      if (space) y += 3;
      text(label, MARGIN, y, DARK, bold ? look.face : LIGHT);
      if (value) text(value, right - measure(value, LIGHT), y, DARK, LIGHT);
      y += LINE_HEIGHT;
    }
    if (scrolls) drawScrollbar(top, VISIBLE_LINES, lines.length);
  }

  // A barred circle or a check mark, 58 px across, with the message under it.
  function drawCable(message) {
    const check = [[-24, 2], [-8, 18], [24, -20]];
    for (let y = -29; y <= 29; y++) {
      for (let x = -29; x <= 29; x++) {
        const far = Math.hypot(x, y);
        const inked = message.safe
          ? Math.min(...check.slice(1).map((end, i) => distance([x, y], check[i], end))) <= 3
          : (far < 29 && far > 24) || (far <= 24 && Math.abs(x - y) <= 2);
        if (inked) plot(WIDTH / 2 + x, (IS_MINI ? 55 : 60) + y);
      }
    }
    centered(message.text, IS_MINI ? 93 : 104);
  }

  function drawClock(now, [timeY, dateY]) {
    const two = (number) => String(number).padStart(2, '0');
    const time = `${now.getHours() % 12 || 12}:${two(now.getMinutes())}:${two(now.getSeconds())}`;
    const advance = (char) => (char === ':' ? BIG_ADVANCE / 2 : BIG_ADVANCE);
    let x = (WIDTH - [...time].reduce((sum, char) => sum + advance(char), 0)) / 2;
    for (const char of time) {
      for (const [dx, dy, solid] of BIG_DIGITS[char]) plot(x + dx, timeY + dy, solid ? DARK : GRAY);
      x += advance(char);
    }
    centered(dateText(now), dateY);
  }

  function drawCalendar(day) {
    const { left, top, width, height } = CALENDAR;
    [...'SMTWTFS'].forEach((letter, i) => text(letter, left + i * width + Math.round((width - measure(letter)) / 2), COUNT_Y));
    const month = [day.getFullYear(), day.getMonth()];
    const first = new Date(...month, 1).getDay();
    const days = new Date(month[0], month[1] + 1, 0).getDate();
    for (let date = 1; date <= days; date++) {
      const cell = first + date - 1;
      const x = left + (cell % 7) * width;
      const y = top + Math.floor(cell / 7) * height;
      for (const [dx, dy, w, h] of [[0, 0, width + 1, 1], [0, height, width + 1, 1], [0, 0, 1, height], [width, 0, 1, height]]) fill(x + dx, y + dy, w, h, GRAY);
      const isSelected = date === day.getDate();
      if (isSelected) fill(x + 1, y + 1, width - 1, height - 1);
      const number = String(date);
      text(number, x + 3 + Math.floor((10 - measure(number, SMALL_LIGHT)) / 2), y + (IS_MINI ? 3 : 4), isSelected ? 0 : DARK, SMALL_LIGHT);
    }
  }

  function scrolling(string, y) {
    const width = measure(string);
    const most = WIDTH - 2 * MARGIN;
    if (ipod.simulator.underlined) fill(width <= most ? Math.floor((WIDTH - width) / 2) : MARGIN, y + 10, Math.min(width, most), 1);
    if (width <= most) return centered(string, y);
    const round = width + SCROLL_GAP;
    const moved = Math.floor(Math.max((ipod.queue.shownFor % (SCROLL_WAIT + round / SCROLL_SPEED)) - SCROLL_WAIT, 0) * SCROLL_SPEED);
    for (const start of [MARGIN - moved, MARGIN - moved + round]) {
      eachPixel(string, look.face, (dx, dy) => { if (start + dx >= MARGIN && start + dx < WIDTH - MARGIN) plot(start + dx, y + dy); });
    }
  }

  function drawNowPlaying() {
    const { queue } = ipod;
    const song = nowPlaying(ipod);
    text(`${queue.index + 1} of ${queue.list.length}`, look.positionLeft, COUNT_Y, DARK, look.positionFace);
    SONG_LINES.forEach((y, i) => scrolling([song.title, song.artist, song.album][i], y));

    const beside = RELEASES[ipod.version].times === 'beside';
    const [barX, barWidth, barShade] = IS_MINI ? [8, 122, DARK] : [7, 144, GRAY];
    if (!beside && ipod.settings.shuffle !== 'Off') bitmap(SHUFFLE, IS_MINI ? 122 : 143, IS_MINI ? COUNT_Y : 21);
    if (!beside && ipod.settings.repeat !== 'Off') bitmap(REPEAT, IS_MINI ? 107 : 128, COUNT_Y);
    if (ipod.volumeBar) {
      if (beside) drawBar(46, 98, 107, ipod.volume / 100, DARK);
      else drawBar(barX, look.bar, barWidth, ipod.volume / 100, barShade);
      return;
    }
    if (queue.rating) {
      const stars = ipod.ratings.get(song) ?? 0;
      const starsX = WIDTH / 2 - 40;
      for (let i = 0; i < 5; i++) {
        if (i < stars) bitmap(STAR, starsX + i * 17, look.bar - 1);
        else fill(starsX + 4 + i * 17, look.bar + 3, 3, 3);
      }
      return;
    }
    const elapsed = clock(queue.seconds);
    const remaining = `-${clock(song.seconds - Math.floor(queue.seconds))}`;
    const done = queue.seconds / song.seconds;
    if (beside) {
      const time = queue.showRemaining ? remaining : elapsed;
      text(time, 39 - measure(time), 98);
      drawBar(46, 98, 107, done, DARK);
    } else {
      drawBar(barX, look.bar, barWidth, done, barShade);
      text(elapsed, barX, look.times);
      text(remaining, barX + barWidth - measure(remaining), look.times);
    }
  }

  function drawBrick({ bricks, paddle, ball, balls, score }) {
    const top = RULE_Y + 1;
    text(balls, 36, TITLE_Y);
    text(score, WIDTH - 31 - measure(score), TITLE_Y);
    bricks.forEach((whole, i) => {
      const y = top + BRICK.top + Math.floor(i / COLUMNS) * BRICK.height;
      if (whole) fill(BRICK.left + (i % COLUMNS) * BRICK.width, y, BRICK.width - 2, BRICK.height - 3);
    });
    fill(Math.round(paddle), top + PADDLE.y, PADDLE.width, PADDLE.height);
    if (balls) fill(Math.round(ball.x), top + Math.round(ball.y), BALL, BALL);
    else centered('Game Over', top + (IS_MINI ? 46 : 62));
  }

  function drawBar(x, y, width, done, shade) {
    const inset = [2, 1, 0, 0, 0, 0, 0, 1, 2];
    const edge = Math.round(done * width);
    inset.forEach((gap, dy) => {
      const outline = dy === 0 || dy === 8;
      for (let dx = gap; dx < width - gap; dx++) {
        if (outline || dx === gap || dx === width - gap - 1) plot(x + dx, y + dy);
        else if (dx < edge) plot(x + dx, y + dy, shade);
      }
    });
    if (ipod.queue?.scrubbing) {
      const center = Math.min(Math.max(edge, 4), width - 5);
      for (let dy = -4; dy <= 4; dy++) fill(x + center - 4 + Math.abs(dy), y + 4 + dy, 9 - 2 * Math.abs(dy), 1);
    }
  }

  function fit(string, width) {
    if (measure(string) <= width) return string;
    let cut = string;
    while (cut && measure(`${cut}...`) > width) cut = cut.slice(0, -1);
    return `${cut.trimEnd()}...`;
  }
}
