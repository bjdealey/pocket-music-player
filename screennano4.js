// What only the upright screens of the fourth and the fifth nano show, for the sixth generation's software on it: the pictures under the main menu, songs and
// albums on two lines, Now Playing on a cover as wide as the screen, the choices over it, About, and messages. screen5.js draws the rest.
// Places and colors were measured in the screens of Apple's guide, and About's in a photo; see section 3 of docs/ipod-nano-4-spec.md.
import { NAME, START_LOGO } from './brands.js?v=165d79e515';
import { BLACK, HEIGHT, WHITE, WIDTH, mix, polygon, rounded, shaded, star, stroke } from './drawing.js?v=165d79e515';
import { IS_NANO_5 } from './generation.js?v=165d79e515';
import { VISIBLE_SONGS, current, dateText, nowPlaying, rowsOf, songsWithCovers, storage, timeText } from './ipod.js?v=165d79e515';
import { songs } from './library.js?v=165d79e515';
import { stepsOf } from './nano5.js?v=165d79e515';
import { PHOTOS, photoAt } from './photos.js?v=165d79e515';
import { BAR_HIGH, LINE, ROW, TITLE, backdrop, curvedBlue as rowBlue, pictureOf } from './screen6.js?v=165d79e515';
import { drawBar, drawSign, hasSign, once } from './panels.js?v=165d79e515';
import { measure } from './smooth.js?v=165d79e515';

const PALE = [214, 215, 217];
const GRAY = [120, 122, 126];
const HEADING = { ...ROW, size: 17 };
const ARTIST = { ...LINE, size: 13.9 };
const TIME = { ...ROW, size: 12.4 };
export const PREVIEW = { y: HEIGHT - 80, size: 80 };
const FEWEST = IS_NANO_5 ? 5 : 4; // covers before the panel shows them, from Apple's guide
export const SONG_HIGH = 50;
export const MENU = { ...ROW, size: 21 }; // the main menu's lettering, larger than the rest

// The blue behind the selected row, as high as it is.
export { rowBlue };

export const middle = ({ text, fit }, words, y, style, color, from = 0, to = WIDTH) => {
  const fitted = fit(words, to - from - 8, style);
  text(fitted, (from + to - measure(fitted, style)) / 2, y, color, style);
};

// The black bar, with white signs. "isLeft" puts the words at its left end, where the fifth has the names of screens.
export function drawBlackBar(pen, words, ipod, isLeft = false) {
  const { fill, shape, text } = pen;
  fill(0, 0, WIDTH, BAR_HIGH, shaded([0, [86, 86, 86]], [1, [66, 66, 66]], [BAR_HIGH - 1, [38, 38, 38]]));
  if (isLeft) text(pen.fit(words, 150, TITLE), 9, 14, PALE, TITLE);
  else middle(pen, words, 14, TITLE, PALE, 44, WIDTH - 44);
  const { shuffle, repeat } = ipod.settings;
  if (shuffle !== 'Off' && !isLeft) {
    const box = [4, 2, 26, 17];
    shape(box, stroke(1.9, [[6, 6], [9, 6], [16, 12.5], [19, 12.5]], [[6, 12.5], [9, 12.5], [16, 6], [19, 6]]), PALE);
    for (const y of [6, 12.5]) shape(box, polygon([[18.5, y - 3.2], [23.5, y], [18.5, y + 3.2]]), PALE);
  }
  if (repeat !== 'Off' && !isLeft) {
    const x = shuffle === 'Off' ? 5 : 28;
    const box = [x - 1, 1, x + 21, 18];
    shape(box, stroke(1.9, [[x + 2, 9.5], [x + 2, 7.5], [x + 4, 5.5], [x + 12, 5.5]], [[x + 16, 9], [x + 16, 11], [x + 14, 13], [x + 6, 13]]), PALE);
    shape(box, polygon([[x + 11.5, 2.2], [x + 16, 5.5], [x + 11.5, 8.8]]), PALE);
    shape(box, polygon([[x + 6.5, 9.7], [x + 6.5, 16.3], [x + 2, 13]]), PALE);
    if (repeat === 'One') text('1', x + 7, 13, WHITE, { ...TIME, size: 10 });
  }
  if (ipod.walk?.on) drawShoe(shape, ipod.queue || ipod.radio.on ? 170 : 187, 5, PALE);
  const { radio } = ipod;
  if (radio?.on && !radio.paused) {
    shape([185, 3, 208, 17], (x, y) => Math.hypot(x - 196.5, y - 9.8) - 1.8, PALE);
    for (const far of [5, 8.8]) shape([185, 3, 208, 17], (x, y) => Math.max(Math.abs(Math.hypot(x - 196.5, y - 9.8) - far) - 0.7, Math.abs(y - 9.8) - 0.75 * Math.abs(x - 196.5)), PALE);
  } else if (ipod.queue?.playing) shape([194, 3, 208, 16], polygon([[195, 3.6], [206, 9.5], [195, 15.4]]), PALE);
  else if (ipod.queue || radio?.on) for (const x of [196, 201]) fill(x, 4, 3, 11, PALE);
  shape([210, 3, 234, 16], (x, y) => Math.abs(rounded(211.5, 4.5, 20, 10, 1.5)(x, y)) - 0.6, PALE);
  fill(233, 7, 2, 5, PALE);
  fill(213, 6, Math.max(Math.round(ipod.battery.level * 17), 1), 7, PALE);
}

