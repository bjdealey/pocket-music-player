// The checks for the second iPod mini: what differs from the first. Which model a page shows is read when its modules load.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":"mini2","colormini2":"Gold"}' }, configurable: true });
const { NAME } = await import('./brands.js?v=0e409d6ae5');
const { COLOR, COLORS, GENERATIONS, IS_MINI, MODELS } = await import('./generation.js?v=0e409d6ae5');
const { VERSIONS, createIpod, current, press, rowsOf, titleOf } = await import('./ipod.js?v=0e409d6ae5');
const { HEIGHT, WIDTH, draw } = await import('./screen.js?v=0e409d6ae5');
const { BODY } = await import('./view.js?v=0e409d6ae5');

const labels = (ipod) => rowsOf(ipod).map(({ label }) => label);
const open = (ipod, ...path) => {
  while (current(ipod).id !== 'main') press(ipod, 'menu');
  for (const label of path) {
    current(ipod).selected = labels(ipod).indexOf(label);
    assert.ok(current(ipod).selected >= 0, `${label} is not on ${current(ipod).id}: ${labels(ipod)}`);
    press(ipod, 'select');
  }
};

test('it is a mini, with a place and four colors of its own', () => {
  assert.equal(GENERATIONS[MODELS.indexOf('mini2')], 'Mini 2');
  assert.equal(GENERATIONS.length, MODELS.length);
  assert.ok(IS_MINI);
  assert.deepEqual([BODY.width, BODY.height], [50.8, 91.4]);
  assert.deepEqual(COLORS, ['Silver', 'Blue', 'Pink', 'Green']);
  assert.equal(COLOR, 'Silver'); // it was not sold in gold
});

test('its software sets the speed of audiobooks and clicks in the headphones, and gets podcasts last', () => {
  assert.deepEqual(VERSIONS, ['1.3', '1.4.1']);
  for (const version of VERSIONS) {
    const ipod = createIpod(version);
    assert.equal(titleOf(current(ipod)), `${NAME} mini`);
    assert.deepEqual(labels(ipod), ['Music', 'Extras', 'Settings', 'Shuffle Songs', 'Backlight']);
    open(ipod, 'Music');
    assert.equal(labels(ipod).includes('Podcasts'), version === '1.4.1');
    open(ipod, 'Settings');
    assert.ok(labels(ipod).includes('Audiobooks'));
    open(ipod, 'Settings', 'About');
    assert.equal(rowsOf(ipod).find(({ label }) => label === 'Capacity').value, '5.6 GB');
  }
});

test('every row on every screen opens and can be drawn', () => {
  for (const version of VERSIONS) {
    const ipod = createIpod(version);
    const seen = new Set();
    const visit = () => {
      const screen = current(ipod);
      const name = screen.id + (screen.title ?? '');
      if (seen.has(name)) return;
      seen.add(name);
      assert.equal(draw(ipod).length, WIDTH * HEIGHT);
      rowsOf(ipod).forEach((row, i) => {
        if (!row.open) return;
        const { length } = ipod.stack;
        current(ipod).selected = i;
        press(ipod, 'select');
        visit();
        while (ipod.stack.length > length) press(ipod, 'menu');
      });
    };
    visit();
    assert.ok(seen.size > 25, `${seen.size}`);
  }
});
