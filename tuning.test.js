import test from 'node:test';
import assert from 'node:assert/strict';
import { createIpod, current, press, rotate, rowsPerStep } from './ipod.js?v=146357921c';
import { applyTuning, tuning } from './tuning.js?v=146357921c';

test('saved values apply; missing, broken and out-of-range ones use the default', (t) => {
  t.after(() => applyTuning());
  applyTuning({ countsPerRow: 6, fastFrom: 'fast', fastMost: 999, extra: 1 });
  assert.equal(tuning.countsPerRow, 6);
  assert.equal(tuning.fastFrom, 240);
  assert.equal(tuning.fastMost, 12);
  assert.equal('extra' in tuning, false);
  applyTuning(null);
  assert.equal(tuning.countsPerRow, 4);
});

test('tuning changes the wheel at once', (t) => {
  t.after(() => applyTuning());
  const ipod = createIpod();
  applyTuning({ countsPerRow: 2, volumePerTurn: 48 });
  rotate(ipod, 4);
  assert.equal(current(ipod).selected, 2);
  current(ipod).selected = 0;
  press(ipod, 'select');
  press(ipod, 'play');
  rotate(ipod, 10);
  assert.equal(ipod.volume, 55);
});

test('acceleration grows with speed up to its limit', (t) => {
  t.after(() => applyTuning());
  assert.deepEqual([100, 240, 360, 5000].map(rowsPerStep), [1, 2, 3, 12]);
  applyTuning({ fastMost: 1 });
  assert.equal(rowsPerStep(5000), 1);
});
