// In the page: tells the app the site's invented songs, once, with their tunes and covers, so that it
// can play them as files. The page's script imports it. See spec/interfaces.md, "Invented songs".
/* global document */
import { coverOf } from './covers.js';
import { invented } from './library.js';
import { notesAt, tuneOf } from './sound-site.js';

/** The site's notes come round after this many steps: invented.test.ts fails when they don't. */
const STEPS = 96;
/** A cover's pixels across and down. Painting takes four times as long for one twice as wide. */
const COVER_SIZE = 200;

function roundOf(song) {
  const tune = tuneOf(song);
  const notes = Array.from({ length: STEPS }, (_, step) =>
    notesAt(tune, step).map((note) => ({ step, ...note })),
  ).flat();
  return { stepSeconds: tune.stepSeconds, steps: STEPS, notes };
}

/** The cover that the site paints for a song, as a JPEG in base64. */
function jpegOf(song) {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: COVER_SIZE, height: COVER_SIZE });
  const context = canvas.getContext('2d');
  const image = context.createImageData(COVER_SIZE, COVER_SIZE);
  coverOf(song, COVER_SIZE).forEach(([red, green, blue], at) => {
    image.data.set([red, green, blue, 255], at * 4);
  });
  context.putImageData(image, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
}

async function send() {
  // Not the library that is shown: with songs of one's own, the app still needs these for when the
  // last of those is removed.
  const { albumOrder } = invented();
  const covers = {};
  for (const song of albumOrder) {
    if (Object.hasOwn(covers, song.album)) continue;
    // A cover takes a while to paint, so the player draws and answers before each.
    await new Promise((done) => setTimeout(done));
    // A cover is painted on a canvas: not while the app has the drawing stop (still.js).
    while (globalThis.page.still) await new Promise((done) => setTimeout(done, 200));
    covers[song.album] = jpegOf(song);
  }
  const songs = albumOrder.map((song, n) => ({
    id: `demo:${n}`,
    title: song.title,
    artist: song.artist,
    album: song.album,
    seconds: song.seconds,
    tune: roundOf(song),
  }));
  globalThis.page.post({ type: 'invented', songs, covers });
}

// page.js calls this once, after `ready`: not again for the modules of another model.
globalThis.page.afterReady = () =>
  send().catch((error) => console.warn('Invented songs not sent:', error.message));
