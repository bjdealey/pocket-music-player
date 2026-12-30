import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readLibrary, readPlace, readPlayer, upToDate } from './stored.ts';
import type { LibraryFile, PlaceFile, PlayerFile, Step, StoredSong } from './stored.ts';

/** A file of version 1 as the app writes it. The fixtures are laid out to be read by people. */
const written = (name: string) =>
  JSON.stringify(
    JSON.parse(readFileSync(new URL(`./fixtures/${name}.v1.json`, import.meta.url), 'utf8')),
  );

const libraryText = written('library');
const playerText = written('player');
const placeText = written('place');

const library = JSON.parse(libraryText) as LibraryFile;
const player = JSON.parse(playerText) as PlayerFile;
const place = JSON.parse(placeText) as PlaceFile;
const [song, bare] = library.songs as [StoredSong, StoredSong];
const saved = player.player!;

const files = [
  { name: 'library.json', read: readLibrary, text: libraryText },
  { name: 'player.json', read: readPlayer, text: playerText },
  { name: 'place.json', read: readPlace, text: placeText },
];

const NOT_OK = { ok: false };

const withSong = (changes: object) =>
  JSON.stringify({ ...library, songs: [{ ...song, ...changes }] });
const withSaved = (changes: object) =>
  JSON.stringify({ ...player, player: { ...saved, ...changes } });

/** A value of another type than this one. */
function another(value: unknown): unknown {
  if (typeof value === 'string') return 5;
  if (typeof value === 'number') return '5';
  if (typeof value === 'boolean') return 'true';
  return 5;
}

/** A copy of the value for each value in it, with that one replaced. Clocks are not looked into. */
function withEachWrong(value: unknown, path = ''): [path: string, changed: unknown][] {
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const at = `${path}.${key}`;
    const put = (next: unknown) =>
      Array.isArray(value) ? value.with(Number(key), next) : { ...(value as object), [key]: next };
    const inside = key === 'clocks' ? [] : withEachWrong(child, at);
    return [
      [at, put(another(child))] as [string, unknown],
      ...inside.map(([deeper, next]) => [deeper, put(next)] as [string, unknown]),
    ];
  });
}

/** The object without one of its fields. */
const without = (object: object, field: string) =>
  Object.fromEntries(Object.entries(object).filter(([key]) => key !== field));

describe.each(files)('reading $name', ({ read, text }) => {
  it('reads the file of version 1', () => {
    expect(read(text)).toEqual({ ok: true, value: JSON.parse(text) });
  });

  it('writes what it has read as the same text', () => {
    const found = read(text);
    expect(found.ok && JSON.stringify(found.value)).toBe(text);
  });

  it('writes the fields in the order in which it has read them', () => {
    const turned = JSON.stringify(JSON.parse(text), (_, value: unknown) =>
      typeof value === 'object' && value !== null && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).reverse())
        : value,
    );
    const found = read(turned);
    expect(found.ok && JSON.stringify(found.value)).toBe(turned);
  });

  it('leaves out what it does not know', () => {
    const extra = JSON.stringify({ ...JSON.parse(text), path: '/music/a.mp3' });
    const found = read(extra);
    expect(found.ok && JSON.stringify(found.value)).toBe(text);
  });

  it('is not ok with a text that is cut off anywhere', () => {
    for (let end = 0; end < text.length; end++) {
      expect(read(text.slice(0, end)), text.slice(0, end)).toEqual(NOT_OK);
    }
  });

  it.each([
    ['null', 'null'],
    ['a list', '[]'],
    ['a text', '"library"'],
    ['lists inside lists, a million deep', '['.repeat(1_000_000) + ']'.repeat(1_000_000)],
  ])('is not ok with %s, and does not throw', (_, other) => {
    expect(read(other)).toEqual(NOT_OK);
  });

  it.each([
    ['no version', undefined],
    ['a newer version', 2],
    ['version 0', 0],
    ['a part of a version', 0.5],
    ['a version as text', '1'],
  ])('is not ok with %s', (_, version) => {
    expect(read(JSON.stringify({ ...JSON.parse(text), version }))).toEqual(NOT_OK);
  });

  it('is not ok with a wrong type in any field', () => {
    const wrong = withEachWrong(JSON.parse(text));
    expect(wrong.length).toBeGreaterThan(3);
    for (const [at, changed] of wrong) {
      expect(read(JSON.stringify(changed)), at).toEqual(NOT_OK);
    }
  });

  it('is not ok with a field missing', () => {
    for (const field of Object.keys(JSON.parse(text) as object)) {
      expect(read(JSON.stringify(without(JSON.parse(text), field))), field).toEqual(NOT_OK);
    }
  });
});

