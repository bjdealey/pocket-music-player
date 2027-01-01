import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { describe, expect, it } from 'vitest';
import { LIMITS, readFromPage, readToPage } from './bridge.ts';
import type { FromPage, NoiseName, ToPage, Tune } from './bridge.ts';
import type { PageLibrary, SongId } from './songs.ts';
import type { SavedPlayer } from './stored.ts';

const OWN = '3f2b8c1a-9d4e-4f6a-8b2c-1a2b3c4d5e6f' as SongId;
const OTHER = '00000000-0000-4000-8000-000000000001' as SongId;
const DEMO = 'demo:0' as SongId;
const BAD_IDS = [
  '',
  'demo:',
  'demo:x',
  'demo:01',
  'demo:-1',
  'Demo:1',
  '../library.json',
  'file:///music/a.mp3',
  `${OWN}.mp3`,
  `{${OWN}}`,
  OWN.slice(1),
  OWN.replace('f', 'g'),
  `${OWN}\n`,
  7,
  null,
];

const long = (length: number) => 'a'.repeat(length + 1);
const many = <T>(length: number, item: T) => Array.from({ length: length + 1 }, () => item);
const entries = <T>(length: number, value: T) =>
  Object.fromEntries(Array.from({ length: length + 1 }, (_, i) => [`key ${i}`, value]));

const tune: Tune = {
  stepSeconds: 0.25,
  steps: 96,
  notes: [{ step: 0, hz: 110, steps: 7, level: 0.3, wave: 'sine' }],
};
const state: SavedPlayer = {
  volume: 42.5,
  volumeLimit: 100,
  brightness: 80,
  model: 'nano4',
  version: '1.0',
  settings: { shuffle: 'Off', repeat: 'All' },
  onTheGo: [OWN, OWN],
  savedLists: [
    { name: 'New Playlist 1', songs: [OWN] },
    { name: 'Low Tide - Harbour Street', songs: [DEMO], seed: DEMO },
  ],
  ratings: [[OWN, 5]],
  clocks: [{ city: 'Oslo', hours: 1 }],
  main: ['music', 'extras'],
  music: ['playlists'],
  queue: { source: [OWN, OTHER], list: [OTHER, OWN], index: 1 },
};
const library: PageLibrary = {
  own: true,
  songs: [
    {
      id: OWN,
      title: 'Low Tide',
      artist: 'Harbour Street',
      mainArtist: 'Harbour Street',
      album: 'Paper Lanterns',
      genre: 'Alternative',
      composer: 'M. Okafor',
      seconds: 150.3,
      hasCover: true,
    },
    {
      id: OTHER,
      title: '</script>',
      artist: 'Unknown Artist',
      mainArtist: 'Unknown Artist',
      album: 'Unknown Album',
      seconds: 0,
      hasCover: false,
    },
  ],
  recent: [OTHER, OWN],
  available: '12.3 GB',
};

type Good<M extends { type: string }> = { [T in M['type']]: Extract<M, { type: T }> };
type Bad<M extends { type: string }> = { [T in M['type']]: [why: string, message: unknown][] };

const fromPage: Good<FromPage> = {
  ready: { type: 'ready' },
  failed: { type: 'failed', reason: 'graphics' },
  play: {
    type: 'play',
    seq: 1,
    source: [OWN, OTHER],
    list: [OTHER, OWN],
    index: 1,
    seconds: 12.5,
    playing: true,
    repeat: 'all',
  },
  move: {
    type: 'move',
    seq: 2,
    index: 0,
    id: OWN,
    seconds: 0,
    playing: false,
    repeat: 'one',
  },
  stop: { type: 'stop', seq: 3 },
  loudness: { type: 'loudness', value: 0.25 },
  sleep: { type: 'sleep', at: 1_800_000_000_000 },
  noise: { type: 'noise', name: 'menuDown', heard: false, felt: true },
  noises: { type: 'noises', model: '1', wavs: { click: 'UklGRg==', nextUp: 'UklGRiQA' } },
  invented: {
    type: 'invented',
    songs: [
      { id: DEMO, title: 'Low Tide', artist: 'A', album: 'Paper Lanterns', seconds: 150, tune },
    ],
    covers: { 'Paper Lanterns': '/9j/4AAQ' },
  },
  cover: { type: 'cover', id: OWN, ask: 4 },
  said: { type: 'said', text: 'Music, 1 of 5' },
  size: { type: 'size', full: true },
  save: { type: 'save', site: '{"model":"nano4"}', state },
  yourMusic: { type: 'yourMusic' },
  copy: { type: 'copy', text: '{\n  "fastFrom": 4\n}' },
  atHome: { type: 'atHome' },
  drawingStopped: { type: 'drawingStopped' },
  firstDrawing: { type: 'firstDrawing', done: true },
};

