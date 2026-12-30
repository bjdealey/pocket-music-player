// What only the fifth nano's screen shows: Now Playing with the song over its cover, Genius Mixes upright, the radio, the video camera, the
// pedometer, voice memos and the screen lock. Places and colors were measured in the screens of Apple's guide, which does not show the camera;
// see section 3 of docs/ipod-nano-5-spec.md.
import { BLACK, HEIGHT, WHITE, WIDTH, mix, polygon, rounded, shaded, star, stroke } from './drawing.js?v=4dcf7df8ad';
import { current, dateText, nowPlaying, rowsOf, timeText } from './ipod.js?v=4dcf7df8ad';
import { EFFECTS, LIVE_SECONDS, caloriesOf, frequency, stepsOf } from './nano5.js?v=4dcf7df8ad';
import { PHOTOS, photoAt } from './photos.js?v=4dcf7df8ad';
import { BAR_HIGH, ROW, TITLE, pictureOf } from './screen6.js?v=4dcf7df8ad';
import { once } from './screennano3.js?v=4dcf7df8ad';
import { drawBlackBar, drawSpeaker, drawTrack, middle, rowBlue } from './screennano4.js?v=4dcf7df8ad';
import { eachPixel, measure } from './smooth.js?v=4dcf7df8ad';

const PALE = [190, 190, 192];
const SONG = { ...ROW, size: 16.6 };
const WORDS = { ...ROW, size: 14.2 };
const SMALL = { ...ROW, size: 13.6 };
const HEAD_HIGH = 81; // the bar and the three lines under it
const PANEL_Y = HEAD_HIGH + WIDTH;
const TRACK = { x: 46, y: 341, wide: 149, high: 8 };
const twoDigits = (value) => String(Math.floor(value)).padStart(2, '0');

// Shuffle and repeat show in the bar of Now Playing only.
const withoutOrder = (ipod) => ({ ...ipod, settings: { ...ipod.settings, shuffle: 'Off', repeat: 'Off' } });
const drawHead = ({ fill }) => fill(0, BAR_HIGH, WIDTH, HEAD_HIGH - BAR_HIGH, shaded([BAR_HIGH, [62, 62, 63]], [HEAD_HIGH - 14, [8, 8, 8]], [HEAD_HIGH, BLACK]));
// What lies over the panel is seen in it again, upside down and dark.
function drawPanel({ plot }, colorAt) {
  for (let y = PANEL_Y; y < HEIGHT; y++) {
    const down = (y - PANEL_Y) / (HEIGHT - PANEL_Y);
    for (let x = 0; x < WIDTH; x++) plot(x, y, mix([92 - 74 * down, 92 - 74 * down, 93 - 74 * down], colorAt(x, WIDTH - 1 - (y - PANEL_Y)), 0.16));
  }
}
// A slider's groove, and the raised part of it.
function drawSlider({ shape }, x, wide, knob, knobWide) {
  const [y, high] = [335, 26];
  const box = [x - 1, y - 1, x + wide + 1, y + high + 2];
  shape(box, rounded(x, y, wide, high + 1, 4), [122, 120, 122], 0.6);
  shape(box, rounded(x, y, wide, high, 4), shaded([y, [38, 34, 36]], [y + high, [66, 58, 60]]));
  shape(box, rounded(knob, y, knobWide, high, 4), shaded([y, [166, 166, 168]], [y + high / 2, [126, 126, 128]], [y + high, [92, 92, 94]]));
}

