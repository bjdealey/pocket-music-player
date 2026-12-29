// What only the fifth nano does: FM radio, the video camera, the pedometer and voice memos. No drawing, and no menu model: ipod.js asks these
// functions and follows their answer, { back: how many screens to leave, open: the screen to show }. A web page has no receiver, step
// counter or recorder of its own here, so stations are even places on the dial, steps come at a steady walk, and nothing is recorded.
// See section 2 of docs/ipod-nano-5-spec.md.

// Frequencies are whole tenths of a megahertz: the lowest, the highest and the step between two, from Apple's guide.
const REGIONS = { Americas: [875, 1079, 2], Asia: [875, 1080, 1], Australia: [875, 1079, 2], Europe: [875, 1080, 1], Japan: [760, 900, 1] };
export const REGION_NAMES = Object.keys(REGIONS);
export const LIVE_SECONDS = 15 * 60; // how far back paused radio goes
const SCAN_SECONDS = 5; // on each station
const DIAL_SECONDS = 5; // until the bar takes the dial's place; estimated
const SEEK_RATE = 10; // along paused radio; estimated
const STATIONS = { first: 6, apart: 18 }; // ours, from the lowest frequency on
const STEPS_PER_SECOND = 1.8; // an ordinary walk
const CALORIES = 0.00033; // for each step and pound; estimated from the numbers in the guide's picture
const MEMO_LABELS = ['None', 'Podcast', 'Interview', 'Lecture', 'Idea', 'Meeting', 'Memo'];
export const EFFECTS = ['None', 'Sepia', 'Black and White', 'X-Ray', 'Film Grain', 'Thermal', 'Security Cam', 'Cyborg', 'Bulge', 'Kaleido', 'Motion Blur', 'Mirror', 'Light Tunnel', 'Dent', 'Stretch', 'Twirl'];

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const STILL = { on: false, heard: 0, behind: 0, paused: null, scan: 0, waited: 0, showsDial: true };
export const createOwn = () => ({
  earphones: false,
  radio: { ...STILL, at: REGIONS.Americas[0], favorites: [] }, // heard, behind: seconds kept, and how far before the live broadcast it plays
  walk: { on: false, seconds: 0, began: null, weight: null, goal: 10000, sessions: [] },
  recording: null, // { kind: 'film' or 'memo', began, seconds, paused }
  films: [], memos: [], effect: EFFECTS[0],
});
// What a restart leaves as it was.
export const keepOwn = ({ earphones, radio, walk, films, memos, effect }) => ({ earphones, radio: { ...radio, ...STILL }, walk: { ...walk, on: false }, films, memos, effect });

export const frequency = (at) => (at / 10).toFixed(1);
export const stepsOf = ({ seconds }) => Math.floor(seconds * STEPS_PER_SECOND);
export const caloriesOf = (walk) => Math.round(stepsOf(walk) * (walk.weight ?? 0) * CALORIES);
export const isBusy = ({ radio, walk, recording }) => Boolean(radio.on || walk.on || recording);

const keepsLive = ({ settings }) => settings.livePause !== 'Off';
export const stopRadio = ({ radio }) => Object.assign(radio, STILL);
// It needs earphones, whose cord is its aerial, and nothing else plays beside it.
function startRadio(ipod) {
  if (!ipod.earphones) return;
  if (!ipod.radio.on) Object.assign(ipod.radio, STILL, { on: true });
  if (ipod.queue) ipod.queue.playing = false;
}
export function setOwnEarphones(ipod, isIn, screen) {
  ipod.earphones = isIn;
  if (isIn && screen.id === 'radio') return startRadio(ipod);
  if (isIn) return;
  stopRadio(ipod);
  if (ipod.queue) ipod.queue.playing = false;
}

export function tuneRadio(ipod, at) {
  const [low, high, step] = REGIONS[ipod.settings.radioRegion];
  const { on, scan } = ipod.radio;
  Object.assign(ipod.radio, STILL, { on, scan, at: clamp(low + Math.round((at - low) / step) * step, low, high) });
}
// The next favorite, or without any the next station, round the end of the dial.
function hop(ipod, direction) {
  const { at, favorites } = ipod.radio;
  const [low, high] = REGIONS[ipod.settings.radioRegion];
  const stations = Array.from({ length: Math.floor((high - low - STATIONS.first) / STATIONS.apart) + 1 }, (_, i) => low + STATIONS.first + i * STATIONS.apart);
  const inOrder = (favorites.length ? [...favorites].sort((a, b) => a - b) : stations);
  const next = direction > 0 ? inOrder.find((other) => other > at) ?? inOrder[0] : inOrder.findLast((other) => other < at) ?? inOrder.at(-1);
  tuneRadio(ipod, next);
}
export function pauseRadio(ipod) {
  const { radio } = ipod;
  if (radio.paused) Object.assign(radio, { paused: null, showsDial: false });
  else Object.assign(radio, { paused: ipod.now(), showsDial: !keepsLive(ipod), scan: 0 });
}
const moveBack = ({ radio }, seconds) => { radio.behind = clamp(radio.behind + seconds, 0, radio.heard); };