// Shown while the pedometer counts.
export function drawShoe(shape, x, y, color) {
  const box = [x - 1, y - 1, x + 20, y + 10];
  shape(box, polygon([[x, y + 1], [x + 5, y], [x + 9, y + 3], [x + 14.5, y + 5.2], [x + 17.5, y + 7], [x + 17.5, y + 8], [x, y + 8]]), color);
  shape(box, rounded(x, y + 7, 18, 2.2, 1), color);
}

// The games that come with it, as small pictures of our own: a crown, a maze and a tunnel of light.
const CROWN = polygon([[18, 58], [62, 58], [62, 50], [18, 50]]);
const PEAKS = [[[18, 52], [14, 28], [32, 52]], [[27, 52], [40, 18], [53, 52]], [[48, 52], [66, 28], [62, 52]]].map(polygon);
const GAMES = [
  (x, y) => (Math.min(CROWN(x, y), ...PEAKS.map((away) => away(x, y))) < 0 ? mix([250, 214, 96], [196, 128, 24], y / 80) : mix([170, 22, 26], [96, 6, 14], (0.5 + 0.5 * Math.sin(x * 0.55) * Math.sin(y * 0.55)) * 0.8)),
  (x, y) => { const lane = Math.max(Math.abs(x - 40), Math.abs(y - 40)) / 5; const isGap = Math.abs((lane & 2 ? x : y) - 40) < 5; return lane % 2 < 0.7 && !isGap ? [150, 190, 250] : mix([34, 70, 176], [14, 30, 100], y / 80); },
  (x, y) => { const [far, turn] = [Math.hypot(x - 40, y - 40), Math.atan2(y - 40, x - 40)]; const isLit = far > 9 && Math.sin(turn * 9 + Math.floor(far / 8) * 1.7) > 0.1 && far % 8 > 1.5; return far < 9 ? [236, 246, 255] : isLit ? mix([90, 220, 200], [70, 60, 190], far / 56) : [12, 14, 26]; },
].map((colorAt) => () => (colorAt.pixels ??= Array.from({ length: 6400 }, (_, i) => colorAt(i % 80, Math.floor(i / 80)))));

const STREAM_SPEED = 10.6; // pixels in a second
// Under the main menu: pictures that pass by to the left, or a sign and a line about what the chosen row holds.
export function drawPreview(pen, ipod, { kind, label }) {
  const { plot, fill, shape, text, fit } = pen;
  const { y, size } = PREVIEW;
  const covers = songsWithCovers();
  const pictures = {
    songs: covers.length >= FEWEST && covers.map((song) => () => pictureOf(song, size)),
    photos: PHOTOS.map((photo) => () => photoAt(photo, size, size)),
    games: GAMES,
  }[kind];
  if (pictures) {
    const gone = Math.floor(ipod.artSeconds * STREAM_SPEED);
    for (let i = Math.floor(gone / size); i * size - gone < WIDTH; i++) {
      pictures[i % pictures.length]().forEach((color, at) => plot(i * size - gone + (at % size), y + Math.floor(at / size), color));
    }
  } else {
    fill(0, y, WIDTH, size, IS_NANO_5 ? shaded([y, [70, 76, 90]], [y + size, [42, 47, 58]]) : shaded([y, [112, 117, 124]], [y + size, [78, 83, 90]]));
    if (kind === 'memory') {
      middle(pen, NAME, y + 23, TITLE, WHITE);
      drawBar(pen, 61, y + 34, 118, 9);
      middle(pen, `${storage().free} Free`, y + 63, TITLE, WHITE);
    } else if (kind === 'nowPlaying') {
      const song = nowPlaying(ipod);
      pictureOf(song, 50).forEach((color, at) => plot(20 + (at % 50), y + 15 + Math.floor(at / 50), color));
      [song.title, song.artist, song.album].forEach((words, i) => words && text(fit(words, WIDTH - 88, TITLE), 82, y + 29 + i * 16, WHITE, TITLE));
    } else if (kind === 'clock') {
      middle(pen, timeText(ipod, ipod.now()), y + 40, { ...ROW, size: 26 }, WHITE);
      middle(pen, dateText(ipod.now()), y + 62, TITLE, WHITE);
    } else if (hasSign(kind)) {
      drawSign(pen, kind, WIDTH / 2, y + 28, 0.47);
      middle(pen, ['videos', 'podcasts', 'audiobooks'].includes(kind) ? `0 ${label}` : kind === 'shuffleSongs' ? `${songs.length} Songs` : label, y + 66, TITLE, WHITE);
    } else middle(pen, kind === 'pedometer' ? `${stepsOf(ipod.walk).toLocaleString('en-US')} Steps` : label, y + 46, ROW, WHITE);
  }
  for (let i = 0; i < 5; i++) fill(0, y + i, WIDTH, 1, BLACK, 0.4 * (1 - i / 5) ** 2);
  shape([0, y, WIDTH, y + 1], () => -1, [90, 92, 96], 0.6);
}