// "scrolling" draws a line that moves when it is too long.
export function drawNowPlaying(pen, ipod, clock, scrolling) {
  const { plot, text, shape } = pen;
  const { queue } = ipod;
  const song = nowPlaying(ipod);
  drawBlackBar(pen, timeText(ipod, ipod.now()), ipod);
  drawHead(pen);
  const cover = pictureOf(song, WIDTH);
  cover.forEach((color, i) => plot(i % WIDTH, HEAD_HIGH + Math.floor(i / WIDTH), color));
  drawPanel(pen, (x, y) => cover[y * WIDTH + x]);
  const area = { x: 10, wide: WIDTH - 20 };
  const line = (words, y, style, color) => words && scrolling(words, y, measure(words, style) < area.wide ? undefined : area, style, color);
  line(song.artist, 38, SMALL, PALE);
  line(song.title, 56, SONG, WHITE);
  line(song.album, 71, SMALL, PALE);

  if (ipod.volumeBar) {
    drawSpeaker(shape, 24, 345, WHITE, 0);
    drawSpeaker(shape, 204, 345, WHITE, 2);
    return drawTrack(pen, ipod.volume / 100, false, TRACK);
  }
  if (queue.rating) {
    const stars = ipod.ratings.get(song) ?? 0;
    for (let i = 0; i < 5; i++) {
      const x = 74 + i * 23;
      if (i < stars) shape([x - 10, 334, x + 10, 354], star(x, 344, 8.5), shaded([336, [160, 200, 246]], [352, [52, 116, 214]]));
      else shape([x - 4, 341, x + 4, 349], (px, py) => Math.hypot(px - x, py - 345) - 2.6, WHITE);
    }
    return;
  }
  if (queue.genius) {
    middle(pen, 'Genius', 353, SMALL, WHITE, 20, 74);
    drawSlider(pen, 84, 129, 84, 67);
    shape([104, 338, 132, 359], polygon([[118, 339.5], [129.5, 348], [118, 356.5]]), WHITE);
    shape([104, 338, 132, 359], rounded(107, 344, 12, 8, 0.5), WHITE);
    return middle(pen, 'Start', 353, SMALL, WHITE, 151, 213);
  }
  if (queue.shuffling) {
    shape([10, 338, 36, 358], stroke(2.4, [[12, 343.5], [17, 343.5], [25, 353], [29, 353]], [[12, 353], [17, 353], [25, 343.5], [29, 343.5]]), WHITE);
    for (const y of [343.5, 353]) shape([10, 338, 36, 358], polygon([[28, y - 4.5], [34.5, y], [28, y + 4.5]]), WHITE);
    const cells = { Off: [44, 47], Songs: [91, 66], Albums: [157, 72] };
    drawSlider(pen, 44, 185, ...cells[ipod.settings.shuffle]);
    for (const [name, [x, wide]] of Object.entries(cells)) middle(pen, name, 353, SMALL, name === ipod.settings.shuffle ? WHITE : PALE, x, x + wide);
    return;
  }
  drawTrack(pen, queue.seconds / song.seconds, queue.scrubbing, TRACK);
  const gone = clock(queue.seconds);
  const left = `-${clock(song.seconds - Math.floor(queue.seconds))}`;
  const time = { ...ROW, size: 12.4 };
  text(gone, 36 - measure(gone, time), 350, WHITE, time);
  text(left, 229 - measure(left, time), 350, WHITE, time);
  middle(pen, `${queue.index + 1} of ${queue.list.length}`, 366, SMALL, WHITE);
}

