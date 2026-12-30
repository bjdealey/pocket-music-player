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
// Select on each model going "down" and coming "up", which is "quieter" by so many decibels.
const FIRST_BUTTON = {
  down: [[-21, 5], [-11, 5], [-7, 5], [-5, 4], [-8, 3], [-17, 3], [-31, 4]], up: [[-4, 13], [-5, 13], [-6, 5], [-7, 6], [-5, 3], [-14, 5], [-28, 5]], quieter: 13,
};
const MINI_BUTTON = {
  down: [[-12, 8], [-15, 6], [-8, 3], [-4.5, 4], [-3.5, 3], [-13, 3], [-22, 3]], up: [[-13, 8], [-14, 6], [-6, 4], [-4.5, 4], [-7, 3], [-15, 3], [-26, 3]], quieter: 4,
};
const FOURTH_BUTTON = {
  down: [[-16, 8], [-13, 5], [-7, 3], [-3.5, 3], [-4, 3], [-12, 3], [-26, 3]], up: [[-16, 9], [-12, 5], [-6, 4], [-4, 3], [-8.5, 3], [-14, 3], [-30, 3]], quieter: 3,
};
const CLASSIC_BUTTON = {
  down: [[-9, 12], [-6, 7], [-7, 6], [-4, 4], [-10, 4], [-14, 5], [-26, 5]], up: [[-2, 9], [-7, 9], [-5, 6], [-7, 6], [-14, 6], [-25, 6], [-36, 5]], quieter: 2,
};
const BUTTONS = {
  1: FIRST_BUTTON, 2: FIRST_BUTTON,
  4: FOURTH_BUTTON, photo: FOURTH_BUTTON, mini: MINI_BUTTON, mini2: MINI_BUTTON,
  5: { down: [[-21, 8], [-11, 4], [-6, 4], [-2.5, 3], [-4, 3], [-11, 2.5], [-30, 2]], up: [[-19, 10], [-10, 5], [-6, 4], [-4, 3], [-10, 3], [-13, 2], [-34, 2]], quieter: 2 },
  6: CLASSIC_BUTTON, 7: CLASSIC_BUTTON,
  nano: { down: [[-12, 10], [-17, 7], [-11, 6], [-4, 3], [-4, 2], [-15, 3], [-26, 4]], up: [[2, 10], [-9, 6], [-9, 4], [-14, 6], [-20, 5], [-26, 4], [-36, 4]], quieter: 6 },
  nano2: { down: [[-8, 7], [-6, 8], [-11, 4], [-5, 2], [-4, 2], [-5, 1.5], [-21, 2]], up: [[2, 8], [1.5, 11], [-11, 8], [-19, 6], [-30, 5], [-36, 4], [-46, 4]], quieter: 5 },
  nano3: { down: [[-20, 7], [-17, 5], [-12, 4], [-3, 3], [-3, 3], [-9, 3], [-25, 2]], up: [[-19, 7], [-14, 4], [-7, 4], [-3, 3], [-14, 4], [-15, 3], [-27, 3]], quieter: 1 },
  nano4: { down: [[-27, 6], [-16, 4], [-6, 1.5], [-5, 2], [-13, 3], [-21, 2], [-25, 3]], up: [[-21, 8], [-16, 4], [-11, 2], [-4, 2], [-5, 3], [-9, 3], [-12, 2]], quieter: 5 },
  nano5: { down: [[-41, 14], [-28, 3], [-12.5, 3], [-1, 2], [-6, 2], [-10, 2], [-37, 3]], up: [[-38, 6], [-27, 4], [-13, 4], [-3, 2], [-5, 2], [-9, 1], [-32, 2]], quieter: 3 },
};
// How many decibels each range of the other buttons differs from Select. They lack its bright edge.
const BESIDE_SELECT = {
  select: [0, 0, 0, 0, 0, 0, 0],
  menu: [2, 1, 1, 0, -8.5, -3.5, -6.5],
  play: [4, 4, 2, -1.5, -9, -5, -8],
  next: [0, -1, -1, 1, -5.5, -2, -5],
  previous: [1, 1, 2, 0, -7, -3, -6],
};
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
  const button = BUTTONS[model];
  const cable = model === 1 || model === 2 ? FIREWIRE : DOCK;
  return {
    click: [CLICKERS[model]],
    ...(button && Object.fromEntries(Object.entries(BESIDE_SELECT).flatMap(([name, change]) => {
      const changed = (bands) => ({ bands: bands.map(([level, ms], i) => [level + change[i], ms]) });
      return [[name + 'Down', [after(changed(button.down), 0, 0)]], [name + 'Up', [after(changed(button.up), 0, -button.quieter)]]];
    }))),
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
