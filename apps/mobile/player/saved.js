// In the page: what is kept when the app closes or the page loads again. `save` tells the app when it
// changes, and at a start what the app gives back is put on the running player. The page's script
// calls `restore` and `keepSaved`, and host.js `saveNow`. See spec/SPEC.md, R5, and
// spec/interfaces.md, "What is stored".
/* global document */
import { CITIES, homeClock } from './cities.js';
import { showQueue } from './following.js';
import { SHOWN } from './generation.js';
import { menuChoices, RELEASES, valuesOf } from './ipod.js';
import { library } from './library.js';
import { idsOf, songsById } from './playing.js';

/** The shortest time between two looks at whether something changed, in milliseconds. */
const EVERY_MS = 1000;

// What of the player is kept. The site's own settings have the model, colors, sizes and tuning.

const listedCities = () => Object.values(CITIES).flatMap((region) => region.map(([city]) => city));

/** What of a clock the site takes from the phone for its first one. */
const fromPhone = ({ city, hours, isSummer }) => `${city} ${hours} ${isSummer}`;

/**
 * The site's first clock keeps the phone's time until the listener chooses for it. It is known by
 * itself and by what it was made with, as the phone's zone and summer time change while a page runs.
 */
function holdAsHome(clock) {
  globalThis.page.home = clock && { clock, madeWith: fromPhone(clock) };
}

/**
 * The clocks as they are kept, with a mark on the one that is the phone's own, and on one whose city
 * the site's list lacks: the phone gave that city.
 */
function clocksOf(ipod) {
  const { home } = globalThis.page;
  const listed = listedCities();
  return ipod.clocks.map((clock) => {
    if (clock === home?.clock && fromPhone(clock) === home.madeWith) {
      return { ...clock, isHome: true };
    }
    return listed.includes(clock.city) ? clock : { ...clock, isOwnCity: true };
  });
}

function stateOf(ipod) {
  const { queue } = ipod;
  const rated = [...ipod.ratings];
  const ratedIds = idsOf(rated.map(([song]) => song));
  return {
    volume: ipod.volume,
    volumeLimit: ipod.volumeLimit,
    brightness: ipod.brightness,
    model: String(SHOWN),
    version: ipod.version,
    // The Sleep Timer is a countdown, which the app holds.
    settings: Object.fromEntries(Object.entries(ipod.settings).filter(([key]) => key !== 'sleep')),
    onTheGo: idsOf(ipod.onTheGo),
    savedLists: ipod.savedLists.map(([name, songs, seed]) => ({
      name,
      songs: idsOf(songs),
      ...(seed && { seed: idsOf([seed])[0] }),
    })),
    ratings: rated.map(([, stars], n) => [ratedIds[n], stars]),
    clocks: clocksOf(ipod),
    main: ipod.main,
    music: ipod.music ?? null,
    // The place in the song is not here: it changes all the time, and the app has it.
    queue: queue && { source: idsOf(queue.source), list: idsOf(queue.list), index: queue.index },
  };
}

/** The site's own `ipod-1g`, word for word. */
function siteEntry() {
  try {
    return localStorage.getItem('ipod-1g') ?? '{}';
  } catch {
    return '{}'; // storage is blocked, and the site runs on its defaults
  }
}

const saveOf = () => ({ type: 'save', site: siteEntry(), state: stateOf(globalThis.host.ipod) });

function send(message, text = JSON.stringify(message)) {
  globalThis.page.saved = text;
  globalThis.page.post(message);
}

/** Tells the app what is kept, whether or not it changed. */
export const saveNow = () => send(saveOf());

function saveChanges() {
  const message = saveOf();
  const text = JSON.stringify(message);
  if (text !== globalThis.page.saved) send(message, text);
}

/** For when the page's script has started: from here on the app hears of each change. */
export function keepSaved() {
  const { page } = globalThis;
  // What the app holds, or what a new listener starts with, is no news.
  page.saved ??= JSON.stringify(saveOf());
  // But the app takes Tilt for on until it hears otherwise, and would read the sensor for nothing.
  if (globalThis.host.ipod.simulator.tilt === false) saveNow();

  // A change of model makes this module anew: its look takes the place of the one before.
  clearTimeout(page.saveTimer);
  const look = () => {
    page.saveTimer = setTimeout(look, EVERY_MS);
    saveChanges();
  };
  page.saveTimer = setTimeout(look, EVERY_MS);

  page.saveHidden = saveNow;
  if (page.hearsHidden) return;
  page.hearsHidden = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') page.saveHidden();
  });
  globalThis.addEventListener('pagehide', () => page.saveHidden());
}

// What is put back at a start. What this player doesn't have is left out, and the rest stays.

const isInvented = (id) => id.startsWith('demo:');

/**
 * Invented songs and one's own have nothing in common: a playlist of the kind that is not shown went
 * with its songs.
 */
const wentWithItsKind = ({ songs }) =>
  songs.length > 0 && songs.every((id) => isInvented(id) === Boolean(library.own));