// One mix: its name and who is in it, four covers, and a dot for each mix.
export function drawMixes(pen, ipod, screen) {
  const { fill, plot, shape } = pen;
  const mixes = rowsOf(ipod, screen);
  const mix_ = mixes[screen.selected];
  drawBlackBar(pen, timeText(ipod, ipod.now()), withoutOrder(ipod));
  drawHead(pen);
  if (!mix_) {
    fill(0, HEAD_HIGH, WIDTH, HEIGHT - HEAD_HIGH, BLACK);
    return middle(pen, 'No Genius Mixes', 200, TITLE, WHITE);
  }
  const isPlaying = ipod.queue?.mix === mix_.label;
  middle(pen, mix_.label, 40, SONG, WHITE, 26, isPlaying ? 186 : 214);
  if (isPlaying) drawSpeaker(pen.shape, Math.round(110 + Math.min(measure(mix_.label, SONG), 150) / 2), 34, WHITE, 2);
  if (screen.selected) shape([8, 28, 20, 40], polygon([[18, 29.5], [18, 38.5], [9.5, 34]]), [120, 120, 122]);
  if (screen.selected < mixes.length - 1) shape([220, 28, 232, 40], polygon([[221.5, 29.5], [230, 34], [221.5, 38.5]]), [120, 120, 122]);
  const artists = [...new Set(mix_.play.map(({ artist }) => artist))];
  const rest = artists.length > 3 ? ', & others' : '';
  middle(pen, `${artists.slice(0, 2).join(', ')}${artists.length > 2 ? ',' : ''}`, 55, SMALL, PALE);
  if (artists.length > 2) middle(pen, artists[2] + rest, 69, SMALL, PALE);

  const albums = [...new Map(mix_.play.map((song) => [song.album, song])).values()];
  const pictures = [0, 1, 2, 3].map((i) => pictureOf(albums[i % albums.length], 112));
  fill(0, HEAD_HIGH, WIDTH, WIDTH, WHITE);
  pictures.forEach((colors, i) => colors.forEach((color, at) => plot((i % 2 ? 122 : 7) + (at % 112), HEAD_HIGH + 7 + Math.floor(i / 2) * 115 + Math.floor(at / 112), color)));
  drawPanel(pen, (x, y) => {
    const [side, column, row] = [x < 120 ? 0 : 1, x < 120 ? x - 7 : x - 122, y - 122];
    return column < 0 || column > 111 || row < 0 || row > 111 ? WHITE : pictures[2 + side][row * 112 + column];
  });
  mixes.forEach((_, i) => {
    const x = WIDTH / 2 + (i - (mixes.length - 1) / 2) * 13;
    shape([Math.floor(x) - 4, 346, Math.ceil(x) + 4, 354], (px, py) => Math.hypot(px - x, py - 350) - 3, i === screen.selected ? WHITE : [140, 140, 142]);
  });
}

// A large number, with its reflection on the floor it stands on.
function drawNumber({ plot }, words, x, y, style, colorAt, shine) {
  eachPixel(words, style, (dx, dy, part) => {
    const [across, down] = [Math.round(x) + dx, y + dy];
    plot(across, down, colorAt(across, down), part);
    plot(across, y + 1 - dy, WHITE, part * shine * Math.max(1 + dy / (style.size * 0.55), 0));
  });
}

const FLOOR = 183;
const DIAL_Y = 293;
const LIVE = { x: 12, y: 345, wide: 217, high: 8 };
function paintGlow({ fill }) {
  fill(0, BAR_HIGH, WIDTH, HEIGHT - BAR_HIGH, (x, y) => {
    const [across, down] = [(x - WIDTH / 2) / 135, (y - FLOOR) / (y < FLOOR ? 85 : 62)];
    const glow = Math.max(1 - Math.hypot(across, down), 0);
    const line = Math.max(1 - Math.abs(y - FLOOR) / 26, 0) ** 2 * Math.max(1 - across ** 2, 0);
    return mix([15, 18, 21], [48, 88, 140], Math.min(0.75 * glow ** 1.3 + 0.45 * line, 1));
  });
}
export function drawRadio(pen, ipod) {
  const { fill, shape, text } = pen;
  const { radio } = ipod;
  once(pen, ['radio'], () => paintGlow(pen));
  drawBlackBar(pen, timeText(ipod, ipod.now()), withoutOrder(ipod));
  const number = { ...ROW, size: 86 };
  const words = frequency(radio.at);
  const x = 194 - measure(words, number);
  drawNumber(pen, words, x, FLOOR, number, shaded([120, [226, 226, 227]], [FLOOR, [200, 200, 202]]), 0.2);
  drawNumber(pen, 'FM', 201, FLOOR, { ...ROW, size: 18 }, () => [206, 206, 208], 0.2);
  if (radio.favorites.includes(radio.at)) shape([199, 118, 214, 134], star(206, 126.5, 6), [206, 206, 208]);
  if (!ipod.earphones) middle(pen, 'Connect earphones', 72, WORDS, PALE);
  else if (radio.scan) middle(pen, 'Scanning', 72, WORDS, PALE);

  if (radio.showsDial || !radio.on) return drawDial(pen, radio);
  const { y, wide, high } = LIVE;
  const at = (seconds) => LIVE.x + Math.round((seconds / LIVE_SECONDS) * wide);
  fill(LIVE.x, y, wide, high, shaded([y, [34, 36, 38]], [y + high, [70, 72, 74]]));
  fill(LIVE.x, y, at(radio.heard) - LIVE.x, high, shaded([y, [216, 216, 217]], [y + high, [150, 150, 152]]));
  const heardTo = at(radio.heard - radio.behind);
  if (!radio.paused) return shape([heardTo - 6, y + 1, heardTo + 6, y + 13], polygon([[heardTo, y + 3], [heardTo + 5, y + 11.5], [heardTo - 5, y + 11.5]]), [246, 196, 84]);
  shape([heardTo - 6, y - 2, heardTo + 6, y + 10], polygon([[heardTo, y - 1.5], [heardTo + 5.5, y + 4], [heardTo, y + 9.5], [heardTo - 5.5, y + 4]]), shaded([y, [158, 208, 250]], [y + 8, [70, 140, 220]]));
  const time = timeText(ipod, radio.paused);
  const left = Math.min(Math.max(heardTo - 31, 4), WIDTH - 67);
  const gray = shaded([302, [142, 142, 144]], [330, [92, 92, 94]]);
  shape([left, 301, left + 64, 332], rounded(left + 1, 302, 62, 28, 4), gray);
  shape([heardTo - 7, 328, heardTo + 7, 337], polygon([[heardTo - 6, 329], [heardTo + 6, 329], [heardTo, 335.5]]), gray);
  text(time, left + 32 - measure(time, SMALL) / 2, 321, WHITE, SMALL);
}

