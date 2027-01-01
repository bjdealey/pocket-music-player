import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { FromApp, PageSong, SongId } from '@pocket-music-player/shared';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Platform } from 'react-native';
import { drawsLightly, withData } from './boot';

const mockFromModule = jest.fn<(asset: unknown) => unknown>();
jest.mock('expo-asset', () => ({
  Asset: { fromModule: (asset: unknown) => mockFromModule(asset) },
}));
jest.mock('../../assets/player.html', () => 'the player page');

/** The page as Jest's globalSetup has just built it. */
const built = readFileSync(join(__dirname, '..', '..', 'assets', 'player.html'), 'utf8');

describe('readPage', () => {
  const download = jest.fn<() => Promise<{ localUri: string }>>();

  beforeEach(() => {
    jest.clearAllMocks();
    mockFromModule.mockReturnValue({ downloadAsync: download });
  });

  /** readPage as at a start of the app, with `text` in the file that the asset is copied to. */
  function atStart(text: string) {
    let files!: typeof import('expo-file-system');
    let boot!: typeof import('./boot');
    jest.isolateModules(() => {
      files = jest.requireActual('expo-file-system');
      boot = jest.requireActual('./boot');
    });
    const file = new files.File(files.Paths.cache, 'ExponentAsset-player.html');
    file.write(text);
    download.mockResolvedValue({ localUri: file.uri });
    return { readPage: boot.readPage, file };
  }

  test('gives the text of the page that the app has as an asset', async () => {
    const { readPage } = atStart(built);
    expect(await readPage()).toBe(built);
    expect(mockFromModule).toHaveBeenCalledWith('the player page');
  });

  test('reads it once, also for two that ask at the same time', async () => {
    const { readPage, file } = atStart('<p>first</p>');
    expect(await Promise.all([readPage(), readPage()])).toEqual(['<p>first</p>', '<p>first</p>']);
    file.write('<p>second</p>');
    expect(await readPage()).toBe('<p>first</p>');
    expect(download).toHaveBeenCalledTimes(1);
  });

  test('reads it again after a read that failed', async () => {
    const { readPage } = atStart('<p>page</p>');
    download.mockRejectedValueOnce(new Error('no room'));
    await expect(readPage()).rejects.toThrow('no room');
    expect(await readPage()).toBe('<p>page</p>');
    expect(download).toHaveBeenCalledTimes(2);
  });
});