// Songs, or albums with their covers: a name, and under it who made it.
export function drawSongs({ fill, plot, shape, text, fit }, ipod, screen, wide) {
  const playing = ipod.queue && nowPlaying(ipod);
  rowsOf(ipod).slice(screen.top, screen.top + VISIBLE_SONGS).forEach((row, i) => {
    const y = BAR_HIGH + i * SONG_HIGH;
    const isSelected = screen.top + i === screen.selected;
    if (isSelected) fill(0, y, wide, SONG_HIGH, rowBlue(y, SONG_HIGH));
    else fill(0, y + SONG_HIGH - 1, wide, 1, [222, 223, 226]);
    const isAlbum = Boolean(row.play) && !row.start;
    if (isAlbum) pictureOf(row.play[0], SONG_HIGH - 1).forEach((color, at) => plot(at % (SONG_HIGH - 1), y + Math.floor(at / (SONG_HIGH - 1)), color));
    if (isSelected && Math.floor(ipod.flash * 8) % 2) return; // just added to the On-The-Go playlist
    const left = isAlbum ? SONG_HIGH + 5 : 6;
    const isPlaying = playing && row.start?.song === playing;
    const right = wide - (isPlaying ? 28 : 6);
    const artist = (row.start?.song ?? row.play?.[0])?.artist;
    const ink = isSelected ? WHITE : BLACK;
    text(fit(row.label, right - left, ROW), left, y + (artist ? 22 : 31), ink, ROW);
    if (artist) text(fit(artist, right - left, ARTIST), left, y + 40, isSelected ? WHITE : GRAY, ARTIST);
    if (isPlaying) drawSpeaker(shape, wide - 24, y + 25, ink, 2);
  });
}

export function drawSpeaker(shape, x, y, color, waves) {
  const box = [x - 1, y - 9, x + 19, y + 10];
  shape(box, polygon([[x, y - 3], [x + 3, y - 3], [x + 3, y + 3], [x, y + 3]]), color);
  shape(box, polygon([[x + 2.5, y - 3], [x + 8, y - 7.5], [x + 8, y + 7.5], [x + 2.5, y + 3]]), color);
  for (let i = 1; i <= waves; i++) shape(box, (px, py) => Math.max(Math.abs(Math.hypot(px - x - 6, py - y) - 2 - i * 3.6) - 0.8, Math.abs(py - y) - (px - x - 6)), color);
}