// The dial moves past a red needle in the middle: two megahertz are 60 pixels.
function drawDial({ fill, shape, text }, { at, favorites }) {
  fill(0, DIAL_Y, WIDTH, 38, shaded([DIAL_Y, [26, 28, 30]], [DIAL_Y + 38, [52, 53, 55]]));
  fill(0, DIAL_Y + 38, WIDTH, HEIGHT - DIAL_Y - 38, shaded([DIAL_Y + 38, [10, 10, 10]], [HEIGHT, [22, 22, 23]]));
  const place = (tenths) => WIDTH / 2 + (tenths - at) * 3;
  const faded = (x) => Math.min(Math.max(1.25 - Math.abs(x - WIDTH / 2) / 105, 0.12), 1);
  for (let tenths = 760; tenths <= 1080; tenths += 10) {
    const x = Math.round(place(tenths));
    if (x < -20 || x > WIDTH + 20) continue;
    const isLabelled = tenths % 20 === 0;
    fill(x, isLabelled ? 332 : 338, 1, isLabelled ? 28 : 13, WHITE, 0.85 * faded(x));
    for (const between of [10, 20]) fill(x + between, 341, 1, 7, WHITE, 0.75 * faded(x));
    if (!isLabelled) continue;
    const words = String(tenths / 10);
    const style = { ...ROW, size: 17 };
    text(words, x - measure(words, style) / 2, 320, mix([44, 45, 47], [232, 232, 233], faded(x)), style);
  }
  for (const other of favorites) {
    const x = place(other);
    shape([Math.floor(x) - 5, 347, Math.ceil(x) + 5, 358], (px, py) => Math.hypot(px - x, py - 352.5) - 3.4, [240, 160, 40]);
  }
  fill(WIDTH / 2 - 2, 331, 4, HEIGHT - 331, (x) => [[255, 90, 84], [236, 22, 28], [214, 10, 18], [140, 4, 10]][x - WIDTH / 2 + 2]);
}