const toMenuOf = (ipod, id) => (ipod.stack.at(-2)?.id === id ? { back: 1 } : { back: 1, open: { id } });
function stopRecording(ipod) {
  const { kind, began, seconds } = ipod.recording;
  const list = kind === 'film' ? 'films' : 'memos';
  ipod[list] = [{ began, seconds, label: null }, ...ipod[list]];
  ipod.recording = null;
}
const startRecording = (ipod, kind) => { ipod.recording = { kind, began: ipod.now(), seconds: 0, paused: false }; };

// Opening some of these does more than show them.
export function openOwn(ipod, { id }) {
  if (id === 'radio') startRadio(ipod);
  if (id !== 'camera' && id !== 'voiceMemos') return;
  stopRadio(ipod);
  if (ipod.queue) ipod.queue.playing = false;
}

const PRESSES = {
  radio(ipod, button) {
    const { radio } = ipod;
    if (button === 'menu') return toMenuOf(ipod, 'radioMenu');
    if (!radio.on) return {};
    const direction = { next: 1, previous: -1 }[button];
    if (button === 'play') pauseRadio(ipod);
    else if (button === 'select' && radio.scan) radio.scan = 0;
    else if (button === 'select') Object.assign(radio, { showsDial: !radio.showsDial || !keepsLive(ipod), waited: 0 });
    else if (radio.showsDial) hop(ipod, direction);
    else moveBack(ipod, -direction * 60);
    return {};
  },
  camera(ipod, button) {
    if (button === 'menu') {
      if (ipod.recording) stopRecording(ipod);
      ipod.effect = EFFECTS[0];
      return toMenuOf(ipod, 'cameraRoll');
    }
    if (button === 'select' && ipod.recording) stopRecording(ipod);
    else if (button === 'select') startRecording(ipod, 'film');
    return {};
  },
  voiceMemos(ipod, button) {
    const { recording } = ipod;
    if (!recording && button === 'menu') return toMenuOf(ipod, 'memoMenu');
    if (!recording && ['select', 'play'].includes(button)) startRecording(ipod, 'memo');
    else if (recording && ['menu', 'play'].includes(button)) {
      recording.paused = true;
      return { open: { id: 'memoChoices' } };
    }
    return {};
  },
  memoChoices(ipod, button) {
    if (button !== 'play' && button !== 'menu') return null;
    ipod.recording.paused = false;
    return { back: 1 };
  },
  pedometer(ipod, button) {
    if (button !== 'select') return null;
    const { walk } = ipod;
    if (walk.on) {
      walk.on = false;
      walk.sessions = [{ ...walk, sessions: undefined }, ...walk.sessions];
    } else Object.assign(walk, { on: true, seconds: 0, began: ipod.now() });
    return {};
  },
};
// Null when the button does here what it does everywhere.
export const pressOwn = (ipod, screen, button) => PRESSES[screen.id]?.(ipod, button) ?? null;
// What holding Select opens.
export const heldOwn = ({ radio, recording }, { id }) => (id === 'radio' && radio.on ? { id: 'radioChoices' } : id === 'camera' && !recording ? { id: 'effects' } : null);

export function turnOwn(ipod, { id }, steps) {
  if (['camera', 'voiceMemos', 'pedometer'].includes(id)) return true;
  if (id !== 'radio') return false;
  const { radio } = ipod;
  if (radio.showsDial) tuneRadio(ipod, radio.at + steps * REGIONS[ipod.settings.radioRegion][2]);
  else moveBack(ipod, -steps * 5);
  return true;
}

// True when paused radio has waited so long that the iPod goes to sleep. "held" is how long Next or Previous must stay down.
export function tickOwn(ipod, seconds, { id }, held) {
  const { radio, walk, recording } = ipod;
  if (walk.on) walk.seconds += seconds;
  if (recording && !recording.paused) recording.seconds += seconds;
  if (!radio.on) return false;
  if (keepsLive(ipod)) {
    radio.heard = Math.min(radio.heard + seconds, LIVE_SECONDS);
    if (radio.paused) radio.behind = Math.min(radio.behind + seconds, LIVE_SECONDS);
    if (radio.paused && radio.behind === LIVE_SECONDS) {
      stopRadio(ipod);
      return true;
    }
  }
  for (const [button, direction] of [['next', 1], ['previous', -1]]) {
    const hold = ipod.held[button];
    if (id !== 'radio' || !hold || hold.seconds < held) continue;
    if (!radio.showsDial) moveBack(ipod, -direction * SEEK_RATE * seconds);
    else if (!hold.used) Object.assign(radio, { scan: direction, waited: SCAN_SECONDS });
    hold.used = true;
  }
  radio.waited += seconds;
  if (radio.scan && radio.waited >= SCAN_SECONDS) hop(ipod, radio.scan);
  else if (!radio.scan && radio.waited >= DIAL_SECONDS && keepsLive(ipod)) radio.showsDial = false;
  return false;
}