const PANEL = { y: BAR_HIGH + WIDTH, bar: { x: 46, y: 302, wide: 149, high: 9 } };
// "scrolling" draws a line that moves when it is too long.
export function drawNowPlaying(pen, ipod, clock, scrolling) {
  const { plot, text, shape } = pen;
  const { queue } = ipod;
  const song = nowPlaying(ipod);
  drawBlackBar(pen, 'Now Playing', ipod);
  const cover = pictureOf(song, WIDTH);
  cover.forEach((color, i) => plot(i % WIDTH, BAR_HIGH + Math.floor(i / WIDTH), color));
  // Its reflection goes on under the words, almost black.
  for (let y = PANEL.y; y < HEIGHT; y++) {
    const part = 0.3 - (0.24 * (y - PANEL.y)) / (HEIGHT - PANEL.y);
    for (let x = 0; x < WIDTH; x++) plot(x, y, mix(BLACK, cover[(WIDTH - 1 - (y - PANEL.y)) * WIDTH + x], part));
  }
  const area = { x: 10, wide: WIDTH - 20 };
  const place = (line, style) => (measure(line, style) < area.wide ? undefined : area);
  scrolling(song.title, 277, place(song.title, HEADING), HEADING, WHITE);
  if (song.artist) scrolling(song.artist, 293, place(song.artist, ARTIST), ARTIST, WHITE);

  if (ipod.volumeBar) {
    drawSpeaker(shape, 24, 306, WHITE, 0);
    drawSpeaker(shape, 204, 306, WHITE, 2);
    return drawTrack(pen, ipod.volume / 100);
  }
  if (queue.rating) {
    const stars = ipod.ratings.get(song) ?? 0;
    for (let i = 0; i < 5; i++) {
      const x = 72 + i * 24;
      if (i < stars) shape([x - 10, 297, x + 10, 317], star(x, 307, 8.5), WHITE);
      else shape([x - 4, 303, x + 4, 311], (px, py) => Math.hypot(px - x, py - 307) - 2, PALE);
    }
    return;
  }
  if (queue.shuffling || queue.genius) {
    // The guide names these steps but does not show them.
    const choices = queue.genius ? ['Genius', 'Start'] : ['Off', 'Songs', 'Albums'];
    choices.forEach((choice, i) => {
      const x = 120 - choices.length * 33 + 2 + i * 66;
      if (choice === (queue.genius ? 'Genius' : ipod.settings.shuffle)) shape([x, 298, x + 62, 317], rounded(x, 298.5, 62, 17, 8), rowBlue(298, 18));
      middle(pen, choice, 311, TIME, WHITE, x, x + 62);
    });
    return;
  }
  drawTrack(pen, queue.seconds / song.seconds, queue.scrubbing);
  const left = `-${clock(song.seconds - Math.floor(queue.seconds))}`;
  const gone = clock(queue.seconds);
  text(gone, 36 - measure(gone, TIME), 311, WHITE, TIME);
  text(left, 236 - measure(left, TIME), 311, WHITE, TIME);
}
export function drawTrack({ fill, shape }, part, scrubbing, { x, y, wide, high } = PANEL.bar) {
  const done = Math.round(Math.min(Math.max(part, 0), 1) * wide);
  fill(x, y, wide, high, shaded([y, [214, 215, 218]], [y + 2, WHITE], [y + high - 1, [226, 226, 228]]));
  if (scrubbing) {
    const at = Math.min(Math.max(x + done, x + 6), x + wide - 6);
    return shape([at - 7, y - 3, at + 8, y + high + 3], polygon([[at, y - 2], [at + 6.5, y + 4.5], [at, y + 11], [at - 6.5, y + 4.5]]), shaded([y, [126, 190, 248]], [y + high, [36, 104, 214]]));
  }
  fill(x, y, done, high, shaded([y, [150, 190, 236]], [y + 2, [112, 164, 230]], [y + high - 1, [58, 118, 208]]));
}

// What holding Select offers, over the screen it was held on: dark over a cover and white over a list.
export function drawCommands(pen, ipod, screen, high) {
  const { fill } = pen;
  const isDark = ['nowPlaying', 'radio', 'voiceMemos'].includes(ipod.stack.at(-2)?.id);
  const rows = rowsOf(ipod);
  fill(0, BAR_HIGH, WIDTH, HEIGHT - BAR_HIGH, BLACK, isDark ? 0.15 : 0.35);
  rows.forEach(({ label }, i) => {
    const y = BAR_HIGH + i * high;
    const isSelected = i === screen.selected;
    if (isSelected) fill(0, y, WIDTH, high, rowBlue(y, high));
    else {
      fill(0, y, WIDTH, high, isDark ? shaded([y, [111, 105, 91]], [y + high, [65, 57, 52]]) : WHITE, isDark ? 0.88 : 1);
      fill(0, y + high - 1, WIDTH, 1, isDark ? [50, 45, 42] : [214, 216, 220]);
    }
    middle(pen, label, y + 21, ROW, isSelected || isDark ? WHITE : BLACK);
  });
  for (let i = 0; i < 10; i++) fill(0, BAR_HIGH + rows.length * high + i, WIDTH, 1, BLACK, 0.45 * (1 - i / 10) ** 2);
}