// Effects of the camera: where each place takes its color from, measured from the middle to the edges, and what becomes of the color.
const gray = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;
const toned = (...stops) => (color) => shaded(...stops)(0, gray(color));
const noise = (x, y) => { const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return n - Math.floor(n); };
const swelling = (strength) => (u, v) => { const part = Math.hypot(u, v); const by = part < 0.9 ? 1 + strength * (1 - part / 0.9) ** 2 : 1; return [u * by, v * by]; };
const LOOKS = {
  None: {},
  Sepia: { ink: toned([0, [38, 22, 8]], [255, [255, 236, 196]]) },
  'Black and White': { ink: toned([0, BLACK], [255, WHITE]) },
  'X-Ray': { ink: toned([0, [226, 240, 255]], [140, [60, 110, 170]], [255, [4, 10, 24]]) },
  'Film Grain': { ink: (color, x, y) => (noise(x, 7) > 0.988 ? [214, 214, 208] : mix(BLACK, WHITE, gray(color) / 255 + 0.3 * (noise(x, y) - 0.5))) },
  Thermal: { ink: toned([20, [20, 0, 90]], [80, [190, 10, 150]], [140, [246, 90, 20]], [195, [255, 220, 40]], [250, WHITE]) },
  'Security Cam': { ink: (color, x, y) => mix(BLACK, [150, 236, 160], (gray(color) / 255) * (y % 4 < 2 ? 1 : 0.68)) },
  Cyborg: { ink: (color, x, y) => (Math.abs(x - 120) < 1 || Math.abs(y - 188) < 1 ? [255, 120, 100] : mix([30, 0, 0], [255, 60, 40], (gray(color) / 255) * (y % 3 ? 1 : 0.75))) },
  Bulge: { at: swelling(-0.55) },
  Kaleido: { at: (u, v) => { const [far, turn] = [Math.hypot(u, v), Math.PI / 3]; const angle = Math.abs((((Math.atan2(v, u) % turn) + turn) % turn) - turn / 2); return [far * Math.cos(angle), far * Math.sin(angle)]; } },
  'Motion Blur': { smear: 9 },
  Mirror: { at: (u, v) => [-Math.abs(u), v] },
  'Light Tunnel': { at: (u, v) => { const far = Math.hypot(u, v); const by = Math.min(0.45 / Math.max(far, 0.01), 1); return [u * by, v * by]; } },
  Dent: { at: swelling(0.9) },
  Stretch: { at: (u, v) => [Math.sign(u) * Math.abs(u) ** 1.7, Math.sign(v) * Math.abs(v) ** 1.7] },
  Twirl: { at: (u, v) => { const angle = 2.6 * Math.max(1 - Math.hypot(u, v), 0) ** 2; return [u * Math.cos(angle) - v * Math.sin(angle), u * Math.sin(angle) + v * Math.cos(angle)]; } },
};
// One of our photos stands in for what the camera sees.
function paintSeen({ plot }, effect, left, top, wide, high) {
  const { at, ink, smear = 1 } = LOOKS[effect];
  const colors = photoAt(PHOTOS[13], wide, high);
  const seen = (x, y) => colors[Math.min(Math.max(Math.round(y), 0), high - 1) * wide + Math.min(Math.max(Math.round(x), 0), wide - 1)];
  for (let y = 0; y < high; y++) {
    for (let x = 0; x < wide; x++) {
      let [from, down] = [x, y];
      if (at) {
        const [u, v] = at((2 * x) / wide - 1, (2 * y) / high - 1);
        [from, down] = [((u + 1) * wide) / 2, ((v + 1) * high) / 2];
      }
      const samples = Array.from({ length: smear }, (_, i) => seen(from + (i - (smear - 1) / 2) * (wide / 80), down));
      const color = smear === 1 ? samples[0] : [0, 1, 2].map((i) => samples.reduce((sum, one) => sum + one[i], 0) / smear);
      plot(left + x, top + y, ink ? ink(color, x, y) : color);
    }
  }
}
export function drawCamera(pen, ipod) {
  const { shape, text } = pen;
  const { recording, effect } = ipod;
  once(pen, ['camera', effect], () => paintSeen(pen, effect, 0, 0, WIDTH, HEIGHT));
  if (!recording) return;
  const time = [recording.seconds / 3600, (recording.seconds / 60) % 60, recording.seconds % 60].map(twoDigits).join(':');
  const wide = Math.round(measure(time, TITLE));
  shape([WIDTH - wide - 36, 5, WIDTH - 5, 27], rounded(WIDTH - wide - 35, 6, wide + 29, 20, 5), BLACK, 0.5);
  text(time, WIDTH - wide - 28, 21, WHITE, TITLE);
  if (recording.seconds % 1 < 0.6) shape([WIDTH - 24, 8, WIDTH - 8, 24], (x, y) => Math.hypot(x - WIDTH + 16, y - 16) - 5, [236, 30, 30]);
}
const TILE = { wide: 60, high: 94 };
export function drawEffects(pen, { selected }) {
  const { fill, shape } = pen;
  once(pen, ['effects'], () => EFFECTS.forEach((effect, i) => paintSeen(pen, effect, (i % 4) * TILE.wide, Math.floor(i / 4) * TILE.high, TILE.wide - 1, TILE.high - 1)));
  const [x, y] = [(selected % 4) * TILE.wide, Math.floor(selected / 4) * TILE.high];
  const edge = rounded(x, y, TILE.wide - 1, TILE.high - 1, 1);
  shape([x, y, x + TILE.wide, y + TILE.high], (px, py) => -edge(px, py) - 4, rowBlue(y, TILE.high));
  const top = selected < 12 ? HEIGHT - 26 : 0;
  fill(0, top, WIDTH, 26, BLACK, 0.7);
  middle(pen, EFFECTS[selected], top + 18, TITLE, WHITE);
}

