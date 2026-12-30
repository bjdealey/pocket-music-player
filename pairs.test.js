// The checks for one model turning into the other of its pair while the page runs.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":7}' }, configurable: true });
const { COLOR, COLORS, IS_SEVENTH, canTurnInto } = await import('./generation.js?v=765aa2e26e');
const generation = await import('./generation.js?v=765aa2e26e');
const { library } = await import('./library.js?v=765aa2e26e');
const { VERSIONS, changeModel, createIpod, current, pathOf, press, rowsOf, takeOver } = await import('./ipod.js?v=765aa2e26e');
const software = await import('./ipod.js?v=765aa2e26e');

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

test('a new iPod takes over from one of another model: the song, what was set, and the menus as far as it has them', () => {
  const old = createIpod();
  for (const name of ['Music', 'Songs']) choose(old, name);
  press(old, 'select');
  Object.assign(old.queue, { seconds: 12, scrubbing: true });
  Object.assign(old, { volume: 33, clicks: 7 });
  old.settings.clicker = 'Off';
  old.settings.unheardOf = 'On';
  old.stack.length = 1;
  for (const name of ['Settings', 'Simulator', 'Model']) choose(old, name);
  const ipod = takeOver(old, ['Settings', 'Simulator', 'Model'], library, '2.0.4');
  assert.deepEqual([ipod.version, ipod.stack.length, rowsOf(ipod)[current(ipod).selected].label], ['2.0.4', 3, 'Model']);
  assert.ok(ipod.queue === old.queue && ipod.queue.seconds === 12 && ipod.queue.playing && !ipod.queue.scrubbing);
  assert.deepEqual([ipod.volume, ipod.clicks, ipod.simulator === old.simulator, ipod.settings.clicker, 'unheardOf' in ipod.settings], [33, 7, true, 'Off', false]);
  assert.deepEqual(pathOf(takeOver(old, ['Settings', 'None such', 'Model'], library)).length, 2);
});