describe('readLibrary', () => {
  const required = ['id', 'file', 'name', 'bytes', 'hash', 'addedAt', 'title', 'artist'];
  required.push('albumArtist', 'album', 'seconds');

  it.each(required)('is not ok with a song without %s', (field) => {
    expect(readLibrary(JSON.stringify({ ...library, songs: [without(song, field)] }))).toEqual(
      NOT_OK,
    );
  });

  it.each(['genre', 'composer', 'track', 'disc', 'cover', 'unplayable'])(
    'reads a song without %s',
    (field) => {
      const all = { ...song, unplayable: true };
      const text = JSON.stringify({ ...library, songs: [without(all, field)] });
      expect(readLibrary(text)).toEqual({ ok: true, value: JSON.parse(text) });
    },
  );

  it('reads a library without songs, and one that is still being added to', () => {
    const value = { version: 1, songs: [], adding: true };
    expect(readLibrary(JSON.stringify(value))).toEqual({ ok: true, value });
  });

  it.each(['mp3', 'm4a', 'flac', 'wav'])('reads a .%s file', (end) => {
    expect(readLibrary(withSong({ file: `music/${song.id}.${end}` })).ok).toBe(true);
  });

  it.each([
    ['another ID', `music/${bare.id}.m4a`],
    ['the ID in other letters', `music/${song.id.toUpperCase()}.m4a`],
    ['another kind of file', `music/${song.id}.ogg`],
    ['no kind', `music/${song.id}`],
    ['two kinds', `music/${song.id}.m4a.mp3`],
    ['a way up', `music/../music/${song.id}.m4a`],
    ['a way up in front', `../music/${song.id}.m4a`],
    ['a way up behind', `music/${song.id}.m4a/..`],
    ['only a way up', 'music/../library.json'],
    ['a path from the root', `/music/${song.id}.m4a`],
    ['a file address', `file:///data/music/${song.id}.m4a`],
    ['a web address', `https://example.com/music/${song.id}.m4a`],
    ['another folder', `covers/${song.id}.m4a`],
    ['a new line at the end', `music/${song.id}.m4a\n`],
    ['nothing', ''],
  ])('is not ok with a file that is %s', (_, file) => {
    expect(readLibrary(withSong({ file }))).toEqual(NOT_OK);
  });

  const hash = 'a1'.repeat(32);

  it.each([
    ['a way up', 'covers/../library.json'],
    ['a way up in front', `../covers/${hash}.jpg`],
    ['a way up in the middle', `covers/../covers/${hash}.jpg`],
    ['a path from the root', `/covers/${hash}.jpg`],
    ['a file address', `file:///covers/${hash}.jpg`],
    ['a web address', `https://example.com/covers/${hash}.jpg`],
    ['another kind of picture', `covers/${hash}.png`],
    ['no hash', 'covers/.jpg'],
    ['part of a hash', `covers/${hash.slice(1)}.jpg`],
    ['more than a hash', `covers/${hash}0.jpg`],
    ['a name that is no hash', `covers/${'g'.repeat(64)}.jpg`],
    ['a song', `music/${song.id}.m4a`],
    ['a new line at the end', `covers/${hash}.jpg\n`],
    ['null', null],
  ])('is not ok with a cover that is %s', (_, cover) => {
    expect(readLibrary(withSong({ cover }))).toEqual(NOT_OK);
  });

  it.each(['demo:0', '..', 'a', `${song.id}/..`])('is not ok with the ID %s', (id) => {
    expect(readLibrary(withSong({ id, file: `music/${id}.m4a` }))).toEqual(NOT_OK);
  });

  it.each([
    ['negative bytes', { bytes: -1 }],
    ['a part of a byte', { bytes: 0.5 }],
    ['negative seconds', { seconds: -1 }],
    ['a song that is not unplayable, said so', { unplayable: false }],
  ])('is not ok with %s', (_, changes) => {
    expect(readLibrary(withSong(changes))).toEqual(NOT_OK);
  });

  it('is not ok with a number too large to hold', () => {
    const text = libraryText.replace('"seconds":150.3', '"seconds":1e999');
    expect(text).toContain('1e999');
    expect(readLibrary(text)).toEqual(NOT_OK);
  });

  it('is not ok with one bad song among good ones', () => {
    const songs = [song, { ...bare, file: '../a.mp3' }];
    expect(readLibrary(JSON.stringify({ ...library, songs }))).toEqual(NOT_OK);
  });
});