const { play, move, noise, noises, invented, save } = fromPage;
const [song] = invented.songs;
const note = tune.notes[0];
const withTune = (changes: object) => ({
  ...invented,
  songs: [{ ...song, tune: { ...tune, ...changes } }],
});
const withState = (changes: object) => ({ ...save, state: { ...state, ...changes } });

const badFromPage: Bad<FromPage> = {
  ready: [['an unknown type', { type: 'Ready' }]],
  failed: [
    ['an unknown reason', { type: 'failed', reason: 'network' }],
    ['text of its own', { type: 'failed', reason: 'script: file:///a.mp3' }],
  ],
  play: [
    ['an ID of another shape in source', { ...play, source: ['1'] }],
    ['an ID of another shape in list', { ...play, list: [OWN, '/music/a.mp3'] }],
    ['an index past the list', { ...play, index: 2 }],
    ['a negative index', { ...play, index: -1 }],
    ['a part of an index', { ...play, index: 0.5 }],
    ['an empty list', { ...play, list: [], index: 0 }],
    ['negative seconds', { ...play, seconds: -1 }],
    ['an unknown repeat', { ...play, repeat: 'two' }],
    ['text for a boolean', { ...play, playing: 'true' }],
    ['too long a source', { ...play, source: many(LIMITS.songs, DEMO) }],
    ['too long a list', { ...play, list: many(LIMITS.songs, DEMO) }],
  ],
  move: [
    ['an ID of another shape', { ...move, id: 'demo' }],
    ['a negative seq', { ...move, seq: -1 }],
    ['a part of a seq', { ...move, seq: 1.5 }],
    ['a seq that loses digits', { ...move, seq: 2 ** 53 }],
  ],
  stop: [['text for a number', { type: 'stop', seq: '3' }]],
  loudness: [
    ['above 1', { type: 'loudness', value: 1.01 }],
    ['below 0', { type: 'loudness', value: -0.1 }],
  ],
  sleep: [
    ['a time before 1970', { type: 'sleep', at: -1 }],
    ['text for a time', { type: 'sleep', at: 'Off' }],
  ],
  noise: [
    ['a noise that is not in the list', { ...noise, name: 'menu' }],
    ['another', { ...noise, name: 'holdDown' }],
  ],
  noises: [
    ['a noise that is not in the list', { ...noises, wavs: { bang: 'UklGRg==' } }],
    ['a name every object has', { ...noises, wavs: { toString: 'UklGRg==' } }],
    ['text where base64 belongs', { ...noises, wavs: { click: 'a noise!' } }],
    ['base64 of a wrong length', { ...noises, wavs: { click: 'UklGR' } }],
    ['an address', { ...noises, wavs: { click: 'data:audio/wav;base64,UklGRg==' } }],
    ['an empty sound', { ...noises, wavs: { click: '' } }],
    ['too long a sound', { ...noises, wavs: { click: 'A'.repeat(LIMITS.wav + 4) } }],
    ['a number for a model', { ...noises, model: 1 }],
    ['too long a model', { ...noises, model: long(LIMITS.word) }],
    ['a list for the sounds', { ...noises, wavs: ['UklGRg=='] }],
  ],
  invented: [
    ['an ID of another shape', { ...invented, songs: [{ ...song, id: 'demo:' }] }],
    ['text where base64 belongs', { ...invented, covers: { 'Paper Lanterns': 'a cover' } }],
    ['too long a cover', { ...invented, covers: { a: 'A'.repeat(LIMITS.cover + 4) } }],
    ['too many covers', { ...invented, covers: entries(LIMITS.invented, '/9j/') }],
    ['too many songs', { ...invented, songs: many(LIMITS.invented, song) }],
    ['too long a title', { ...invented, songs: [{ ...song, title: long(LIMITS.name) }] }],
    ['too long a song', { ...invented, songs: [{ ...song, seconds: 601 }] }],
    ['a step of no time', withTune({ stepSeconds: 0 })],
    ['too long a step', withTune({ stepSeconds: 2 })],
    ['too many steps', withTune({ steps: 385 })],
    ['too many notes', withTune({ notes: many(LIMITS.notes, note) })],
    ['a note after the last step', withTune({ notes: [{ ...note, step: 96 }] })],
    ['a note of no steps', withTune({ notes: [{ ...note, steps: 0 }] })],
    ['a note with no pitch', withTune({ notes: [{ ...note, hz: 0 }] })],
    ['a note too loud', withTune({ notes: [{ ...note, level: 2 }] })],
    ['another wave', withTune({ notes: [{ ...note, wave: 'square' }] })],
    ['a note without a step', withTune({ notes: [{ ...note, step: undefined }] })],
    ['a song without a tune', { ...invented, songs: [{ ...song, tune: undefined }] }],
  ],
  cover: [
    ['an ID of another shape', { ...fromPage.cover, id: 'covers/a.jpg' }],
    ['a part of an ask', { ...fromPage.cover, ask: 0.5 }],
  ],
  said: [
    ['too long a text', { type: 'said', text: long(LIMITS.said) }],
    ['a number', { type: 'said', text: 5 }],
  ],
  size: [['a number for a boolean', { type: 'size', full: 1 }]],
  save: [
    ['too long site settings', { ...save, site: long(LIMITS.site) }],
    ['settings that are not text', { ...save, site: { model: 'nano4' } }],
    ['a volume above 100', withState({ volume: 101 })],
    ['a setting that is not text', withState({ settings: { shuffle: true } })],
    ['too many settings', withState({ settings: entries(LIMITS.rows, 'Off') })],
    ['an ID of another shape on On-The-Go', withState({ onTheGo: ['a'] })],
    ['too long an On-The-Go', withState({ onTheGo: many(LIMITS.songs, DEMO) })],
    ['a playlist without songs', withState({ savedLists: [{ name: 'a' }] })],
    [
      'too long a playlist name',
      withState({ savedLists: [{ name: long(LIMITS.listName), songs: [] }] }),
    ],
    [
      'a seed of another shape',
      withState({ savedLists: [{ name: 'a', songs: [], seed: 'demo:x' }] }),
    ],
    ['too many playlists', withState({ savedLists: many(LIMITS.lists, { name: 'a', songs: [] }) })],
    ['a rating above 5', withState({ ratings: [[OWN, 6]] })],
    ['a rating without stars', withState({ ratings: [[OWN]] })],
    ['a rating of an ID of another shape', withState({ ratings: [['a', 1]] })],
    ['too many clocks', withState({ clocks: many(LIMITS.clocks, {}) })],
    ['too many rows', withState({ main: many(LIMITS.rows, 'music') })],
    ['a row that is not text', withState({ music: [1] })],
    ['a queue without its list', withState({ queue: { source: [], index: 0 } })],
    ['a queue with an index past its list', withState({ queue: { ...state.queue, index: 2 } })],
  ],
  yourMusic: [['an unknown type', { type: 'yourmusic' }]],
  copy: [
    ['more than 2,000 characters', { type: 'copy', text: long(2_000) }],
    ['no text', { type: 'copy', text: null }],
  ],
  atHome: [['an unknown type', { type: 'home' }]],
  drawingStopped: [['an unknown type', { type: 'stopped' }]],
  firstDrawing: [
    ['text for a boolean', { type: 'firstDrawing', done: 'yes' }],
    ['no word of begun or done', { type: 'firstDrawing' }],
  ],
};