const WALK = { x: 11, y: 181, wide: 220, high: 12 };
export function drawPedometer(pen, ipod) {
  const { fill, shape, text } = pen;
  const { walk } = ipod;
  once(pen, ['pedometer'], () => {
    fill(0, BAR_HIGH, WIDTH, HEIGHT - BAR_HIGH, (x, y) => mix(mix([152, 24, 8], [128, 18, 24], Math.max(y - 230, 0) / 146), [240, 98, 22], Math.max(1 - Math.hypot((x - 120) / 190, (y - 168) / 190), 0) ** 0.8));
    for (const y of [205, 270]) {
      fill(WALK.x, y, WALK.wide, 1, [130, 30, 6], 0.7);
      fill(WALK.x, y + 1, WALK.wide, 1, [255, 150, 90], 0.35);
    }
    shape([9, 296, 233, 357], rounded(10, 298, 222, 57, 3), [255, 130, 100], 0.3);
    shape([9, 296, 233, 357], rounded(10, 297, 222, 57, 3), shaded([297, [92, 12, 14]], [303, [122, 18, 20]], [354, [134, 20, 24]]));
  });
  drawBlackBar(pen, 'Pedometer', ipod, true);
  text('steps', 10, 56, WHITE, TITLE);
  const number = { ...ROW, size: 66 };
  const steps = stepsOf(walk);
  const words = steps.toLocaleString('en-US');
  drawNumber(pen, words, (WIDTH - measure(words, number)) / 2, 151, number, shaded([102, WHITE], [151, [226, 226, 228]]), 0.25);
  const { x, y, wide, high } = WALK;
  const track = rounded(x, y, wide, high, 5);
  const box = [x, y, x + wide, y + high];
  shape(box, track, shaded([y, [240, 134, 56]], [y + high, [250, 156, 78]]));
  shape(box, (px, py) => Math.max(track(px, py), px - x - wide * Math.min(steps / walk.goal, 1)), shaded([y, WHITE], [y + high, [206, 206, 208]]));
  text('calories', 10, 227, WHITE, SMALL);
  text('time', 231 - measure('time', SMALL), 227, WHITE, SMALL);
  const value = { ...ROW, size: 20.5 };
  text(caloriesOf(walk), 10, 253, WHITE, value);
  const hundredths = twoDigits((walk.seconds * 100) % 100);
  const time = `${Math.floor(walk.seconds / 60)}'${twoDigits(walk.seconds % 60)}"`;
  text(hundredths, 231 - measure(hundredths, SMALL), 253, WHITE, SMALL);
  text(time, 229 - measure(hundredths, SMALL) - measure(time, value), 253, WHITE, value);
  middle(pen, `Press Center button to ${walk.on ? 'stop' : 'start'}`, 324, SMALL, WHITE);
  middle(pen, 'counting', 338, SMALL, WHITE);
}