const favor = (ipod) => {
  const { at, favorites } = ipod.radio;
  ipod.radio.favorites = favorites.includes(at) ? favorites.filter((other) => other !== at) : [...favorites, at];
  return { back: 1 };
};
const lasting = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export const WEIGHT = { key: 'weight', min: 50, max: 400, step: 1, show: (v) => `${v} lb` };
const GOAL = { key: 'goal', min: 500, max: 50000, step: 500, show: (v) => `${v.toLocaleString('en-US')} Steps` };
export const WALK_CONTROLS = [WEIGHT, GOAL];

// The rows of these screens. "act" is what Select does on a row. "dated" writes a date and time.
export const ownScreens = ({ link, emptyList, settingRows, dated }) => ({
  radio: { title: 'Radio', rows: () => [], says: ({ radio, earphones }) => [`${frequency(radio.at)} FM`, !earphones && 'connect earphones', radio.favorites.includes(radio.at) && 'favorite', radio.paused && 'paused'].filter(Boolean).join(', ') },
  radioMenu: { title: 'Radio', rows: (ipod) => [
    { label: 'Play Radio', open: { id: 'radio' } },
    ...(ipod.radio.on ? [{ label: 'Stop Radio', act: () => { stopRadio(ipod); return {}; } }] : []),
    link('favorites'), emptyList('Tagged Songs'), emptyList('Recent Songs'), ...settingRows(ipod, ['radioRegion', 'livePause']),
  ] },
  favorites: { title: 'Favorites', rows: (ipod) => ipod.radio.favorites.map((at) => ({ label: `${frequency(at)} FM`, act: () => { tuneRadio(ipod, at); return { open: { id: 'radio' } }; } })) },
  radioChoices: { title: 'Options', rows: (ipod) => [
    { label: ipod.radio.favorites.includes(ipod.radio.at) ? 'Remove from Favorites' : 'Add to Favorites', act: () => favor(ipod) },
    { label: 'Cancel', back: true },
  ] },
  camera: { title: 'Video Camera', rows: () => [], says: ({ recording, effect }) => (recording ? `recording, ${lasting(recording.seconds)}` : `ready, effect ${effect}`) },
  effects: { title: 'Effects', rows: (ipod) => EFFECTS.map((effect) => ({ label: effect, act: () => { ipod.effect = effect; return { back: 1 }; } })) },
  cameraRoll: { title: 'Camera Roll', rows: (ipod) => ipod.films.map((film) => ({ label: dated(ipod, film.began), open: { id: 'film', film } })) },
  film: { title: 'Video', rows: (ipod, { film }) => [{ label: 'Length', value: lasting(film.seconds) }, { label: 'Delete', act: () => { ipod.films = ipod.films.filter((other) => other !== film); return { back: 1 }; } }] },
  fitness: { title: 'Fitness', rows: () => ['pedometer', 'walks', 'walkSettings'].map(link) },
  pedometer: { title: 'Pedometer', rows: () => [], says: ({ walk }) => `${walk.on ? 'counting' : 'stopped'}, ${stepsOf(walk)} steps` },
  walks: { title: 'History', rows: (ipod) => ipod.walk.sessions.map((session) => ({ label: dated(ipod, session.began), open: { id: 'contact', title: 'Session', lines: [
    { label: dated(ipod, session.began), bold: true }, { label: 'Steps', value: String(stepsOf(session)), space: true }, { label: 'Calories', value: String(caloriesOf(session)) }, { label: 'Time', value: lasting(session.seconds) },
  ] } })) },
  walkSettings: { title: 'Settings', rows: ({ walk }) => [['Daily Step Goal', GOAL], ['Weight', WEIGHT]].map(([label, tune]) => ({ label, value: walk[tune.key] === null ? undefined : tune.show(walk[tune.key]).replace(' Steps', ''), tune })) },
  voiceMemos: { title: 'Voice Memos', rows: () => [], says: ({ recording }) => (recording ? `recording, ${lasting(recording.seconds)}` : 'ready to record') },
  memoChoices: { title: 'Options', rows: (ipod) => [
    { label: 'Resume', act: () => { ipod.recording.paused = false; return { back: 1 }; } },
    { label: 'Stop and Save', act: () => { stopRecording(ipod); return { back: 1 }; } },
  ] },
  memoMenu: { title: 'Voice Memos', rows: () => [{ label: 'Record', open: { id: 'voiceMemos' } }, link('memos')] },
  memos: { title: 'Voice Memos', rows: (ipod) => ipod.memos.map((memo) => ({ label: memo.label ?? dated(ipod, memo.began), open: { id: 'memo', memo } })) },
  memo: { title: 'Voice Memo', rows: (ipod, { memo }) => [
    { label: 'Label', open: { id: 'memoLabels', memo } },
    { label: 'Delete', act: () => { ipod.memos = ipod.memos.filter((other) => other !== memo); return { back: 1 }; } },
  ] },
  memoLabels: { title: 'Label', rows: (ipod, { memo }) => MEMO_LABELS.map((label) => ({ label, act: () => { memo.label = label === 'None' ? null : label; return { back: 1 }; } })) },
});
