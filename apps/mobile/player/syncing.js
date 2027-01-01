// In the page: songs were added or removed. The player gets the new library as after the site's own
// sync, and then what was made on it is put back by ID, less the songs that went. The site's
// `changeLibrary` alone would empty it all. Nothing is sent to the app: it knows. host.js takes the
// message here. See spec/interfaces.md, "Who decides".
import { comeBack } from './following.js';
import { changeLibrary } from './ipod.js';
import { groupBy, invented, library, sortedByTitle } from './library.js';
import { libraryOf } from './own-songs.js';
import { idsOf, toldSoFar } from './playing.js';

/** Gives for songs of the library before the same songs in the one after, less those that went. */
function songsIn(after, idsBefore, before) {
  const byOld = new Map(before.map((song, n) => [song, idsBefore[n]]));
  const byId = new Map(idsOf(after).map((id, n) => [id, after[n]]));
  return (songs) => songs.flatMap((song) => byId.get(byOld.get(song)) ?? []);
}

/**
 * The queue with the songs that are left, at the song it was at. If that one went, at the next one
 * that is left: the app has moved on, and its next status says where to.
 */
function queueAfter(queue, again) {
  const list = again(queue.list);
  if (!list.length) return null;
  const before = again(queue.list.slice(0, queue.index)).length;
  const [current] = again([queue.list[queue.index]]);
  // A search for a place or a choice of stars ends with the page that showed it.
  Object.assign(queue, {
    list,
    source: again(queue.source),
    index: before < list.length ? before : 0,
    scrubbing: false,
    genius: false,
    art: false,
    rating: false,
    shuffling: false,
  });
  if (current) queue.seconds = Math.min(queue.seconds, current.seconds);
  else {
    Object.assign(queue, { seconds: 0, shownFor: 0 });
    // The place that was looked for was in a song that is gone.
    toldSoFar().seeking = false;
  }
  return queue;
}

/** Puts back what of the player held songs. */
function putBack(ipod, { queue, onTheGo, savedLists, ratings, genius }, again) {
  ipod.queue = queue && queueAfter(queue, again);
  ipod.onTheGo = again(onTheGo);
  // A playlist that Genius made, whose song went, can't be made anew: it is a plain one now.
  ipod.savedLists = savedLists.map(([name, songs, seed]) => {
    const [kept] = seed ? again([seed]) : [];
    return kept ? [name, again(songs), kept] : [name, again(songs)];
  });
  ipod.ratings = new Map(
    [...ratings].flatMap(([song, stars]) => again([song]).map((kept) => [kept, stars])),
  );
  const [seed] = genius ? again([genius.seed]) : [];
  ipod.genius = seed && { seed, songs: again(genius.songs) };
}

export function sync({ library: sent }) {
  const { ipod } = globalThis.host;
  const next = libraryOf(sent, { groupBy, sortedByTitle }) ?? invented();
  // The invented songs and one's own have nothing in common: at such a change all of it goes.
  const isSameKind = Boolean(library.own) === sent.own;
  // What is kept is found by ID, and the invented songs have theirs from the library shown now.
  const before = library.albumOrder;
  const idsBefore = idsOf(before);
  const held = (({ queue, onTheGo, savedLists, ratings, genius }) => ({
    queue,
    onTheGo,
    savedLists,
    ratings,
    genius,
  }))(ipod);

  changeLibrary(ipod, next);
  if (isSameKind) putBack(ipod, held, songsIn(next.albumOrder, idsBefore, before));
  else Object.assign(ipod, { ratings: new Map(), genius: undefined });

  // With no queue the app has nothing to say where it is: the page doesn't wait for it.
  if (!ipod.queue && globalThis.page.away === 'waiting') comeBack(ipod);
}
