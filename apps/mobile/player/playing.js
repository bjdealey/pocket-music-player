// In the page: tells the app what the listener plays. The page's script imports `watch`, and an edit of
// its `act` calls it before the site's clock and what was pressed, and what it returns after them. So
// one comparison finds each change, whatever made it. What changes the player outside `act` is not
// told. See spec/interfaces.md, "Who decides".
import { nowPlaying } from './ipod.js';
import { library } from './library.js';
import { tuning } from './tuning.js';

/** The longest step of the page's clock, in seconds: an edit of the page's script holds it to this. */
const STEP = 0.25;

/** Fast forward, rewind and scrubbing: the listener looks for a place, and the site is silent. */
const isSeeking = ({ queue, held, radio, booting }) =>
  Boolean(
    queue &&
    (queue.scrubbing ||
      (!booting &&
        !radio?.on &&
        ['next', 'previous'].some((b) => held[b]?.used && held[b].seconds >= tuning.skip))),
  );

/** What of the player the app is told of. */
function look(ipod) {
  const { queue, settings } = ipod;
  return {
    on: ipod.on,
    volume: Math.min(ipod.volume, ipod.volumeLimit),
    timer: settings.sleep,
    sleepLeft: ipod.sleepLeft,
    queue: queue && {
      list: queue.list,
      source: queue.source,
      index: queue.index,
      // The app's place can be a little past the length the page has, where the page's clock stops it.
      seconds: Math.min(queue.seconds, nowPlaying(ipod).seconds),
      playing: queue.playing,
      repeat: settings.repeat.toLowerCase(),
    },
  };
}

const sameSongs = (a, b) =>
  a === b || (a.length === b.length && a.every((song, n) => song === b[n]));

/** A song of one's own has its ID. An invented one is named by its place in the albums. */
function idsOf(songs) {
  const places = new Map(library.albumOrder.map((song, n) => [song, `demo:${n}`]));
  return songs.map((song) => song.id ?? places.get(song));
}

/** The message about the queue, without its number, or none if the music goes on as it did. */
function news(before, after, { seeking, found }) {
  const was = before.queue;
  const is = after.queue;
  if (!is) return was && { type: 'stop' };
  const { index, seconds, playing, repeat } = is;
  const place = { index, seconds, playing, repeat };
  if (!was || !sameSongs(was.list, is.list) || !sameSongs(was.source, is.source)) {
    return { type: 'play', source: idsOf(is.source), list: idsOf(is.list), ...place };
  }
  // While the listener looks for a place, the place is not news until it is found.
  const elsewhere = !seeking && (found || seconds < was.seconds || seconds > was.seconds + STEP);
  const changed =
    elsewhere ||
    index !== was.index ||
    playing !== was.playing ||
    repeat !== was.repeat ||
    (before.on && !after.on);
  return changed ? { type: 'move', id: idsOf([is.list[index]])[0], ...place } : null;
}

/** Looks at the player before something happens to it. What it returns tells the app what did. */
export function watch(ipod) {
  const before = look(ipod);
  return () => {
    // Kept on `globalThis.page`: a change of model makes this module anew, and the app goes on.
    const told = (globalThis.page.told ??= { seq: 0, loudness: null, seeking: false });
    const after = look(ipod);
    const seeking = isSeeking(ipod);
    const message = news(before, after, { seeking, found: told.seeking && !seeking });
    told.seeking = seeking;

    const loudness = seeking ? 0 : (after.volume / 100) ** 2;
    // The app hears it when it changes, and has it before the first song.
    const isNews =
      told.loudness === null
        ? message?.type === 'play' || after.volume !== before.volume || seeking
        : loudness !== told.loudness;
    // Silence, and the first loudness, come before what is said of the song. A loudness that comes
    // back comes after it, so that nothing is heard of the place that was left.
    const isFirst = seeking || told.loudness === null;
    const sayLoudness = () => {
      told.loudness = loudness;
      globalThis.page.post({ type: 'loudness', value: loudness });
    };
    if (isNews && isFirst) sayLoudness();
    if (message) globalThis.page.post({ ...message, seq: (told.seq += 1) });
    if (isNews && !isFirst) sayLoudness();

    // A timer that was set or ended by hand. The app's own runs out: the countdown is no news.
    if (after.timer !== before.timer || after.sleepLeft > before.sleepLeft) {
      const at = after.sleepLeft ? Math.round(Date.now() + after.sleepLeft * 1000) : null;
      globalThis.page.post({ type: 'sleep', at });
    }
  };
}