describe('withData', () => {
  const NAMES = [
    '</script><script>x()</script>',
    '</SCRIPT >',
    '<!--',
    '<!--<script>',
    '$&',
    "$$ $` $' $1",
    'line\u2028separator',
    'paragraph\u2029separator',
  ];

  const songs: PageSong[] = NAMES.map((name, n) => ({
    id: `song-${n}` as SongId,
    title: name,
    artist: name,
    mainArtist: name,
    album: name,
    seconds: 200,
    hasCover: false,
  }));

  const fromApp: FromApp = {
    library: { own: true, songs, recent: songs.map(({ id }) => id), available: '12.3 GB' },
    site: NAMES.join(''),
    saved: null,
    place: null,
    now: null,
  };

  const OPENING = '<script type="application/json" id="from-app">';

  /** What is in the block of the data, which a browser ends at the first closing tag. */
  const blockOf = (page: string) => {
    const found = /<script type="application\/json" id="from-app">(.*?)<\/script[\s/>]/is.exec(
      page,
    );
    return found?.[1] ?? '';
  };
  const tags = (page: string) => (page.match(/<\/?script/gi) ?? []).length;

  test('puts the block before every other script, and changes nothing else', () => {
    const page = withData(built, fromApp);
    const at = page.indexOf(OPENING);
    expect(at).toBeGreaterThan(0);
    expect(page.search(/<script/i)).toBe(at);
    const end = page.indexOf('</script>', at) + '</script>\n'.length;
    expect(page.slice(0, at) + page.slice(end)).toBe(built);
  });

  test('gives back every name as it was', () => {
    expect(JSON.parse(blockOf(withData(built, fromApp)))).toEqual(fromApp);
  });

  test('adds no script tag but those of its own block', () => {
    expect(tags(withData(built, fromApp))).toBe(tags(built) + 2);
  });

  test('has no <, U+2028 or U+2029 in the block', () => {
    const block = blockOf(withData(built, fromApp));
    expect(block).toContain('\\u003c');
    expect(block).toContain('\\u2028');
    expect(block).toContain('\\u2029');
    expect(block).not.toMatch(/[<\u2028\u2029]/);
  });

  test("leaves the policy's hashes fitting the page's inline scripts", () => {
    const page = withData(built, fromApp);
    // What a browser would run: a script with no type, or a module.
    const inline = [...page.matchAll(/<script([^>]*)>(.*?)<\/script>/gs)].filter(
      ([, attributes = '']) => ['', 'type="module"'].includes(attributes.trim()),
    );
    expect(inline).toHaveLength(2);
    const [, policy = ''] = /script-src blob: ([^;"]*)/.exec(page) ?? [];
    expect(policy.split(' ')).toEqual(
      inline.map(
        ([, , code = '']) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`,
      ),
    );
  });
});

describe('the page that a build draws', () => {
  const environment = process.env.EXPO_PUBLIC_ENVIRONMENT;

  afterEach(() => {
    jest.restoreAllMocks();
    if (environment === undefined) delete process.env.EXPO_PUBLIC_ENVIRONMENT;
    else process.env.EXPO_PUBLIC_ENVIRONMENT = environment;
  });

  /** What Android's emulator on GitHub draws, without a graphics chip, and what it draws instead. */
  const LIGHTER = [
    ["getContext('webgl', { antialias: true })", "getContext('webgl', { antialias: false })"],
    ['Math.round(size * devicePixelRatio * finer)', 'Math.round(size)'],
    // The shadows and the reflected room, which the shader spends most on.
    [
      'float sunlight(vec2 spot, float z, float low) {',
      'float sunlight(vec2 spot, float z, float low) { return 1.;',
    ],
    ['float portLight(vec2 p, float z) {', 'float portLight(vec2 p, float z) { return 1.;'],
    ['float printShadow() {', 'float printShadow() { return 0.;'],
    ['vec3 seen(vec3 r, float level) {', 'vec3 seen(vec3 r, float level) { return vec3(.8);'],
    // The clear layer over the front needs a second shader made, for its blending.
    [
      'if (isPlug && (!pose[name] || wider[0])) continue;',
      "if (kind === 'clear' || (isPlug && (!pose[name] || wider[0]))) continue;",
    ],
    // The room's six pictures, an eighth as wide and as high, and not blurred.
    ['{ width: SIZE, height: SIZE }', '{ width: SIZE / 8, height: SIZE / 8 }'],
    ["c.filter = 'blur(2px)';", 'c.scale(1 / 8, 1 / 8);'],
  ] as const;

  /** A preview build of either system has the page say when the model's first drawing is done. */
  const TELLS = ['const TELLS_OF_DRAWING = false;', 'const TELLS_OF_DRAWING = true;'] as const;
  const withChanges = (changes: readonly (readonly [string, string])[]) =>
    changes.reduce((page, [from, to]) => page.replace(from, () => to), built);

  // A song may be named as the code is: the data is no place to change.
  const site = LIGHTER.map(([full]) => full).join(' ');
  const fromApp: FromApp = {
    library: { own: false, songs: [], recent: [], available: '' },
    site,
    saved: null,
    place: null,
    now: null,
  };

  function pageOf(os: 'android' | 'ios', name: string | undefined) {
    jest.replaceProperty(Platform, 'OS', os);
    if (name === undefined) delete process.env.EXPO_PUBLIC_ENVIRONMENT;
    else process.env.EXPO_PUBLIC_ENVIRONMENT = name;
    return withData(built, fromApp);
  }

  /** The page without the block of the app's data, and the block. */
  function apart(page: string) {
    const [block = ''] =
      /<script type="application\/json" id="from-app">.*?<\/script>\n/s.exec(page) ?? [];
    return { block, rest: page.replace(block, () => '') };
  }

  test.each([
    ['a production build on Android', 'android', 'production'],
    ['a build that names no environment, on Android', 'android', undefined],
    ['a production build on iOS', 'ios', 'production'],
  ] as const)('is the page as it was built, in %s', (_, os, name) => {
    expect(apart(pageOf(os, name)).rest).toBe(built);
  });

  test('is built saying nothing of its drawing, as production has it', () => {
    expect(built.split(TELLS[0])).toHaveLength(2);
    expect(built).not.toContain(TELLS[1]);
  });

  test('differs in a preview build on iOS only in that it says when the model is drawn', () => {
    expect(apart(pageOf('ios', 'preview')).rest).toBe(withChanges([TELLS]));
  });

  test.each([
    ['android', 'preview', true],
    ['android', 'production', false],
    ['android', undefined, false],
    ['ios', 'preview', false],
    ['ios', 'production', false],
  ] as const)('on %s, a build for %s draws lightly: %s', (os, name, lightly) => {
    pageOf(os, name);
    expect(drawsLightly()).toBe(lightly);
  });

  test('has what is drawn with less once each, as it is built', () => {
    for (const [full] of LIGHTER) expect(built.split(full)).toHaveLength(2);
  });

  test('is drawn with less, and says when it is drawn, in a preview build on Android', () => {
    const { rest } = apart(pageOf('android', 'preview'));
    expect(rest).not.toBe(built);
    expect(rest).toBe(withChanges([TELLS, ...LIGHTER]));
  });

  test("leaves the app's data as it is, in a preview build on Android", () => {
    const { block } = apart(pageOf('android', 'preview'));
    expect(block).toBe(apart(pageOf('ios', 'production')).block);
    expect(block).toContain(LIGHTER[0][0]);
  });
});
