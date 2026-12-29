import test from 'node:test';
import assert from 'node:assert/strict';
import { groupBy, sortKey } from './library.js?v=34284e5b6f';

test('names sort without articles or accents, with numbers last', () => {
  const names = ['99', 'Zebra', 'The Apple', 'Évora', 'Fig'];
  assert.deepEqual(names.sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : 1)), ['The Apple', 'Évora', 'Fig', 'Zebra', '99']);
});

test('grouping leaves out songs without the field', () => {
  assert.deepEqual(groupBy([{ genre: 'Rock' }, {}], 'genre'), [['Rock', [{ genre: 'Rock' }]]]);
});
