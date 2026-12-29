import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverOf, hasCover } from './covers.js?v=150c33b6e2';

test('the invented albums have covers in every size, each its own', () => {
  const albums = ['Paper Lanterns', 'Second Shift', 'Études for Rain', 'Kilometre Zero', 'Big Yellow Field', 'Extra Mustard'];
  const seen = albums.map((album) => {
    const pixels = coverOf({ album }, 96);
    assert.equal(pixels.length, 96 * 96);
    assert.ok(pixels.flat().every((value) => value >= 0 && value <= 255), album);
    return pixels.join();
  });
  assert.equal(new Set(seen).size, albums.length);
  assert.equal(coverOf({ album: 'Second Shift' }, 200).length, 200 * 200);
});

test('a song without a cover has none, and one that is still loading or cannot be had says so', async () => {
  assert.equal(hasCover({ album: 'Unknown' }), false);
  assert.equal(coverOf({ album: 'Unknown' }, 96), undefined);
  const song = { album: 'Second Shift', cover: 'https://example.test/a.jpg' }; // its own cover goes before a painted one
  assert.equal(hasCover(song), true);
  assert.equal(coverOf(song, 96), null);
  await new Promise((done) => setImmediate(done));
  assert.equal(coverOf(song, 96), undefined); // Node has no pictures, so loading fails
});
