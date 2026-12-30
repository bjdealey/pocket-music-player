import test from 'node:test';
import assert from 'node:assert/strict';
import { songs } from './library.js?v=783d8e2a6f';
import { notesAt, tuneOf } from './sound.js?v=783d8e2a6f';

const tune = (song) => JSON.stringify(Array.from({ length: 32 }, (_, step) => notesAt(tuneOf(song), step)));

test('every song has its own tune, the same each time', () => {
  assert.equal(new Set(songs.map(tune)).size, songs.length);
  assert.equal(tune(songs[0]), tune(songs[0]));
});

test('notes stay in a comfortable range', () => {
  for (const song of songs) {
    for (let step = 0; step < 96; step++) {
      for (const { hz } of notesAt(tuneOf(song), step)) assert.ok(hz >= 50 && hz <= 2000, `${song.title}: ${hz}`);
    }
  }
});
