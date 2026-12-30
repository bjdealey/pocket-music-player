// The checks for loading all modules once more for another model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadAfresh } from './afresh.js?v=773474a659';

test('every module of the page gets one new address, and all imports point to those', async (t) => {
  const codes = [];
  const read = [];
  t.mock.method(globalThis, 'fetch', async (name) => {
    read.push(name);
    return new Response(await readFile(new URL(name.split('?')[0], import.meta.url)));
  });
  t.mock.method(URL, 'createObjectURL', (blob) => { codes.push(blob.text()); return `blob:${codes.length}`; });
  globalThis.document = { baseURI: 'http://127.0.0.1:8012/' };
  const page = await readFile(new URL('./index.html', import.meta.url), 'utf8');
  const last = await loadAfresh(page.match(/<script type="module">(.*?)<\/script>/s)[1]); // would never end if two modules imported each other
  const made = await Promise.all(codes);
  assert.equal(last, `blob:${made.length}`);
  assert.equal(new Set(read).size, read.length);
  assert.equal(made.length, read.length + 1);
  assert.ok(read.some((name) => name.startsWith('./generation.js')));
  for (const code of made) assert.doesNotMatch(code, /(from|import|import\() ?'\.\/|import\.meta/);
});

test('a module that does not load is an error', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
  await assert.rejects(loadAfresh("import { a } from './gone.js?v=773474a659';"));
});