function drawMemory({ shape }, x, y, wide, high) {
  const box = [x, y, x + wide, y + high];
  const outline = rounded(x, y, wide, high, 4);
  shape(box, outline, shaded([y, [206, 210, 216]], [y + 3, WHITE], [y + high, [232, 234, 238]]));
  shape(box, (px, py) => Math.max(outline(px, py), px - x - wide * storage().part), shaded([y, [146, 200, 240]], [y + high, [52, 136, 214]]));
}

// About: a picture of the memory, then how many things of each kind, then the numbers.
const KINDS = [[90, 190, 236], [178, 166, 226], [250, 226, 130], [246, 178, 84], WHITE];
export function drawAbout(pen, ipod) {
  const { settings: { shuffle, repeat }, battery, queue } = ipod;
  const about = [current(ipod).page, rowsOf(ipod), storage(), shuffle, repeat, battery.level, queue?.playing];
  once(pen, about, () => paintAbout(pen, ipod));
}
function paintAbout(pen, ipod) {
  const { fill, enlarged, shape, text } = pen;
  const { page = 0 } = current(ipod);
  const [name, ...rows] = rowsOf(ipod);
  fill(0, BAR_HIGH, WIDTH, HEIGHT - BAR_HIGH, (x, y) => backdrop((x * 4) / 3, (y * 240) / HEIGHT));
  drawBlackBar(pen, name.label, ipod, IS_NANO_5);
  const scale = 44 / START_LOGO.length;
  enlarged(START_LOGO, (WIDTH - START_LOGO[0].length * scale) / 2, 30, scale, WHITE);
  fill(8, 90, WIDTH - 16, 21, BLACK, 0.3);
  const { used, free } = storage();
  if (IS_NANO_5) middle(pen, `${used} Used`, 106, TITLE, WHITE);
  else {
    text(`${used} Used`, 16, 106, WHITE, TITLE);
    text(`${free} Free`, 224 - measure(`${free} Free`, TITLE), 106, WHITE, TITLE);
  }
  if (page === 0) drawMemory(pen, 12, 139, 216, 20);
  rows.forEach(({ label, value }, i) => {
    const y = page === 0 ? 184 + i * 24 : 146 + i * 24;
    const [left, right] = page === 0 ? [54, 200] : [page === 1 ? 40 : 8, page === 1 ? 200 : 232];
    if (page === 0) shape([38, y - 10, 48, y], rounded(39, y - 9, 8, 8, 1), KINDS[i]);
    text(label, left, y, WHITE, TITLE);
    text(value, right - measure(value, TITLE), y, WHITE, TITLE);
  });
  [108, 120, 132].forEach((x, i) => shape([x - 4, HEIGHT - 22, x + 4, HEIGHT - 14], (px, py) => Math.hypot(px - x, py - HEIGHT + 18) - 2.6, i === page ? WHITE : [30, 36, 42]));
}

// While the computer fills it: two silver arrows chasing each other.
export function drawMessage(pen, name, message, battery) {
  once(pen, [message, battery.level], () => paintMessage(pen, name, message, battery));
}
function paintMessage(pen, name, { heading, text: words }, battery) {
  const { fill, shape } = pen;
  fill(0, BAR_HIGH, WIDTH, HEIGHT - BAR_HIGH, shaded([BAR_HIGH, [78, 78, 79]], [HEIGHT - 8, [13, 13, 14]]));
  drawBlackBar(pen, name, { battery, settings: { shuffle: 'Off', repeat: 'Off' } }, IS_NANO_5);
  const [x, y] = [120, HEIGHT / 2 - 32 + (IS_NANO_5 ? 4 : 0)];
  const box = [x - 50, y - 50, x + 50, y + 54];
  for (const way of [1, -1]) {
    const arrow = (px, py) => {
      const [dx, dy] = [(px - x) * way, (py - y) * way];
      const arc = Math.max(Math.abs(Math.hypot(dx, dy) - 38) - 5, dy + 3, dx > 14 ? dy + 14 : -99);
      return Math.min(arc, polygon([[42.5, -30], [42.5, -3], [16, -3]])(dx, dy));
    };
    shape(box, (px, py) => arrow(px, py - 2), BLACK, 0.5, 5);
    shape(box, arrow, shaded([y - 44, [246, 246, 247]], [y, [176, 177, 180]], [y + 44, [226, 227, 229]]));
  }
  middle(pen, heading, y + 128, HEADING, WHITE);
  middle(pen, words, y + 144, ARTIST, WHITE);
}