// A large studio microphone over a meter.
const METER = { x: 41, y: 289, wide: 158, high: 74 };
function paintMicrophone(pen) {
  const { fill, shape, text } = pen;
  fill(0, BAR_HIGH, WIDTH, 260, (x, y) => mix([72, 72, 74], [10, 10, 11], Math.min(Math.hypot((x - 120) / 130, (y - 140) / 160), 1)));
  const steel = (x) => { const part = (x - 60) / 121; return 0.25 + 0.75 * Math.max(Math.exp(-(((part - 0.27) / 0.13) ** 2)), 0.8 * Math.exp(-(((part - 0.78) / 0.1) ** 2))); };
  const metal = (x) => mix([44, 44, 46], [252, 252, 253], steel(x));
  const bow = (x, y) => Math.abs(rounded(54, 60, 132, 215, 66)(x, y)) - 2.5;
  shape([48, 150, 192, 281], (x, y) => Math.max(bow(x, y), 152 - y), (x, y) => mix([120, 120, 122], [226, 226, 228], (Math.sin(x / 9 + y / 30) + 1) / 2));
  for (const x of [45, 181]) shape([x, 144, x + 15, 166], rounded(x, 144, 14, 21, 2), (px, py) => mix([70, 70, 72], [214, 214, 216], (Math.sin(py * 1.9) + 1) / 2));
  shape([112, 272, 130, 282], rounded(113, 272, 14, 14, 1), metal);
  const body = rounded(60, 27, 121, 243, 60);
  shape([59, 26, 182, 271], body, (x, y) => {
    const [row, light] = [Math.floor(y / 6.2), steel(x)];
    const [dx, dy] = [((x + (row % 2) * 3.6 + 72) % 7.2) - 3.6, (y % 6.2) - 3.1];
    const lit = mix([58, 58, 60], [246, 246, 247], light);
    return mix([10, 10, 11], lit, Math.min(Math.max(Math.hypot(dx, dy) - 1.5, 0), 1));
  });
  fill(60, 140, 121, 30, (x, y) => mix(metal(x), BLACK, y === 140 || y === 169 ? 0.5 : 0));
  shape([110, 145, 130, 165], (x, y) => Math.hypot(x - 120, y - 154.5) - 9, (x, y) => (y % 3 ? [150, 150, 152] : [96, 96, 98]));
  fill(0, 280, WIDTH, HEIGHT - 280, shaded([280, [120, 120, 122]], [281, [58, 58, 60]], [326, [44, 44, 45]], [327, [24, 24, 25]], [HEIGHT, [16, 16, 17]]));
  const { x, y, wide, high } = METER;
  shape([x - 3, y - 3, x + wide + 3, y + high + 3], rounded(x - 2, y - 2, wide + 4, high + 4, 2), BLACK);
  fill(x, y, wide, high, (px, py) => mix([254, 247, 222], [226, 196, 122], Math.min(Math.hypot((px - 120) / 130, (py - y - 20) / 80), 1)));
  // The scale is an arc about a place far below.
  const scale = (part, far) => { const angle = (part - 0.5) * 1.15; return [120 + far * Math.sin(angle), 422 - far * Math.cos(angle)]; };
  const arc = (from, to, far, width) => stroke(width, Array.from({ length: 17 }, (_, i) => scale(from + ((to - from) * i) / 16, far)));
  shape([x, y, x + wide, y + high], arc(0.02, 0.98, 106, 1.2), [70, 54, 30]);
  shape([x, y, x + wide, y + high], arc(0.68, 0.98, 107, 5), [204, 22, 16]);
  [['50', 0], ['30', 0.18], ['20', 0.35], ['10', 0.52], ['7', 0.7], ['5', 0.86], ['0', 0.99]].forEach(([words, part]) => {
    const [px, py] = scale(part, 113);
    const style = { ...ROW, size: 9.5 };
    text(words, px - measure(words, style) / 2, Math.round(py), part < 0.6 ? [60, 46, 26] : [204, 22, 16], style);
  });
  text('VU', 120 - measure('VU', SMALL) / 2, 350, [60, 46, 26], SMALL);
}
export function drawMemo(pen, ipod) {
  const { shape } = pen;
  const { recording } = ipod;
  once(pen, ['memo'], () => paintMicrophone(pen));
  drawBlackBar(pen, recording ? `${Math.floor(recording.seconds / 60)}:${twoDigits(recording.seconds % 60)}` : dateText(ipod.now()), withoutOrder(ipod));
  const isLive = recording && !recording.paused;
  // Nothing is heard here, so the needle only trembles as it does in a quiet room.
  const angle = (isLive ? -0.32 + 0.1 * Math.sin(recording.seconds * 7) + 0.07 * Math.sin(recording.seconds * 17) : -0.56);
  const { x, y, wide, high } = METER;
  const reach = (far) => [120 + far * Math.sin(angle), 422 - far * Math.cos(angle)];
  shape([x, y, x + wide, y + high], stroke(1.6, [reach(58), reach(116)]), [24, 20, 16]);
  shape([x, y, x + wide, y + high], (px, py) => Math.hypot(px - 120, py - 366) - 13, shaded([353, [214, 178, 96]], [363, [96, 70, 30]]));
  shape([183, 295, 195, 307], (px, py) => Math.hypot(px - 189, py - 301) - 4, isLive ? [250, 40, 30] : [104, 14, 14]);
}

