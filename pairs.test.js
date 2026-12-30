// The checks for one model turning into the other of its pair while the page runs.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":7}' }, configurable: true });
const { COLOR, COLORS, IS_SEVENTH, canTurnInto } = await import('./generation.js?v=422c1ba9dc');
const generation = await import('./generation.js?v=422c1ba9dc');
const { VERSIONS, changeModel, createIpod, current, press, rowsOf } = await import('./ipod.js?v=422c1ba9dc');
const software = await import('./ipod.js?v=422c1ba9dc');

const choose = (ipod, name) => {
  current(ipod).selected = rowsOf(ipod).findIndex(({ label }) => label === name);
  assert.ok(current(ipod).selected >= 0, name);
  press(ipod, 'select');
};
const labels = (ipod) => rowsOf(ipod).map(({ label }) => label);

test('only the models of a pair turn into each other', () => {
  assert.ok(IS_SEVENTH && canTurnInto(6) && !canTurnInto(5) && !canTurnInto('nano3') && !canTurnInto('mini'));
});

test('the seventh turns into the sixth: its software, colors and numbers, with the song and the row as they were', () => {
  assert.deepEqual([COLOR, COLORS.length, VERSIONS[0]], ['Black', 2, '2.0.2']);
  const ipod = createIpod('2.0.4');
  for (const name of ['Music', 'Songs']) choose(ipod, name);
  press(ipod, 'select');
  ipod.queue.seconds = 12;
  ipod.volume = 33;
  ipod.stack.length = 1;
  for (const name of ['Settings', 'Simulator', 'Model', '6th Generation']) choose(ipod, name);
  assert.deepEqual(ipod.simulator.request, { model: '6th Generation' });
  const { queue } = ipod;
  changeModel(ipod, 6, undefined, '1.1');
  assert.equal(rowsOf(ipod)[current(ipod).selected].label, 'Model');
  assert.ok(ipod.queue === queue && queue.seconds === 12 && ipod.volume === 33 && !ipod.booting);
  assert.deepEqual([ipod.version, software.VERSIONS[0], generation.COLOR, generation.IS_SEVENTH, generation.SHOWN], ['1.1', '1.0', 'Silver', false, 6]);
  ipod.stack.length = 1;
  choose(ipod, 'Music');
  assert.ok(!labels(ipod).includes('Search'));

  changeModel(ipod, 7, 'Silver', 'none such'); // and back, to its first version
  assert.deepEqual([ipod.version, generation.COLOR], ['2.0.2', 'Silver']);
  assert.ok(labels(ipod).includes('Search'));
});
