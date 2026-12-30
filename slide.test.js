import test from 'node:test';
import assert from 'node:assert/strict';
import { VERSIONS, buttonDown, buttonUp, createIpod, current, setCable, tick } from './ipod.js?v=765aa2e26e';
import { WIDTH, draw } from './screen.js?v=765aa2e26e';

const push = (ipod, button) => { buttonDown(ipod, button); buttonUp(ipod, button); };
const animated = (version) => Object.assign(createIpod(version), { animated: true });
const RULE = 17; // the first row under the title
const column = (picture, x) => Array.from({ length: picture.length / WIDTH - RULE }, (_, y) => picture[(y + RULE) * WIDTH + x]).join('');
const title = (picture) => picture.slice(0, RULE * WIDTH);

test('a page slides in at the heels of the old one, under a title that has changed already', () => {
  const ipod = animated();
  const old = draw(ipod);
  push(ipod, 'select');
  const settled = draw({ ...ipod, slide: null });
  const first = draw(ipod);
  assert.deepEqual(title(first), title(settled));
  assert.deepEqual(first.slice(RULE * WIDTH), old.slice(RULE * WIDTH));
  tick(ipod, 0.16);
  const between = draw(ipod);
  assert.equal(column(between, 0), column(old, 120)); // three quarters of the way in half the time, because it slows down
  assert.equal(column(between, 39), column(old, WIDTH - 1));
  for (const x of [0, 20, 90]) assert.equal(column(between, 40 + x), column(settled, x));
  tick(ipod, 0.3);
  assert.equal(ipod.slide, null);
  assert.deepEqual(draw(ipod), settled);

  push(ipod, 'menu');
  tick(ipod, 0.05);
  assert.equal(column(draw(ipod), 60), column(settled, 14)); // the other way, out to the right
});

test('a press on the way counts at once, and nothing slides when nothing opens, without motion, or behind a message', () => {
  const ipod = animated(VERSIONS.at(-1));
  push(ipod, 'select');
  push(ipod, 'menu');
  assert.equal(current(ipod).id, 'main');
  assert.equal(ipod.slide.from.slide, null); // or each would keep the one before it
  tick(ipod, 1);
  push(ipod, 'menu');
  assert.equal(ipod.slide, null);
  push(ipod, 'select');
  setCable(ipod, true);
  assert.deepEqual(draw(ipod), draw({ ...ipod, slide: null }));

  const still = createIpod();
  push(still, 'select');
  assert.equal(still.slide, null);
});