const toPage: Good<ToPage> = {
  status: {
    type: 'status',
    seq: 2,
    index: 0,
    id: OWN,
    seconds: 3.5,
    duration: 150,
    playing: true,
  },
  ended: { type: 'ended', seq: 2 },
  active: { type: 'active', active: false },
  library: { type: 'library', library },
  cover: { type: 'cover', ask: 4, data: 'data:image/jpeg;base64,/9j/4AAQ' },
  press: { type: 'press', button: 'select', down: true },
  turn: { type: 'turn', rows: -1 },
  volume: { type: 'volume', steps: 1 },
  motion: { type: 'motion', alpha: 0.1, beta: -1.5, gamma: 3, at: 1_800_000_000_000 },
  battery: { type: 'battery', level: 0.8, charging: true },
  drawing: { type: 'drawing', on: false },
};

const [first] = library.songs;
const withLibrary = (changes: object) => ({
  type: 'library',
  library: { ...library, ...changes },
});

const badToPage: Bad<ToPage> = {
  status: [
    ['an ID of another shape', { ...toPage.status, id: 'song 1' }],
    ['negative seconds', { ...toPage.status, seconds: -1 }],
    ['a negative duration', { ...toPage.status, duration: -1 }],
  ],
  ended: [['no seq', { type: 'ended' }]],
  active: [['text for a boolean', { type: 'active', active: 'no' }]],
  library: [
    ['an ID of another shape', withLibrary({ songs: [{ ...first, id: 'a' }] })],
    ['an ID of another shape in recent', withLibrary({ recent: ['a'] })],
    ['a song without a title', withLibrary({ songs: [{ ...first, title: undefined }] })],
    ['a genre that is not text', withLibrary({ songs: [{ ...first, genre: null }] })],
    ['too long a title', withLibrary({ songs: [{ ...first, title: long(LIMITS.name) }] })],
    ['too long a composer', withLibrary({ songs: [{ ...first, composer: long(LIMITS.name) }] })],
    ['too many songs', withLibrary({ songs: many(LIMITS.songs, first) })],
    ['too long a free space', withLibrary({ available: long(LIMITS.word) })],
    ['songs with a hole', withLibrary({ songs: new Array(1) })],
  ],
  cover: [
    ['a web address', { ...toPage.cover, data: 'https://example.com/a.jpg' }],
    ['a file address', { ...toPage.cover, data: 'file:///covers/a.jpg' }],
    ['a data address that is no picture', { ...toPage.cover, data: 'data:text/html;base64,PGI+' }],
    ['text where base64 belongs', { ...toPage.cover, data: 'data:image/jpeg;base64,<svg>' }],
    [
      'too long a picture',
      { ...toPage.cover, data: `data:image/jpeg;base64,${'A'.repeat(LIMITS.cover)}` },
    ],
  ],
  press: [
    ['an unknown button', { ...toPage.press, button: 'hold' }],
    ['a number for Back', { ...toPage.press, back: 1 }],
    ['no direction', { type: 'press', button: 'menu' }],
  ],
  turn: [
    ['a part of a row', { type: 'turn', rows: 0.5 }],
    ['too many rows', { type: 'turn', rows: LIMITS.turn + 1 }],
  ],
  volume: [['too many steps', { type: 'volume', steps: -LIMITS.turn - 1 }]],
  motion: [['text for an angle', { ...toPage.motion, alpha: '0' }]],
  battery: [
    ['a level that is not known', { ...toPage.battery, level: -1 }],
    ['a level above 1', { ...toPage.battery, level: 80 }],
  ],
  drawing: [
    ['text for a boolean', { type: 'drawing', on: 'no' }],
    ['no word of on or off', { type: 'drawing' }],
  ],
};