function putPlaylists(ipod, saved, songs) {
  const found = (ids) => ids.flatMap((id) => songs.get(id) ?? []);
  ipod.onTheGo = found(saved.onTheGo);
  ipod.savedLists = saved.savedLists
    .filter((list) => !wentWithItsKind(list))
    .map(({ name, songs: ids, seed }) => {
      const [kept] = seed ? found([seed]) : [];
      return kept ? [name, found(ids), kept] : [name, found(ids)];
    });
  ipod.ratings = new Map(
    saved.ratings.flatMap(([id, stars]) => (songs.has(id) ? [[songs.get(id), stars]] : [])),
  );
}

/** The light as the setting has it: in dark mode the site's start has put it on for good. */
function followBacklight(ipod) {
  const { backlight } = ipod.settings;
  if (backlight === 'Always On') Object.assign(ipod, { lit: true, litSeconds: Infinity });
  else if (ipod.lit) {
    Object.assign(ipod, { lit: backlight !== 'Off', litSeconds: parseInt(backlight, 10) || 0 });
  }
}

function putSettings(ipod, saved) {
  if (saved.model !== String(SHOWN) || saved.version !== ipod.version) return;
  for (const [key, value] of Object.entries(saved.settings)) {
    const isKnown = key !== 'sleep' && Object.hasOwn(ipod.settings, key);
    if (isKnown && valuesOf(ipod, key).includes(value)) ipod.settings[key] = value;
  }
  followBacklight(ipod);
}

/** The rows chosen for the main menu and for Music, on software that lets them be chosen. */
function putRows(ipod, saved) {
  const release = RELEASES[ipod.version];
  const offers = (menu) =>
    release.settings.includes(menu) || Boolean(release.subSettings?.includes(menu));
  if (offers('mainMenu')) {
    const known = [...menuChoices(ipod.version), ...release.main];
    const main = saved.main.filter((id) => known.includes(id));
    // Without a row, not even Settings could be reached.
    if (main.length) ipod.main = main;
  }
  if (offers('musicMenu') && saved.music) {
    ipod.music = saved.music.filter((id) => release.musicChoices.includes(id));
  }
}

const isWithin = (value, least, most) => Number.isFinite(value) && value >= least && value <= most;

/** A saved clock as the site has them, or none: its city has to be one that a clock can show. */
function clockFrom(saved, listed, sounds) {
  const isHome = saved?.isHome === true;
  // The phone's own clock is as the phone has it now, and keeps its alarm.
  const { city, hours, isSummer } = (isHome ? homeClock() : saved) ?? {};
  const { alarm } = saved ?? {};
  const isShown = isHome || saved?.isOwnCity === true || listed.includes(city);
  const isClock =
    isShown &&
    typeof city === 'string' &&
    isWithin(hours, -12, 14) &&
    typeof isSummer === 'boolean' &&
    typeof alarm?.on === 'boolean' &&
    Number.isInteger(alarm.minutes) &&
    isWithin(alarm.minutes, 0, 24 * 60 - 1);
  if (!isClock) return [];
  const { on, minutes, sound, rangAt } = alarm;
  const kept = { on, minutes, sound: sounds.includes(sound) ? sound : 'Beep' };
  if (Number.isFinite(rangAt)) kept.rangAt = rangAt;
  return [{ city, hours, isSummer, alarm: kept }];
}

function putClocks(ipod, saved) {
  const listed = listedCities();
  const sounds = ['Beep', ...library.playlists.map(([name]) => name)];
  let home;
  const clocks = saved.clocks.flatMap((entry) => {
    const found = clockFrom(entry, listed, sounds);
    if (entry?.isHome === true) [home] = found;
    return found;
  });
  // None at all is the listener's choice. None that is known leaves the site's own.
  if (!clocks.length && saved.clocks.length) return;
  ipod.clocks = clocks;
  holdAsHome(home);
}

/**
 * The saved queue at the place the app has, which is newer than the save. Songs that are gone are
 * left out; if that is the one of the place, the next one that is left takes it.
 */
function queueFrom({ source, list, index }, place, songs) {
  let at = index;
  let seconds = 0;
  const its = place && (list[place.index] === place.id ? place.index : list.indexOf(place.id));
  if (place && its >= 0) [at, seconds] = [its, place.seconds];

  const kept = (ids) => ids.flatMap((id) => songs.get(id) ?? []);
  const left = kept(list);
  if (!left.length) return null;
  const before = kept(list.slice(0, at)).length;
  const current = songs.get(list[at]);
  return {
    source: kept(source),
    list: left,
    index: before < left.length ? before : 0,
    seconds: current ? Math.min(seconds, current.seconds) : 0,
  };
}

/** Puts on the player what the app gave back, before it takes over what the app plays. */
export function restore() {
  const { saved, place, now } = globalThis.page.fromApp ?? {};
  const { ipod, act } = globalThis.host;
  // At a first start the site's one clock is the one it made from the phone.
  holdAsHome(ipod.clocks[0]);
  if (!saved) return;
  const songs = songsById();

  Object.assign(ipod, { volume: saved.volume, brightness: saved.brightness });
  // Volume Limit can't be set below 10.
  if (saved.volumeLimit >= 10) ipod.volumeLimit = saved.volumeLimit;
  putSettings(ipod, saved);
  putRows(ipod, saved);
  putPlaylists(ipod, saved, songs);
  putClocks(ipod, saved);

  // With `now`, the queue is the app's. Without it the app has none, and hears of this one.
  const queue = !now && saved.queue && queueFrom(saved.queue, place, songs);
  if (queue) act(() => showQueue(ipod, queue));
}
