// In place of the site's sound.js: the app plays the music and the noises, so the page is silent. It
// gives the app the sounds of the model shown, made by the site's noises.js, and says which of them is
// due, whether it is heard and whether it is felt. See spec/interfaces.md, "The bridge".
import { SHOWN } from './generation.js';
import { noisesOf, samplesOf } from './noises.js';

// The notes of the invented songs' tunes are still the site's.
export { notesAt, tuneOf } from './sound-site.js';

/** The samples a second of the noises' WAV files. */
const RATE = 44_100;
/** Milliseconds from one click to the next, which makes 20 a second. */
const CLICK_GAP = 50;

/** One channel of 16 bits as a WAV file, in base64. */
function wavOf(samples) {
  const bytes = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, letters) => {
    for (let i = 0; i < letters.length; i++) bytes.setUint8(at + i, letters.charCodeAt(i));
  };
  text(0, 'RIFF');
  bytes.setUint32(4, bytes.byteLength - 8, true);
  text(8, 'WAVEfmt ');
  bytes.setUint32(16, 16, true); // the length of what says how the samples are
  bytes.setUint16(20, 1, true); // as they are, not packed
  bytes.setUint16(22, 1, true);
  bytes.setUint32(24, RATE, true);
  bytes.setUint32(28, RATE * 2, true);
  bytes.setUint16(32, 2, true);
  bytes.setUint16(34, 16, true);
  text(36, 'data');
  bytes.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => {
    bytes.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(sample, 1)) * 32767), true);
  });
  return btoa(String.fromCharCode(...new Uint8Array(bytes.buffer)));
}

export function createSound() {
  let noises; // of the model shown, by name
  let clicksHeard = 0;
  let wheelClicksSeen = 0;
  let clickedAt = -Infinity;
  const isDown = {}; // the parts that are pressed, switched on or plugged in

  async function sendSounds(model, made) {
    const wavs = {};
    for (const [name, parts] of Object.entries(made)) {
      // A noise takes a while to make, so the player draws and answers before each.
      await new Promise((done) => setTimeout(done));
      if (noises !== made) return; // another model is shown by now
      wavs[name] = wavOf(samplesOf(parts, RATE));
    }
    globalThis.page.post({ type: 'noises', model: String(model), wavs });
  }

  // The model shown is another one now. This may be told by modules that have loaded again since,
  // so it is named.
  function changeCase(model) {
    noises = noisesOf(model);
    sendSounds(model, noises).catch((error) => console.warn('Noises not sent:', error.message));
  }

  /** Says that a noise is due now. */
  function make(name, { heard = name in noises, felt = false } = {}) {
    // A noise is of its moment: kept until the app is in front again, it would come late. And with
    // nothing to hear or feel, as when a button of the third comes up, there is nothing to say.
    if (globalThis.page.away || (!heard && !felt)) return;
    if (name === 'click') {
      const now = performance.now();
      if (now - clickedAt < CLICK_GAP) return;
      clickedAt = now;
    }
    globalThis.page.post({ type: 'noise', name, heard, felt });
  }

  changeCase(SHOWN);

  return {
    changeCase,
    // The app needs no first touch to play.
    unlock() {},
    // Tells where a moving part is now: a button, "hold", "cable" or "earphones". It makes its noise
    // when that has changed. A press is felt as the button goes down.
    touch(part, down) {
      if (Boolean(isDown[part]) === down) return;
      isDown[part] = down;
      if (part === 'hold') make('hold');
      else if (part === 'cable' || part === 'earphones') make(part + (down ? 'In' : 'Out'));
      else make(part + (down ? 'Down' : 'Up'), { felt: down });
    },
    // `clicks` counts what the clicker sounds, and `wheelClicks` the clicks of the wheel, which are
    // felt also while the Clicker is off. A button's click is not felt again: its press was.
    // Returns false: no song waits to load.
    update({ clicks, wheelClicks = 0 }) {
      const sounds = clicks > clicksHeard;
      const felt = wheelClicks > wheelClicksSeen;
      if (sounds || felt) make('click', { heard: sounds, felt });
      clicksHeard = clicks;
      wheelClicksSeen = wheelClicks;
      return false;
    },
  };
}