const sent = (message: object) => JSON.stringify({ v: 1, ...message });

/** A copy of the message for each number in it, with that number replaced. Clocks are not looked into. */
function withEachNumber(value: unknown, put: unknown): unknown[] {
  if (typeof value === 'number') return [put];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value)
    .filter(([key]) => key !== 'clocks')
    .flatMap(([key, child]) =>
      withEachNumber(child, put).map((changed) =>
        Array.isArray(value)
          ? value.with(Number(key), changed)
          : { ...(value as object), [key]: changed },
      ),
    );
}

/** JSON has no NaN or Infinity: a page can only send `NaN`, which is not JSON, or a number too large. */
const sentWithNumber = (message: object, literal: 'NaN' | '1e999' | '-1e999') =>
  withEachNumber(message, '<number>').map((changed) =>
    sent(changed as object).replace('"<number>"', literal),
  );

describe('readFromPage', () => {
  it.each(Object.entries(fromPage))('reads %s', (_, message) => {
    expect(readFromPage(sent(message))).toEqual(message);
  });

  it.each(Object.entries(badFromPage))('drops a bad %s', (_, cases) => {
    expect(cases.length).toBeGreaterThan(0);
    for (const [why, message] of cases) {
      expect(readFromPage(sent(message as object)), why).toBeNull();
    }
  });

  it.each(Object.entries(fromPage))('drops %s with a field missing', (_, message) => {
    for (const key of ['v', ...Object.keys(message)]) {
      const rest = Object.fromEntries(
        Object.entries({ v: 1, ...message }).filter(([name]) => name !== key),
      );
      expect(readFromPage(JSON.stringify(rest)), key).toBeNull();
    }
  });

  it.each(Object.entries(fromPage))('drops %s with NaN or Infinity', (_, message) => {
    for (const literal of ['NaN', '1e999', '-1e999'] as const) {
      for (const text of sentWithNumber(message, literal)) {
        expect(text).toContain(literal);
        expect(readFromPage(text), text).toBeNull();
      }
    }
  });

  it.each([
    ['nothing', ''],
    ['cut-off JSON', '{"v":1,"type":"ready"'],
    ['not an object', '"ready"'],
    ['null', 'null'],
    ['a list', '[{"v":1,"type":"ready"}]'],
    ['an unknown type', '{"v":1,"type":"explode"}'],
    ['a type every object has', '{"v":1,"type":"constructor"}'],
    ['the prototype as type', '{"v":1,"type":"__proto__"}'],
    ['a type that is not text', '{"v":1,"type":["ready"]}'],
    ['a later version', '{"v":2,"type":"ready"}'],
    ['a version as text', '{"v":"1","type":"ready"}'],
    ['a message of the app', sent(toPage.ended)],
  ])('drops %s', (_, text) => {
    expect(readFromPage(text)).toBeNull();
  });

  it('gives a message without what it does not know', () => {
    const extra = { ...play, path: '/music/a.mp3' };
    expect(readFromPage(sent(extra))).toEqual(play);
  });

  it('reads a timer that is off, a player without a queue and a rows list that is not set', () => {
    expect(readFromPage(sent({ type: 'sleep', at: null }))).toEqual({ type: 'sleep', at: null });
    const bare = withState({ music: null, queue: null, savedLists: [], clocks: [] });
    expect(readFromPage(sent(bare))).toEqual(bare);
  });

  it('keeps an album that is named like the prototype, as an album', () => {
    const text = sent(invented).replace('"Paper Lanterns":', '"__proto__":');
    const read = readFromPage(text);
    if (read?.type !== 'invented') throw new Error('not read');
    expect(Object.getPrototypeOf(read.covers)).toBe(Object.prototype);
    expect(Object.keys(read.covers)).toEqual(['__proto__']);
  });

  it('takes texts and lists up to their limits', () => {
    const copy = { type: 'copy', text: 'a'.repeat(2_000) };
    expect(readFromPage(sent(copy))).toEqual(copy);
    const all = { ...play, source: [], list: Array(LIMITS.songs).fill(OWN), index: 0 };
    expect(readFromPage(sent(all))).toEqual(all);
  });

  it('drops a message that is longer than any can be', () => {
    const text = sent({ type: 'ready' }) + ' '.repeat(LIMITS.message);
    expect(readFromPage(text)).toBeNull();
  });

  it('takes every noise of the 15 models in noises.js, by the same names', async () => {
    const address = new URL('../../../noises.js', import.meta.url).href;
    const { noisesOf } = (await import(address)) as {
      noisesOf: (model: number | string) => Record<string, unknown>;
    };
    const models = [1, 2, 3, 4, 5, 6, 7, 'photo', 'mini', 'mini2'];
    models.push('nano', 'nano2', 'nano3', 'nano4', 'nano5');
    for (const model of models) {
      for (const name of Object.keys(noisesOf(model))) {
        const message = { ...noise, name: name as NoiseName };
        expect(readFromPage(sent(message)), name).toEqual(message);
      }
    }
  });
});

