// In the page: the player follows the app's music. What the app says is put straight onto the running
// player, outside its `act`, so that playing.js sends none of it back. host.js takes the messages here,
// and the page's script calls `takeNow` at its start. See spec/interfaces.md, "Who decides".
import { endQueue, powerOff, releaseAll } from './ipod.js';
import { idsOf, isSeeking, songsById, toldSoFar } from './playing.js';

/** The Sleep Timer's choices, in minutes. */
const TIMERS = [15, 30, 60, 90, 120];

/**
 * The app pauses the music when the Sleep Timer has run out: a pause after its time switches the
 * player off. The page's own countdown is only for show, and is set by the time that is left.
 */
function followTimer(ipod, playing) {
  const told = toldSoFar();
  if (!told.sleepAt) return;
  const left = (told.sleepAt - Date.now()) / 1000;
  if (left > 0) ipod.sleepLeft = left;
  else if (!playing) {
    powerOff(ipod);
    told.sleepAt = null;
  } else if (globalThis.page.away === 'waiting') {
    // Back after its time, and the music plays: the listener has started it again since.
    ipod.settings.sleep = 'Off';
    ipod.sleepLeft = 0;
    told.sleepAt = null;
  }
}

/**
 * With no queue there is nothing to wait for, and no status will count the time away for the Sleep
 * Timer.
 */
export function comeBack(ipod) {
  followTimer(ipod, false);
  globalThis.page.back();
}

/** Shows the song and place of a status, and whether it plays. */
function take({ index, id, seconds, playing }) {
  const { ipod } = globalThis.host;
  const { queue } = ipod;
  const song = queue?.list[index];
  if (song && idsOf([song])[0] === id) {
    // While the listener looks for a place, the place is the page's: its `move` will tell the app.
    if (!isSeeking(ipod)) {
      if (index !== queue.index) Object.assign(queue, { index, shownFor: 0 });
      // The app's place can be a little past the length that the page has.
      queue.seconds = Math.min(seconds, song.seconds);
    }
    queue.playing = playing;
    if (playing) ipod.on = true;
  }
  followTimer(ipod, playing);
}

/** What was waited for is here: the page's time goes on, and it says again what the listener does. */
function arrived() {
  if (globalThis.page.away === 'waiting') globalThis.page.back();
}

export function status(message) {
  // One from before the app did what the page sent last says nothing about the music now.
  if (message.seq < toldSoFar().seq) return;
  take(message);
  arrived();
}

export function ended({ seq }) {
  if (seq < toldSoFar().seq) return;
  const { ipod } = globalThis.host;
  if (ipod.queue) endQueue(ipod);
  followTimer(ipod, false);
  arrived();
}

export function active(message) {
  const { page, host } = globalThis;
  const { ipod } = host;
  if (!message.active) {
    // A search for a place ends while the app still hears of it: it gets the place that was found,
    // and the loudness back. Silent, the music would stay so for the whole time away.
    host.act(() => {
      releaseAll(ipod);
      if (ipod.queue) ipod.queue.scrubbing = false;
    });
    page.away = 'gone';
    host.letGo(); // the model's buttons come up too, and nothing more is pressed
    return;
  }
  if (!page.away) return;
  // What was pressed since the app left is let go: the app's place holds.
  releaseAll(ipod);
  toldSoFar().seeking = false;
  if (!ipod.queue) return comeBack(ipod);
  ipod.queue.scrubbing = false;
  page.away = 'waiting';
}

/** Gives the player a queue as the site makes one, paused, with Now Playing open on it. */
export function showQueue(ipod, { list, source, index, seconds = 0 }) {
  ipod.queue = {
    source,
    list,
    index,
    seconds,
    shownFor: 0,
    wait: 0,
    playing: false,
    showRemaining: false,
    scrubbing: false,
    art: false,
    rating: false,
    shuffling: false,
  };
  ipod.stack.push({ id: 'nowPlaying', selected: 0, top: 0 });
}

/**
 * For a page that starts while the app plays or holds a queue: it takes that over as it is, and its
 * messages are numbered from above the app's.
 */
export function takeNow() {
  const now = globalThis.page.fromApp?.now;
  if (!now) return;
  const { ipod } = globalThis.host;
  const { status: at, sleepAt } = now;
  // Music that plays after the timer's time was started again since: that timer is over.
  const over = at.playing && sleepAt <= Date.now();
  Object.assign(toldSoFar(), { seq: at.seq, sleepAt: over ? null : sleepAt });

  const songs = songsById();
  const [list, source] = [now.list, now.source].map((ids) => ids.map((id) => songs.get(id)));
  // Songs that the page's library doesn't have can't be shown.
  if (![...list, ...source].every(Boolean)) return;

  showQueue(ipod, { list, source, index: at.index });
  const minutes = (sleepAt - Date.now()) / 60_000;
  if (sleepAt && minutes > 0) {
    ipod.settings.sleep = `${TIMERS.find((choice) => choice >= minutes) ?? TIMERS.at(-1)} Minutes`;
  }
  take(at);
}
