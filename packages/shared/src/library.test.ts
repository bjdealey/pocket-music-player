import { beforeAll, describe, expect, it } from 'vitest';
import { readToPage } from './bridge.ts';
import { pageLibrary } from './index.ts';
import type { PageSong, SongId } from './songs.ts';
import type { StoredSong } from './stored.ts';

type Site = {
  sortKey: (text: string) => string;
  groupBy: (songs: PageSong[], field: keyof PageSong) => [string, PageSong[]][];
};

let site: Site;
beforeAll(async () => {
  const address = new URL('../../../library.js', import.meta.url).href;
  site = (await import(address)) as Site;
});

/** The order in which the site's own rules put these names. */
const bySite = (names: string[]) =>
  [...names].sort((a, b) => {
    const [first, second] = [site.sortKey(a), site.sortKey(b)];
    return first < second ? -1 : first > second ? 1 : 0;
  });

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` as SongId;

function song(n: number, fields: Partial<StoredSong> = {}): StoredSong {
  return {
    id: id(n),
    file: `music/${id(n)}.mp3`,
    name: `${n}.mp3`,
    bytes: 1,
    hash: String(n),
    addedAt: n,
    title: `Song ${n}`,
    artist: 'Ada',
    albumArtist: '',
    album: 'First',
    seconds: 100,
    ...fields,
  };
}

const titles = (songs: StoredSong[]) => pageLibrary(songs, '1 GB').songs.map(({ title }) => title);
const albums = (songs: StoredSong[]) => pageLibrary(songs, '1 GB').songs.map(({ album }) => album);

// Articles, accents (composed and not), digits, Cyrillic, capitals, signs, and nothing at all.
const NAMES = [
  'Zebra',
  'The Apple',
  'Apple Pie',
  'An Owl',
  'a Heart',
  'Theory',
  'Anthem',
  'Évora',
  'E\u0301tude',
  'Echo',
  'ñandú',
  'Über alles',
  '99 Red',
  '1979',
  '(Untitled)',
  'Ярость',
  'Аврора',
  'Ёлка',
  'abba',
  'ABBA',
  '  Spaced',
  'The ',
  'The The',
];

describe('pageLibrary', () => {
  it('gives each song what the page needs, and nothing more', () => {
    const full = song(1, {
      title: 'Low Tide',
      artist: 'Ada',
      albumArtist: 'The Vales',
      album: 'Harbour',
      genre: 'Folk',
      composer: 'M. Okafor',
      track: 1,
      disc: 1,
      seconds: 215.5,
      cover: `covers/${'a'.repeat(64)}.jpg`,
      unplayable: true,
    });
    expect(pageLibrary([full], '12.3 GB')).toStrictEqual({
      own: true,
      songs: [
        {
          id: id(1),
          title: 'Low Tide',
          artist: 'Ada',
          mainArtist: 'The Vales',
          album: 'Harbour',
          genre: 'Folk',
          composer: 'M. Okafor',
          seconds: 215.5,
          hasCover: true,
        },
      ],
      recent: [id(1)],
      available: '12.3 GB',
    });
  });

  it('leaves out a genre, composer and cover that a song does not have', () => {
    expect(pageLibrary([song(1, { genre: '' })], '1 GB').songs[0]).toStrictEqual({
      id: id(1),
      title: 'Song 1',
      artist: 'Ada',
      mainArtist: 'Ada',
      album: 'First',
      seconds: 100,
      hasCover: false,
    });
  });

  it('is not the listener’s own when there are no songs', () => {
    expect(pageLibrary([], '1 GB')).toStrictEqual({
      own: false,
      songs: [],
      recent: [],
      available: '1 GB',
    });
  });

  it('calls missing names Unknown Artist and Unknown Album', () => {
    const [found] = pageLibrary([song(1, { artist: '', album: '' })], '1 GB').songs;
    expect(found).toMatchObject({
      artist: 'Unknown Artist',
      mainArtist: 'Unknown Artist',
      album: 'Unknown Album',
    });
  });

  it('keeps an album artist for a song without an artist', () => {
    const [found] = pageLibrary([song(1, { artist: '', albumArtist: 'The Vales' })], '1 GB').songs;
    expect(found).toMatchObject({ artist: 'Unknown Artist', mainArtist: 'The Vales' });
  });

  it('puts the songs of an album by disc, then track, then title', () => {
    const songs = [
      song(1, { title: 'two-one', disc: 2, track: 1 }),
      song(2, { title: 'Zulu, no track' }),
      song(3, { title: 'one-ten', disc: 1, track: 10 }),
      song(4, { title: 'one-two, no disc', track: 2 }),
      song(5, { title: 'The Beta', disc: 1, track: 3 }),
      song(6, { title: 'alpha', disc: 1, track: 3 }),
      song(7, { title: 'Alpha, no track', disc: 1 }),
    ];
    expect(titles(songs)).toEqual([
      'one-two, no disc',
      'alpha',
      'The Beta',
      'one-ten',
      'Alpha, no track',
      'Zulu, no track',
      'two-one',
    ]);
  });

  it('sorts the albums as sortKey of the site does', () => {
    const songs = NAMES.map((album, n) => song(n, { album }));
    expect(albums(songs)).toEqual(bySite(NAMES));
  });

  it('sorts the titles of an album as sortKey of the site does', () => {
    const names = [...NAMES, ''];
    const songs = names.map((title, n) => song(n, { title }));
    expect(titles(songs)).toEqual(bySite(names));
  });

  it('sorts an album without a name as Unknown Album', () => {
    const songs = ['Zebra', '', 'Apple'].map((album, n) => song(n, { album }));
    expect(albums(songs)).toEqual(['Apple', 'Unknown Album', 'Zebra']);
  });

  it('keeps the songs of albums together when their names sort as the same', () => {
    const songs = [
      song(1, { album: 'The Wall', track: 1 }),
      song(2, { album: 'Wall', track: 1 }),
      song(3, { album: 'The Wall', track: 2 }),
      song(4, { album: 'Wall', track: 2 }),
    ];
    expect(albums(songs)).toEqual(['The Wall', 'The Wall', 'Wall', 'Wall']);
  });

  it('gives a second album of the same name by another main artist the artist too', () => {
    const songs = [
      song(3, { album: 'Hits', artist: 'Cleo' }),
      song(1, { album: 'Hits', artist: 'Ada' }),
      song(2, { album: 'Hits', artist: 'Bo' }),
      song(4, { album: 'Hits', artist: 'Ada' }),
    ];
    // The first added keeps the name, however the songs are listed.
    expect(pageLibrary(songs, '1 GB').songs.map(({ id, album }) => [id, album])).toEqual([
      [id(1), 'Hits'],
      [id(4), 'Hits'],
      [id(2), 'Hits (Bo)'],
      [id(3), 'Hits (Cleo)'],
    ]);
  });

  it('keeps one album for one album artist, whoever the artists are', () => {
    const songs = [
      song(1, { album: 'Mixed', artist: 'Ada', albumArtist: 'Various' }),
      song(2, { album: 'Mixed', artist: 'Bo', albumArtist: 'Various' }),
      song(3, { album: 'Mixed', artist: 'Various' }),
    ];
    expect(albums(songs)).toEqual(['Mixed', 'Mixed', 'Mixed']);
  });

  it('does not join an album to another that has the very name it would be given', () => {
    const songs = [
      song(1, { album: 'Hits (Bo)', artist: 'Cleo' }),
      song(2, { album: 'Hits', artist: 'Ada' }),
      song(3, { album: 'Hits', artist: 'Bo' }),
    ];
    const found = pageLibrary(songs, '1 GB').songs.map(({ album }) => album);
    expect(found).toEqual(['Hits', 'Hits (Bo)', 'Hits (Bo) (Bo)']);
  });

  it('has the 50 newest in recent, newest first', () => {
    const songs = Array.from({ length: 60 }, (_, n) => song(n, { addedAt: (n * 7) % 60 }));
    const newest = [...songs].sort((a, b) => b.addedAt - a.addedAt).slice(0, 50);
    expect(pageLibrary(songs, '1 GB').recent).toEqual(newest.map(({ id }) => id));
  });

  it('counts the later of two songs added at once as the newer', () => {
    const songs = [song(1, { addedAt: 5 }), song(2, { addedAt: 5 })];
    expect(pageLibrary(songs, '1 GB').recent).toEqual([id(2), id(1)]);
  });

  it('leaves the list it is given as it is', () => {
    const songs = [song(2, { album: 'B' }), song(1, { album: 'A' })];
    const before = structuredClone(songs);
    pageLibrary(songs, '1 GB');
    expect(songs).toEqual(before);
  });

  it('does without Map.groupBy, which the app’s engine may lack', () => {
    // As an engine without it: the types of this project don't know it either.
    const maps = Map as unknown as { groupBy?: unknown };
    const { groupBy } = maps;
    delete maps.groupBy;
    try {
      expect(pageLibrary([song(1)], '1 GB').songs).toHaveLength(1);
    } finally {
      maps.groupBy = groupBy;
    }
  });
});

describe('pageLibrary with 5,000 songs', () => {
  // Names as long as long ones are, with letters of two bytes, and album names that many share.
  const many = Array.from({ length: 5000 }, (_, n) =>
    song(n, {
      title: `The Évening Ferry to Nowhere in Particular, Part ${n}`,
      artist: `Квартет of the Night Porters ${n % 300}`,
      albumArtist: n % 3 === 0 ? `Wren & Hollis and their Friends ${n % 200}` : '',
      album: `Études for Rain on a Tin Roof, Volume ${n % 400}`,
      genre: 'Alternative & Indie Folk',
      composer: 'Clara Voss, Vic Delgado',
      track: n % 17,
      disc: 1 + (n % 2),
      seconds: 215.4375,
      cover: `covers/${'a'.repeat(64)}.jpg`,
    }),
  );

  it('takes under 500 ms', () => {
    const start = performance.now();
    const library = pageLibrary(many, '12.3 GB');
    expect(performance.now() - start).toBeLessThan(500);
    expect(library.songs).toHaveLength(5000);
  });

  it('is at most 3 MB as JSON', () => {
    const json = JSON.stringify(pageLibrary(many, '12.3 GB'));
    expect(Buffer.byteLength(json)).toBeLessThanOrEqual(3_000_000);
  });

  it('is what the bridge takes', () => {
    const message = { type: 'library', library: pageLibrary(many, '12.3 GB') };
    expect(readToPage({ v: 1, ...message })).toEqual(message);
  });

  it('is in the order that the site’s own grouping by album keeps', () => {
    const { songs } = pageLibrary(many, '12.3 GB');
    expect(site.groupBy(songs, 'album').flatMap(([, list]) => list)).toEqual(songs);
  });
});
