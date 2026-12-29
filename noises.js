// The noises the case itself makes: the clicker, the buttons, the Hold switch and the plugs. They are built from figures measured in
// videos of real units; docs/ipod-sounds.md has the videos, and says which figures are estimates. No recording is used.

// The clicker is a small buzzer that rings at a few pitches. "tones" has each pitch in hertz and its level in decibels. "ms" is how long
// it takes to fade by 20 decibels, and "rise" how long to start.
const FIRST = { tones: [[2800, 0], [4150, -5], [7300, -6]], ms: 5.5, rise: 1.5 };
const FOURTH = { tones: [[4350, 0], [5100, -1], [3300, -7]], ms: 8, rise: 1 };
const CLASSIC = { tones: [[4660, 0], [5344, 0], [4300, -4]], ms: 4.5, rise: 1 };
const CLICKERS = {
  1: FIRST, 2: FIRST,
  3: { tones: [[3300, 0], [3560, -3]], ms: 5, rise: 2 },
  4: FOURTH, photo: FOURTH, mini: FOURTH, mini2: FOURTH,
  5: { tones: [[4594, 0], [11100, -1], [9800, -3]], ms: 7, rise: 2 },
  6: CLASSIC, 7: CLASSIC,
  nano: { tones: [[3375, 0], [5530, 0], [2250, -3]], ms: 5, rise: 1 },
  nano2: { tones: [[4690, 0], [8530, 0], [2530, -4]], ms: 12, rise: 2 },
  nano3: { tones: [[6050, 0], [5770, -7], [11100, -9]], ms: 7, rise: 3 },
  nano4: { tones: [[6234, 0], [8813, 0]], ms: 8, rise: 3 },
  nano5: { tones: [[3850, 0], [2484, -8], [6328, -10]], ms: 11, rise: 4 },
};

// Everything else is a snap with no clear pitch. "bands" has its level in decibels between each two of these edges, in hertz.
const EDGES = [350, 1000, 2000, 4000, 8000, 14000, 20000];
const RING_BUTTON = { bands: [-8, -4, -7, -11, -19, -36], ms: 11, rise: 0.5 };
const CLICK_WHEEL = { bands: [-6, -9, -12, -14, -24, -38], ms: 9, rise: 1 };
const NANO_WHEEL = { bands: [-4, -17, -21, -13, -22, -35], ms: 13, rise: 1 };
const HOLD = { bands: [-11, -5, -7, -9, -14, -24], ms: 8, rise: 1 };
const FIREWIRE = { bands: [-2, -6, -10, -14, -22, -35], ms: 14, rise: 1 };
const DOCK = { bands: [-10, -5, -4, -8, -16, -28], ms: 9, rise: 1 };
const JACK = { bands: [-5, -4, -6, -10, -18, -30], ms: 9, rise: 0.5 };
const SCRAPE = { bands: [-12, -8, -4, -4, -10, -20], ms: 30, rise: 15 };

const later = (part, at, level = 0) => ({ ...part, at, level });
const released = (part) => [{ ...part, pitch: 1.2, level: -6 }]; // a button coming up is quieter and a little higher

// The noises of one model: { click, press, release, hold, cableIn, cableOut, earphonesIn, earphonesOut }. Each is a list of parts,
// "at" so many milliseconds. The third has no moving buttons, so it has no press.
export function noisesOf(model) {
  const isNano = String(model).startsWith('nano');
  const button = { 1: RING_BUTTON, 2: RING_BUTTON, 3: null }[model];
  const press = button === undefined ? (isNano ? NANO_WHEEL : CLICK_WHEEL) : button;
  const cable = model === 1 || model === 2 ? FIREWIRE : DOCK;
  return {
    click: [CLICKERS[model]],
    ...(press && { press: [press], release: released(press) }),
    hold: [HOLD],
    cableIn: [later(SCRAPE, 0, -10), later(cable, 40)],
    cableOut: [later(cable, 0, -3), later(SCRAPE, 5, -10)],
    earphonesIn: [later(JACK, 0, -8), later(JACK, 40)],
    earphonesOut: [later(JACK, 0, -2), later(JACK, 30, -8)],
  };
}

const ENERGY = 2.5e-5; // of every noise, less its highest "level". The ear judges noises this short by their energy, so they sound about equally loud
const TONES_PER_BAND = 16;

// The pitches of a part, each with its strength and where in its turn it starts. The same part always gives the same ones.
function ringsOf({ tones, bands, pitch = 1 }) {
  if (tones) return tones.map(([hz, level]) => ({ hz, strength: 10 ** (level / 20), turn: 0 }));
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  return bands.flatMap((level, band) => Array.from({ length: TONES_PER_BAND }, () => ({
    hz: pitch * EDGES[band] * (EDGES[band + 1] / EDGES[band]) ** random(),
    strength: 10 ** (level / 20) / Math.sqrt(TONES_PER_BAND),
    turn: random() * 2 * Math.PI,
  })));
}

// One noise as samples, at so many samples a second.
export function samplesOf(parts, rate) {
  const lengthOf = ({ at = 0, rise, ms }) => at + rise + 3 * ms; // by then it has faded by 60 decibels
  const samples = new Float32Array(Math.ceil((Math.max(...parts.map(lengthOf)) / 1000) * rate));
  let sum = 0;
  for (const part of parts) {
    const { at = 0, level = 0, ms, rise } = part;
    const rings = ringsOf(part).filter(({ hz }) => hz < rate / 2);
    for (let i = Math.ceil((at / 1000) * rate); i < Math.min(((lengthOf(part)) / 1000) * rate, samples.length); i++) {
      const t = i / rate - at / 1000;
      const shape = 10 ** (level / 20) * Math.min((t * 1000) / rise, 1) * 10 ** -Math.max((t * 1000 - rise) / ms, 0);
      for (const { hz, strength, turn } of rings) samples[i] += shape * strength * Math.sin(2 * Math.PI * hz * t + turn);
    }
  }
  for (const sample of samples) sum += sample * sample;
  const loudest = 10 ** (Math.max(...parts.map(({ level = 0 }) => level)) / 20);
  const scale = loudest * Math.sqrt((ENERGY * rate) / sum);
  return samples.map((sample) => sample * scale);
}
