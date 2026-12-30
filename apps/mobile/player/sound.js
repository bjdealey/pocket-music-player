// In place of the site's sound.js: the app plays the music and the noises, so the page is silent.
// The notes of the invented songs' tunes are still the site's.
export { notesAt, tuneOf } from './sound-site.js';

export function createSound() {
  return {
    changeCase() {},
    unlock() {},
    touch() {},
    update: () => false, // no song waits to load
  };
}
