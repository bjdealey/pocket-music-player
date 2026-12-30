// The checks for what each color is made of, and for changing it while the page runs.
import test from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => '{"model":"nano2"}' }, configurable: true });
const { COLORS, setColor } = await import('./generation.js?v=773474a659');
const { mixed, paint } = await import('./paint.js?v=773474a659');
const { SPREAD } = await import('./light.js?v=773474a659');
const { CAP, fittingTints } = await import('./ports3.js?v=773474a659');
const { buildParts } = await import('./model.js?v=773474a659');
const { createIpod, current, press, rowsOf } = await import('./ipod.js?v=773474a659');

test('each color has paint of its own, all of it numbers in the same places', () => {
  const fronts = COLORS.map((name) => {
    setColor(name);
    const now = paint();
    assert.ok(Object.values(now).flat().every(Number.isFinite), name);
    assert.equal(now.black[0], Number(name === 'Black'));
    return String(now.frontColor);
  });
  assert.equal(new Set(fronts).size, COLORS.length);
});

test('one color turns into another in steps', () => {
  const [silver, black] = ['Silver', 'Black'].map((name) => { setColor(name); return paint(); });
  assert.deepEqual(mixed(silver, black, 0), silver);
  assert.deepEqual(mixed(silver, black, 0.5).black, [0.5]);
  mixed(silver, black, 1).frontColor.forEach((part, i) => assert.ok(Math.abs(part - black.frontColor[i]) < 1e-9));
});

test('the parts hold only tints that the shader can look up', () => {
  const places = buildParts().flatMap(({ vertices }) => Array.from(vertices).filter((value, i) => i % 10 === 6 && value < 0));
  assert.ok(places.includes(CAP[0]));
  assert.ok(places.every((place) => Number.isInteger(place) && -place * 4 <= fittingTints().length));
});

test('the shader has the light of both the colored and the black fronts', () => {
  for (const name of ['acrossPlain', 'acrossBlack', 'downPlain', 'downBlack']) assert.ok(SPREAD.includes(`float ${name}(`), name);
});

test('About and the menu follow the color', () => {
  setColor('Silver');
  const ipod = createIpod();
  const choose = (name) => { current(ipod).selected = rowsOf(ipod).findIndex(({ label }) => label === name); press(ipod, 'select'); };
  const capacity = () => rowsOf(ipod).find(({ label }) => label === 'Capacity').value;
  for (const name of ['Settings', 'About']) choose(name);
  assert.equal(capacity(), '3.7 GB');
  setColor('Black');
  assert.equal(capacity(), '7.4 GB');
});
