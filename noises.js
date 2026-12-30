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

// Everything else is a snap with no clear pitch. "bands" has, between each two of these edges in hertz, its level in decibels and how many
// milliseconds it takes to fade by 15 decibels. The high pitches are gone in about 2, which makes a snap; the low ones are the case's thump.
const EDGES = [200, 400, 800, 1600, 3200, 6400, 12800, 19000];
const RING_BUTTON = { bands: [[-21, 5], [-11, 5], [-6, 5], [-6, 4], [-14, 3], [-24, 3], [-40, 3]] };
const CLICK_WHEEL = { bands: [[-18, 4], [-12, 4], [-5, 3], [-1, 2], [-6, 2], [-10, 2], [-27, 2]] };
const CLICK_WHEEL_UP = { bands: [[-16, 6], [-12, 5], [-4, 4], [-2, 2], [-9, 2], [-12, 2], [-25, 2]] };
const NANO_WHEEL = { bands: [[-8, 7], [-6, 8], [-11, 4], [-5, 2], [-4, 2], [-5, 1.5], [-21, 2]] };
const NANO_WHEEL_UP = { bands: [[2, 8], [1.5, 11], [-11, 8], [-19, 6], [-30, 5], [-36, 4], [-46, 4]] };
const HOLD = { bands: [[-20, 5], [-22, 6], [-13, 7], [-3, 3], [-5, 2], [-14, 3], [-29, 3]] };
const FIREWIRE = { bands: [[-3, 12], [-2, 10], [-5, 6], [-9, 4], [-14, 3], [-20, 2], [-35, 2]] };
const DOCK = { bands: [[-12, 8], [-8, 7], [-6, 5], [-4, 3], [-7, 2], [-14, 2], [-28, 2]] };
const JACK = { bands: [[-10, 7], [-6, 6], [-3, 4], [-4, 3], [-9, 2], [-16, 2], [-30, 2]] };
const SCRAPE = { bands: [-20, -14, -9, -5, -4, -9, -20].map((level) => [level, 22]), rise: 15 };

const CASE = -14; // how much quieter than the clicker the case is, in decibels. At the clicker's level it was too loud. Not measured
const after = (part, at, level) => ({ ...part, at, level: CASE + level });

// The noises of one model: { click, press, release, hold, cableIn, cableOut, earphonesIn, earphonesOut }. Each is a list of parts,
// "at" so many milliseconds. The third has no moving buttons, so it has no press.
export function noisesOf(model) {
  const isFirst = model === 1 || model === 2;
  const [down, up, quieter] = isFirst ? [RING_BUTTON, RING_BUTTON, -8] : String(model).startsWith('nano') ? [NANO_WHEEL, NANO_WHEEL_UP, -5] : [CLICK_WHEEL, CLICK_WHEEL_UP, -4];
  const cable = isFirst ? FIREWIRE : DOCK;
  return {
    click: [CLICKERS[model]],
    ...(model !== 3 && { press: [after(down, 0, 0)], release: [after(up, 0, quieter)] }),
    hold: [after(HOLD, 0, 0)],
    cableIn: [after(SCRAPE, 0, -10), after(cable, 40, 0)],
    cableOut: [after(cable, 0, -3), after(SCRAPE, 5, -13)],
    earphonesIn: [after(JACK, 0, -8), after(JACK, 40, 0)],
    earphonesOut: [after(JACK, 0, -2), after(JACK, 30, -8)],
  };
}

const ENERGY = 2.5e-5; // of every noise, less its highest "level". The ear judges noises this short by their energy, so they sound about equally loud
const TONES_PER_BAND = 16;

// The pitches of a part, each with its strength, how long it takes to fade by 20 decibels, and where in its turn it starts. The same part
// always gives the same ones.
function ringsOf({ tones, bands, ms }) {
  if (tones) return tones.map(([hz, level]) => ({ hz, ms, strength: 10 ** (level / 20), turn: 0 }));
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  return bands.flatMap(([level, fade], band) => Array.from({ length: TONES_PER_BAND }, () => ({
    hz: EDGES[band] * (EDGES[band + 1] / EDGES[band]) ** random(),
    ms: (fade * 20) / 15,
    strength: 10 ** (level / 20) / Math.sqrt(TONES_PER_BAND),
    turn: random() * 2 * Math.PI,
  })));
}

// One noise as samples, at so many samples a second.
export function samplesOf(parts, rate) {
  const made = parts.map((part) => {
    const { at = 0, level = 0, rise = 0.3 } = part;
    const rings = ringsOf(part).filter(({ hz }) => hz < rate / 2);
    return { at, level, rise, rings, end: at + rise + 3 * Math.max(...rings.map(({ ms }) => ms)) }; // by then it has faded by 60 decibels
  });
  const samples = new Float32Array(Math.ceil((Math.max(...made.map(({ end }) => end)) / 1000) * rate));
  for (const { at, level, rise, rings, end } of made) {
    for (let i = Math.ceil((at / 1000) * rate); i < (end / 1000) * rate; i++) {
      const t = (i / rate) * 1000 - at;
      const start = 10 ** (level / 20) * Math.min(t / rise, 1);
      for (const { hz, ms, strength, turn } of rings) samples[i] += start * strength * 10 ** -Math.max((t - rise) / ms, 0) * Math.sin((2 * Math.PI * hz * t) / 1000 + turn);
    }
  }
  const sum = samples.reduce((all, sample) => all + sample * sample, 0);
  const loudest = 10 ** (Math.max(...made.map(({ level }) => level)) / 20);
  const scale = loudest * Math.sqrt((ENERGY * rate) / sum);
  return samples.map((sample) => sample * scale);
}
