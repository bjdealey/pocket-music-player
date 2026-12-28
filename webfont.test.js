import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CHICAGO, measure } from './font.js';
import { CONTROLS } from './tuning.js';
import { webfont } from './webfont.js';

test('the web font has every letter at the width the iPod draws it', () => {
  const view = new DataView(webfont(CHICAGO));
  const tables = {};
  for (let i = 0; i < view.getUint16(4); i++) {
    const entry = 12 + i * 16;
    const name = [0, 1, 2, 3].map((j) => String.fromCharCode(view.getUint8(entry + j))).join('');
    tables[name] = view.getUint32(entry + 8);
    assert.ok(tables[name] + view.getUint32(entry + 12) <= view.byteLength, name);
  }
  const groups = view.getUint32(tables.cmap + 24);
  assert.equal(groups, Object.keys(CHICAGO).length);
  for (let i = 0; i < groups; i++) {
    const [first, , glyph] = [0, 4, 8].map((offset) => view.getUint32(tables.cmap + 28 + i * 12 + offset));
    assert.equal(view.getUint16(tables.hmtx + glyph * 4), CHICAGO[String.fromCodePoint(first)].advance * 100);
  }
});

test('each setting fits one line of the page menu, in letters the font has', () => {
  for (const { label, min, max, step, show } of CONTROLS) {
    for (const value of [min, Number((min + step).toFixed(2)), max]) {
      const text = `${label}  ${show(value)}`;
      assert.ok(measure(text) <= 148, text);
      assert.deepEqual([...text].filter((char) => !CHICAGO[char]), [], text);
    }
  }
});

test('the page menu uses only letters the font has', () => {
  const page = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const menu = page.slice(page.indexOf('<div class="glass">'), page.indexOf('</form>')).replace(/<[^>]*>/g, '');
  assert.deepEqual([...new Set(menu.replace(/\s/g, ''))].filter((char) => !CHICAGO[char]), []);
});
