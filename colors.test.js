// The checks for the colors. Which one a page shows is read when its modules load, so this needs a file of its own.
import test from 'node:test';
import assert from 'node:assert/strict';

const saved = { model: 5, color5: 'Black/Red', color6: 'Black' };
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => JSON.stringify(saved) }, configurable: true });
const { COLOR, COLORS } = await import('./generation.js?v=765aa2e26e');
const { createIpod, current, press, rowsOf } = await import('./ipod.js?v=765aa2e26e');

const choose = (ipod, name) => {
  current(ipod).selected = rowsOf(ipod).findIndex(({ label }) => label === name);
  assert.ok(current(ipod).selected >= 0, name);
  press(ipod, 'select');
};

test('the saved color of this model counts, and Simulator offers the others', () => {
  assert.equal(COLOR, 'Black/Red');
  const ipod = createIpod();
  for (const name of ['Settings', 'Simulator', 'Color']) choose(ipod, name);
  assert.deepEqual(rowsOf(ipod).map(({ label }) => label), ['White', 'Black', 'Black/Red']);
  choose(ipod, 'White');
  assert.deepEqual(ipod.simulator.request, { color: 'White' });
});

test('a color this model was not sold in falls back to its first, and early models have one', async () => {
  Object.assign(saved, { model: 6, color6: 'Black/Red' });
  const sixth = await import('./generation.js?sixth');
  assert.equal(sixth.COLOR, 'Silver');
  saved.model = 1;
  assert.deepEqual((await import('./generation.js?first')).COLORS, ['White']);
  assert.equal(COLORS.length, 3);
});