const LOCK_WORDS = { 'Enter New Code': 'New Combination', 'Enter Old Code': 'Old Combination', 'Enter Code': 'Enter Combination' };
export function drawCode(pen, ipod, { digits, at, title }, isWrong) {
  const { fill, shape, text } = pen;
  once(pen, ['code'], () => {
    fill(0, BAR_HIGH, WIDTH, HEIGHT - BAR_HIGH, (x, y) => mix(mix([128, 144, 160], [70, 82, 94], Math.min((y - BAR_HIGH) / 210, 1)), [40, 48, 56], 0.25 * ((x - 120) / 120) ** 2));
    shape([52, 222, 188, 246], (x, y) => Math.hypot((x - 120) / 1.2, (y - 234) * 6) - 52, BLACK, 0.5, 14);
    const loop = (x, y) => Math.max(Math.abs(Math.hypot(x - 120, Math.min(y - 107, 0)) - 37.5) - 8, y - 134);
    shape([70, 58, 170, 134], loop, (x, y) => { const far = Math.hypot(x - 120, Math.min(y - 107, 0)); return mix([84, 86, 92], [240, 242, 246], Math.max(1 - Math.abs(far - 36) / 9, 0)); });
    shape([64, 131, 176, 236], rounded(65, 132, 110, 103, 4), (x, y) => mix(mix([198, 178, 124], [140, 120, 72], (y - 132) / 103), [96, 80, 44], Math.max(Math.abs(x - 118) - 40, 0) / 34 + (x > 120 ? 0.12 : 0)));
    fill(67, 132, 106, 1, [236, 222, 178]);
  });
  drawBlackBar(pen, 'Screen Lock', ipod, true);
  shape([34, 275, 207, 322], rounded(35, 276, 170, 44, 4), shaded([276, [82, 84, 88]], [297, [34, 35, 38]], [298, [14, 14, 16]], [320, [24, 25, 28]]));
  const style = { ...ROW, size: 24 };
  digits.forEach((digit, i) => {
    const x = 63 + i * 38;
    if (i === at || isWrong) shape([x - 13, 278, x + 13, 318], rounded(x - 11.5, 279.5, 23, 37, 4), isWrong ? [198, 30, 34] : shaded([280, [92, 168, 236]], [298, [36, 112, 206]], [316, [24, 88, 180]]));
    text(digit, x - measure(digit, style) / 2, 306, i === at || isWrong ? WHITE : [122, 124, 128], style);
    if (i < 3) shape([x + 16, 295, x + 22, 301], (px, py) => Math.hypot(px - x - 19, py - 298) - 1.6, [96, 98, 102]);
  });
  middle(pen, LOCK_WORDS[title] ?? title, 346, SMALL, [226, 230, 234]);
}

// Draws the screens only this model has. True if this was one of them.
const OWN = { radio: drawRadio, camera: drawCamera, pedometer: drawPedometer, voiceMemos: drawMemo };
export function drawOwn(pen, ipod, clock, scrolling) {
  const screen = current(ipod);
  if (screen.id === 'nowPlaying') drawNowPlaying(pen, ipod, clock, scrolling);
  else if (screen.id === 'geniusMixes') drawMixes(pen, ipod, screen);
  else if (screen.id === 'code') drawCode(pen, ipod, screen, ipod.flash > 0);
  else if (screen.id === 'effects') drawEffects(pen, screen);
  else if (OWN[screen.id]) OWN[screen.id](pen, ipod);
  else return false;
  return true;
}
