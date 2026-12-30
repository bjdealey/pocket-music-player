// The songs on the iPod: Apple's when brands.js finds them, otherwise these invented ones.
import { loadSongs } from './brands.js?v=773474a659';
import { COLOR, IS_BLACK, IS_MINI, IS_MINI_2, IS_NANO, IS_NANO_2, IS_NANO_3, IS_CURVED } from './generation.js?v=773474a659';

const ALBUMS = [
  ['Paper Lanterns', 'Harbour Street', 'Alternative', 'M. Okafor', ['Low Tide', 'Paper Lanterns', 'Ferry to Nowhere', 'Salt on the Window']],
  ['Second Shift', 'The Night Porters', 'Rock', 'D. Lindqvist', ['Clock In', 'Fluorescent', 'Coffee at 4 AM', 'Last Bus Home']],
  ['Études for Rain', 'Clara Voss', 'Classical', 'Clara Voss', ['No. 1 in Grey', 'No. 2, Slow Drip', 'No. 3 for Gutters and Tin Roof']],
  ['Kilometre Zero', 'Quiet Junction', 'Electronic', 'J. Freyr', ['Departures', '1979 Hatchback', 'Overpass', 'Zero (Reprise)']],
  ['Big Yellow Field', 'Wren & Hollis', 'Folk', 'E. Hollis', ['Barn Swallow', 'Quilt', 'Just Before Harvest', "You're the Weather"]],
  ['Extra Mustard', 'Vic Delgado Trio', 'Jazz', 'V. Delgado', ['Extra Mustard', 'Jukebox Waltz', 'Blue Kazoo', 'Next Exit']],
];

export function sortKey(text) {
  const key = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/^(the|an|a) /, '');
  return /^[a-z]/.test(key) ? key : `~${key}`;
}
const byText = (a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0);

// [name, songs] pairs in list order; an object would move names such as "311" to the front. Songs without the field are left out.
export function groupBy(songs, field) {
  const groups = Map.groupBy(songs.filter((song) => song[field]), (song) => song[field]);
  return [...groups].sort(([a], [b]) => byText(a, b));
}

function invented() {
  const songs = ALBUMS.flatMap(([album, artist, genre, composer, titles], a) =>
    titles.map((title, t) => ({ title, artist, album, genre, composer, seconds: 150 + ((a * 47 + t * 31) % 160) })));
  const pick = (...titles) => titles.map((title) => songs.find((song) => song.title === title));
  return {
    albumOrder: songs,
    songs: sortedByTitle(songs),
    artists: groupBy(songs, 'artist'),
    playlists: [
      ['Late Drive', pick('Departures', 'Fluorescent', 'Overpass', 'Last Bus Home')],
      ['Sunday Morning', pick('Quilt', 'No. 1 in Grey', 'Barn Swallow', 'Blue Kazoo')],
      ['Top Rated', pick('Low Tide', '1979 Hatchback', 'Extra Mustard')],
    ],
  };
}

export const sortedByTitle = (songs) => [...songs].sort((a, b) => byText(a.title, b.title));

export let albumOrder, songs, artists, playlists;
let available; // our own songs leave as much as the size of this model and color does
export let library; // all of these together
export const setLibrary = (filled) => { ({ albumOrder, songs, artists, playlists, available } = library = filled); };
export const freeSpace = () => available ?? (IS_NANO_2 && IS_BLACK || IS_NANO_3 && COLOR !== 'Silver' || IS_CURVED ? '7.3 GB' : IS_NANO || IS_NANO_3 || IS_MINI && !IS_MINI_2 ? '3.6 GB' : '4.5 GB');
setLibrary((await loadSongs()) ?? invented());
