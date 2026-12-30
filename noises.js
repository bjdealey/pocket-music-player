// The noises the case itself makes: the clicker, the buttons, the Hold switch and the plugs. They are built from figures measured in
// videos of real units; docs/ipod-sounds.md has the videos, and says which figures are estimates. No recording is used.

// The clicker is a small buzzer that rings at a few pitches. "tones" has each pitch in hertz and its level in decibels. "ms" is how long
// it takes to fade by 20 decibels, and "rise" how long to start.
const FIRST = { tones: [[2800, 0], [4150, -5], [7300, -6]], ms: 5.5, rise: 1.5 };
const FOURTH = { tones: [[4350, 0], [5100, -1], [3300, -7]], ms: 8, rise: 1 };
const MINI = { tones: [[4594, 0], [9750, -3], [5438, -5], [4313, -7]], ms: 6, rise: 2 };
const CLASSIC = { tones: [[4660, 0], [5344, 0], [4300, -4]], ms: 4.5, rise: 1 };
const CLICKERS = {
  1: FIRST, 2: FIRST,
  3: { tones: [[3300, 0], [3560, -3]], ms: 5, rise: 2 },
  4: FOURTH, photo: FOURTH, mini: MINI, mini2: MINI,
  5: { tones: [[5400, 0], [3240, -1.5], [4490, -3]], ms: 7, rise: 3 },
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
// Each body in millimetres: height, width, depth, how far the wheel's middle is below the body's, and the signs on it from the wheel's middle.
const BODIES = {
  1: [102, 61.8, 19.9, 18.8, 22.8], 2: [102, 61.8, 18.3, 18.8, 22.8], 3: [104.1, 61, 15.7, 26.3, 0],
  4: [104.1, 61, 14.5, 20.3, 18.4], photo: [104.1, 61, 19.05, 20.3, 18.4], mini: [91.4, 50.8, 12.7, 17.1, 16], mini2: [91.4, 50.8, 12.7, 17.1, 16],
  5: [103.5, 61, 10.9, 21.3, 15.5], 6: [103.5, 61.8, 10.5, 21.6, 16.1], 7: [103.5, 61.8, 10.5, 21.6, 16.1],
  nano: [90, 40, 6.9, 13.6, 12.6], nano2: [90, 40, 6.5, 13.3, 12.3], nano3: [69.8, 52.3, 6.5, 17.4, 11], nano4: [90.7, 38.7, 6.2, 21.9, 11.7], nano5: [90.7, 38.7, 6.2, 25.4, 11],
};
const sizeOf = (model) => Math.log(BODIES[model][0] * BODIES[model][1] * BODIES[model][2]);

// Select going "down" and coming "up", which is "quieter" by so many decibels. The first two were heard in one video, through one
// microphone, so what differs between them is the body: the larger one has more thump.
const SMALL = { down: [[-20, 7], [-17, 5], [-12, 4], [-3, 3], [-3, 3], [-9, 3], [-25, 2]], up: [[-19, 7], [-14, 4], [-7, 4], [-3, 3], [-14, 4], [-15, 3], [-27, 3]], quieter: 1 }; // nano3
const LARGE = { down: [[-21, 8], [-11, 4], [-6, 4], [-2.5, 3], [-4, 3], [-11, 2.5], [-30, 2]], up: [[-19, 10], [-10, 5], [-6, 4], [-4, 3], [-10, 3], [-13, 2], [-34, 2]], quieter: 2 }; // 5
// The others were heard through other microphones. The models that are missing were not heard.
const FIRST_HEARD = { down: [[-21, 5], [-11, 5], [-7, 5], [-5, 4], [-8, 3], [-17, 3], [-31, 4]], up: [[-4, 13], [-5, 13], [-6, 5], [-7, 6], [-5, 3], [-14, 5], [-28, 5]], quieter: 13 };
const MINI_HEARD = { down: [[-12, 8], [-15, 6], [-8, 3], [-4.5, 4], [-3.5, 3], [-13, 3], [-22, 3]], up: [[-13, 8], [-14, 6], [-6, 4], [-4.5, 4], [-7, 3], [-15, 3], [-26, 3]], quieter: 4 };
const CLASSIC_HEARD = { down: [[-9, 12], [-6, 7], [-7, 6], [-4, 4], [-10, 4], [-14, 5], [-26, 5]], up: [[-2, 9], [-7, 9], [-5, 6], [-7, 6], [-14, 6], [-25, 6], [-36, 5]], quieter: 2 };
const HEARD = {
  1: FIRST_HEARD, 2: FIRST_HEARD, mini: MINI_HEARD, mini2: MINI_HEARD, 6: CLASSIC_HEARD, 7: CLASSIC_HEARD,
  nano: { down: [[-12, 10], [-17, 7], [-11, 6], [-4, 3], [-4, 2], [-15, 3], [-26, 4]], up: [[2, 10], [-9, 6], [-9, 4], [-14, 6], [-20, 5], [-26, 4], [-36, 4]], quieter: 6 },
  nano2: { down: [[-8, 7], [-6, 8], [-11, 4], [-5, 2], [-4, 2], [-5, 1.5], [-21, 2]], up: [[2, 8], [1.5, 11], [-11, 8], [-19, 6], [-30, 5], [-36, 4], [-46, 4]], quieter: 5 },
  nano4: { down: [[-27, 6], [-16, 4], [-6, 1.5], [-5, 2], [-13, 3], [-21, 2], [-25, 3]], up: [[-21, 8], [-16, 4], [-11, 2], [-4, 2], [-5, 3], [-9, 3], [-12, 2]], quieter: 5 },
  nano5: { down: [[-41, 14], [-28, 3], [-12.5, 3], [-1, 2], [-6, 2], [-10, 2], [-37, 3]], up: [[-38, 6], [-27, 4], [-13, 4], [-3, 2], [-5, 2], [-9, 1], [-32, 2]], quieter: 3 },
};
const between = (a, b, share) => (Array.isArray(a) ? a.map((value, i) => between(value, b[i], share)) : a + (b - a) * share);
// What a body of this model's size gives, on the line through the two above.
const expected = (model, part) => between(SMALL[part], LARGE[part], (sizeOf(model) - sizeOf('nano3')) / (sizeOf(5) - sizeOf('nano3')));
// A video tells about the model and about its microphone and table, which cannot be told apart. So take the middle of it and the size's.
const buttonOf = (model, part) => (HEARD[model] ? between(expected(model, part), HEARD[model][part], 0.5) : expected(model, part));

// How many decibels each range of Menu differs from Select. The buttons on the wheel lack its bright edge.
const MENU = [2, 1, 1, 0, -8.5, -3.5, -6.5];
// Where each button is from the wheel's middle, in distances of the signs.
const PLACES = { select: [0, 0], menu: [0, -1], play: [0, 1], next: [1, 0], previous: [-1, 0] };
// How much more easily the body gives way there than in its middle, as for a solid block that is free to rock.
function giveAt(model, [across, down]) {
  const [height, width, , wheel, sign] = BODIES[model];
  return 1 + 12 * ((wheel + down * sign) / height) ** 2 + 12 * ((across * sign) / width) ** 2;
}
// The bands of a button going down or coming up. Where the body gives way more, there is more thump: half the decibels, as a rocking body
// moves less air than one that moves as a whole.
function bandsOf(model, name, part) {
  if (name === 'select') return buttonOf(model, part);
  const thump = 5 * Math.log10(giveAt(model, PLACES[name]) / giveAt(model, PLACES.menu));
  return buttonOf(model, part).map(([level, ms], i) => [level + MENU[i] + (i < 3 ? thump : 0), ms]);
}
const HOLD = { bands: [[-20, 5], [-22, 6], [-13, 7], [-3, 3], [-5, 2], [-14, 3], [-29, 3]] };
const FIREWIRE = { bands: [[-3, 12], [-2, 10], [-5, 6], [-9, 4], [-14, 3], [-20, 2], [-35, 2]] };
const DOCK = { bands: [[-12, 8], [-8, 7], [-6, 5], [-4, 3], [-7, 2], [-14, 2], [-28, 2]] };
const JACK = { bands: [[-10, 7], [-6, 6], [-3, 4], [-4, 3], [-9, 2], [-16, 2], [-30, 2]] };
const SCRAPE = { bands: [-20, -14, -9, -5, -4, -9, -20].map((level) => [level, 22]), rise: 15 };

const CASE = -14; // how much quieter than the clicker the case is, in decibels. At the clicker's level it was too loud. Not measured
const after = (part, at, level) => ({ ...part, at, level: CASE + level });

// The switch and plugs were measured or estimated for a sixth. This fits one to the size of another model.
const fit = (part, model) => ({ ...part, bands: part.bands.map(([level, ms], i) => [level + expected(model, 'down')[i][0] - expected(6, 'down')[i][0], ms]) });

// The noises of one model: { click, selectDown, selectUp and so on for each button, hold, cableIn, cableOut, earphonesIn, earphonesOut }.
// Each is a list of parts, "at" so many milliseconds. The third's buttons do not move, so they have none.
export function noisesOf(model) {
  const cable = fit(model === 1 || model === 2 ? FIREWIRE : DOCK, model);
  const [hold, jack] = [fit(HOLD, model), fit(JACK, model)];
  const buttons = model === 3 ? [] : Object.keys(PLACES).flatMap((name, spot) => [
    [name + 'Down', [after({ bands: bandsOf(model, name, 'down'), spot }, 0, 0)]],
    [name + 'Up', [after({ bands: bandsOf(model, name, 'up'), spot }, 0, -buttonOf(model, 'quieter'))]],
  ]);
  return {
    click: [CLICKERS[model]],
    ...Object.fromEntries(buttons),
    hold: [after(hold, 0, 0)],
    cableIn: [after(SCRAPE, 0, -10), after(cable, 40, 0)],
    cableOut: [after(cable, 0, -3), after(SCRAPE, 5, -13)],
    earphonesIn: [after(jack, 0, -8), after(jack, 40, 0)],
    earphonesOut: [after(jack, 0, -2), after(jack, 30, -8)],
  };
}

const ENERGY = 2.5e-5; // of every noise, less its highest "level". The ear judges noises this short by their energy, so they sound about equally loud
const TONES_PER_BAND = 16;
const LOWEST = 150; // hertz
const FADE_OUT_MS = 2; // at the very end, so that a noise does not stop with a tick

// How strongly the ear takes a pitch, as energy: the A curve of IEC 61672, which is 1 at 1000 Hz.
function heard(hz) {
  const f = hz * hz;
  return (1.2589 * (12194 ** 2 * f * f) / ((f + 20.6 ** 2) * Math.sqrt((f + 107.7 ** 2) * (f + 737.9 ** 2)) * (f + 12194 ** 2))) ** 2;
}

// The pitches of a part in groups: all tones, or one group for each band. Each pitch has its strength, how long it takes to fade by 20
// decibels, and where in its turn it starts. "energy" is what a band must have, and "weight" how the ear takes it. The body
// has the same pitches everywhere, and each spot on it brings them out by other amounts, up to 6 decibels.
function groupsOf({ tones, bands, ms, spot = 0 }) {
  if (tones) return [{ rings: tones.map(([hz, level]) => ({ hz, ms, strength: 10 ** (level / 20), turn: 0 })), weight: 1 }];
  const randomFrom = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const [random, amount] = [randomFrom(1), randomFrom(7919 * (spot + 1))];
  return bands.map(([level, fade], band) => {
    const [from, to] = [EDGES[band], EDGES[band + 1]];
    const rings = Array.from({ length: TONES_PER_BAND }, (_, i) => ({ hz: from * (to / from) ** ((i + random()) / TONES_PER_BAND), ms: (fade * 20) / 15, strength: 10 ** ((amount() * 12 - 6) / 20), turn: random() * 2 * Math.PI }));
    return { rings, energy: 10 ** (level / 10) * fade, weight: heard(Math.sqrt(from * to)) };
  });
}

const energyOf = (samples) => samples.reduce((all, sample) => all + sample * sample, 0);

// Takes out what is below LOWEST: a Butterworth filter of the second order.
function withoutRumble(samples, rate) {
  const w = Math.tan((Math.PI * LOWEST) / rate);
  const a = 1 / (1 + Math.SQRT2 * w + w * w);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return samples.map((x) => {
    const y = a * (x - 2 * x1 + x2 - 2 * (w * w - 1) * y1 - (1 - Math.SQRT2 * w + w * w) * y2);
    [x1, x2, y1, y2] = [x, x1, y, y1];
    return y;
  });
}

// One noise as samples, at so many samples a second.
export function samplesOf(parts, rate) {
  const made = parts.map((part) => {
    const { at = 0, level = 0, rise = 0.3 } = part;
    const groups = groupsOf(part).map((group) => ({ ...group, rings: group.rings.filter(({ hz }) => hz < rate / 2) })).filter(({ rings }) => rings.length);
    return { at, level, rise, groups, end: at + rise + 3 * Math.max(...groups.flatMap(({ rings }) => rings.map(({ ms }) => ms))) }; // by then it has faded by 60 decibels
  });
  const length = Math.ceil((Math.max(...made.map(({ end }) => end)) / 1000) * rate);
  let samples = new Float64Array(length);
  let loudness = 0;
  for (const { at, level, rise, groups, end } of made) {
    for (const { rings, energy, weight } of groups) {
      const group = new Float64Array(length);
      for (let i = Math.ceil((at / 1000) * rate); i < (end / 1000) * rate; i++) {
        const t = (i / rate) * 1000 - at;
        const shape = Math.min(t / rise, 1) * Math.min((end - at - t) / FADE_OUT_MS, 1);
        for (const { hz, ms, strength, turn } of rings) group[i] += shape * strength * 10 ** -Math.max((t - rise) / ms, 0) * Math.sin((2 * Math.PI * hz * t) / 1000 + turn);
      }
      const is = energyOf(group);
      const wanted = 10 ** (level / 10) * (energy ?? is); // the pitches of a band get in each other's way by chance, so its energy is set
      group.forEach((sample, i) => { samples[i] += sample * Math.sqrt(wanted / is); });
      loudness += wanted * weight;
    }
  }
  if (parts[0].bands) samples = withoutRumble(samples, rate);
  const loudest = 10 ** (Math.max(...made.map(({ level }) => level)) / 20);
  const scale = loudest * Math.sqrt((ENERGY * rate) / loudness);
  return Float32Array.from(samples, (sample) => sample * scale);
}