describe('readToPage', () => {
  const given = (message: object): unknown => ({ v: 1, ...message });

  it.each(Object.entries(toPage))('reads %s', (_, message) => {
    expect(readToPage(given(message))).toEqual(message);
  });

  it.each(Object.entries(badToPage))('drops a bad %s', (_, cases) => {
    expect(cases.length).toBeGreaterThan(0);
    for (const [why, message] of cases) {
      expect(readToPage(given(message as object)), why).toBeNull();
    }
  });

  it.each(Object.entries(toPage))('drops %s with a field missing', (_, message) => {
    for (const key of ['v', ...Object.keys(message)]) {
      const rest = Object.fromEntries(
        Object.entries({ v: 1, ...message }).filter(([name]) => name !== key),
      );
      expect(readToPage(rest), key).toBeNull();
    }
  });

  it.each(Object.entries(toPage))('drops %s with NaN or Infinity', (_, message) => {
    for (const number of [NaN, Infinity, -Infinity]) {
      for (const changed of withEachNumber(message, number)) {
        expect(readToPage(given(changed as object))).toBeNull();
      }
    }
  });

  it('reads a press that says it is Android’s Back', () => {
    const message = { ...toPage.press, back: true };
    expect(readToPage(given(message))).toEqual(message);
  });

  it('reads a cover that is not there, and a PNG', () => {
    for (const data of [null, 'data:image/png;base64,iVBORw0KGgo=']) {
      const message = { type: 'cover', ask: 1, data };
      expect(readToPage(given(message))).toEqual(message);
    }
  });

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['text', sent(toPage.ended)],
    ['a list', [given(toPage.ended)]],
    ['an unknown type', given({ type: 'explode' })],
    ['a later version', { v: 2, type: 'ended', seq: 1 }],
    ['a message of the page', given(fromPage.ready)],
  ])('drops %s', (_, value) => {
    expect(readToPage(value)).toBeNull();
  });

  it('never throws', () => {
    const trap = {
      v: 1,
      get type(): string {
        throw new Error('trap');
      },
    };
    expect(readToPage(trap)).toBeNull();
  });
});

describe('a song ID', () => {
  const both = (id: unknown) => [
    readFromPage(sent({ ...fromPage.move, id })),
    readToPage({ v: 1, ...toPage.status, id }),
  ];

  it.each([OWN, OWN.toUpperCase(), 'demo:0', 'demo:22'])('can be %s', (id) => {
    for (const read of both(id)) expect(read).toMatchObject({ id });
  });

  it.each(BAD_IDS)('cannot be %j', (id) => {
    expect(both(id)).toEqual([null, null]);
  });
});

describe('bridge.ts in the page', () => {
  const source = readFileSync(new URL('./bridge.ts', import.meta.url), 'utf8');
  const script = stripTypeScriptTypes(source);

  it('imports nothing once its types are stripped', () => {
    expect(script).not.toMatch(/^\s*import\b|\bimport\(|\brequire\(/m);
  });

  it('runs as it is', async () => {
    const address = `data:text/javascript;base64,${Buffer.from(script).toString('base64')}`;
    const page = (await import(address)) as typeof import('./bridge.ts');
    expect(page.readToPage({ v: 1, ...toPage.status })).toEqual(toPage.status);
    expect(page.readFromPage(sent(fromPage.save))).toEqual(fromPage.save);
  });
});