describe('readPlayer', () => {
  it('reads a player that has saved nothing yet', () => {
    const value = { version: 1, site: null, player: null, feel: false, buttons: true };
    expect(readPlayer(JSON.stringify(value))).toEqual({ ok: true, value });
  });

  it('reads a player without a queue and with the Music rows not set', () => {
    const text = withSaved({ music: null, queue: null });
    expect(readPlayer(text)).toEqual({ ok: true, value: JSON.parse(text) });
  });

  it.each([
    ['a volume above 100', { volume: 101 }],
    ['an ID of another shape', { onTheGo: ['../a'] }],
    ['a rating above 5', { ratings: [[song.id, 6]] }],
    ['a queue with an index past its list', { queue: { ...saved.queue, index: 2 } }],
  ])('is not ok with %s, as in the bridge', (_, changes) => {
    expect(readPlayer(withSaved(changes))).toEqual(NOT_OK);
  });

  it('does not throw for a clock that is too deep to go through', () => {
    const deep = '['.repeat(1_000_000) + ']'.repeat(1_000_000);
    const text = playerText.replace('"clocks":[', `"clocks":[${deep},`);
    expect(text).toContain(deep);
    expect(() => readPlayer(text)).not.toThrow();
  });
});

describe('readPlace', () => {
  it('reads the place in an invented song', () => {
    const value = { ...place, id: 'demo:3' };
    expect(readPlace(JSON.stringify(value))).toEqual({ ok: true, value });
  });

  it.each([
    ['an ID that is a path', { id: `music/${song.id}.mp3` }],
    ['a negative index', { index: -1 }],
    ['negative seconds', { seconds: -1 }],
  ])('is not ok with %s', (_, changes) => {
    expect(readPlace(JSON.stringify({ ...place, ...changes }))).toEqual(NOT_OK);
  });
});

describe('a step from an older version', () => {
  const steps: Step[] = [
    ({ songs, ...rest }) => ({ ...rest, tracks: songs }),
    ({ tracks, ...rest }) => ({ ...rest, list: tracks }),
  ];

  it.each([
    ['1', { version: 1, songs: ['a'] }],
    ['2', { version: 2, tracks: ['a'] }],
    ['the newest', { version: 3, list: ['a'] }],
  ])('brings a file of version %s up to date', (_, file) => {
    expect(upToDate(file, steps)).toEqual({ version: 3, list: ['a'] });
  });

  it('keeps the version where it was', () => {
    const newer = upToDate({ version: 1, songs: [] }, steps);
    expect(Object.keys(newer)).toEqual(['version', 'list']);
  });

  it.each([4, 0, 1.5, undefined, '1'])('throws for version %s', (version) => {
    expect(() => upToDate({ version }, steps)).toThrow();
  });
});
