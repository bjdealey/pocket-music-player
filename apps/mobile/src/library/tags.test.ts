import { beforeEach, describe, expect, jest, test } from '@jest/globals';
import { File, Paths } from 'expo-file-system';
import { reportProblem } from '../report';
import { MAX_COVER_BYTES, MAX_TAG_BYTES, readTags } from './tags';

jest.mock('../report', () => ({ reportProblem: jest.fn() }));

const MB = 1024 * 1024;

// The smallest files of each kind, made here.

const latin = (text: string) => Buffer.from(text, 'latin1');
const utf8 = (text: string) => Buffer.from(text, 'utf8');
const zeros = (length: number) => Buffer.alloc(length);
const join = (...parts: (Buffer | number[])[]) =>
  Buffer.concat(parts.map((part) => Buffer.from(part)));
const u16 = (n: number) => join([n >>> 8, n & 255]);
const u32 = (n: number) => join(u16(n >>> 16), u16(n & 0xffff));
const le16 = (n: number) => join([n & 255, n >>> 8]);
const le32 = (n: number) => join(le16(n & 0xffff), le16(n >>> 16));

/** A stand-in for a picture: the start of a JPEG, then filling. */
const jpeg = (length: number, fill = 7) => {
  const data = Buffer.alloc(length, fill);
  data.set([0xff, 0xd8, 0xff, 0xe0]);
  return data;
};
const COVER = jpeg(64);

const TAGS = {
  title: 'Blue Kite',
  artist: 'Ada Vale',
  albumArtist: 'The Vales',
  album: 'Low Tide',
  genre: 'Folk',
  composer: 'B. Moss',
  track: 3,
  disc: 2,
};

// ID3v2.3, for MP3 and WAV.
const frame = (id: string, data: Buffer) => join(latin(id), u32(data.length), [0, 0], data);
const textFrame = (id: string, text: string) => frame(id, join([0], latin(text)));
const apic = (data: Buffer) =>
  frame('APIC', join([0], latin('image/jpeg\0'), [3], latin('\0'), data));
const syncsafe = (n: number) => [(n >>> 21) & 127, (n >>> 14) & 127, (n >>> 7) & 127, n & 127];
const id3 = (frames: Buffer[], declared?: number) => {
  const body = join(...frames);
  return join(latin('ID3'), [3, 0, 0], syncsafe(declared ?? body.length), body);
};
// ID3v2.4 gives a frame's size as it gives the tag's, and parts the values of a text with NUL.
const frame24 = (id: string, ...values: string[]) => {
  const data = join([0], latin(values.join('\0')));
  return join(latin(id), syncsafe(data.length), [0, 0], data);
};
const id3v24 = (frames: Buffer[]) => {
  const body = join(...frames);
  return join(latin('ID3'), [4, 0, 0], syncsafe(body.length), body);
};
/** So many names, each of its own. */
const names = (count: number, from = 0) => Array.from({ length: count }, (_, i) => `n${from + i}`);
const allFrames = (cover = COVER) => [
  textFrame('TIT2', TAGS.title),
  textFrame('TPE1', TAGS.artist),
  textFrame('TPE2', TAGS.albumArtist),
  textFrame('TALB', TAGS.album),
  textFrame('TCON', TAGS.genre),
  textFrame('TCOM', TAGS.composer),
  textFrame('TRCK', '3/12'),
  textFrame('TPOS', '2/2'),
  apic(cover),
];

// MPEG-1 layer III, 128 kbit/s at 44.1 kHz: 417 bytes and 1152 samples in each frame.
const mpegFrame = join([0xff, 0xfb, 0x90, 0x00], zeros(413));
const audio = (frames: number) => join(...Array.from({ length: frames }, () => mpegFrame));
const MP3_SECONDS = (100 * 417 * 8) / 128_000;
const mp3 = (tag?: Buffer) => join(tag ?? [], audio(100));

// FLAC: STREAMINFO for two seconds, then the given blocks.
type Block = [type: number, data: Buffer, declared?: number];
const streamInfo = join(
  u16(4096),
  u16(4096),
  zeros(6),
  // 20 bits of rate, 3 of channels - 1, 5 of bits - 1, 36 of samples.
  [0x0a, 0xc4, 0x42, 0xf0],
  u32(88_200),
  zeros(16),
);
const flac = (...blocks: Block[]) => {
  const all: Block[] = [[0, streamInfo], ...blocks];
  return join(
    latin('fLaC'),
    ...all.map(([type, data, declared], at) => {
      const length = declared ?? data.length;
      const last = at === all.length - 1 ? 0x80 : 0;
      return join([last | type, (length >>> 16) & 255], u16(length & 0xffff), data);
    }),
    join([0xff, 0xf8], zeros(1000)),
  );
};
const comments = (...entries: string[]): Block => [
  4,
  join(
    le32(0),
    le32(entries.length),
    ...entries.map((entry) => join(le32(utf8(entry).length), utf8(entry))),
  ),
];
const picture = (data: Buffer): Block => [
  6,
  join(u32(3), u32(10), latin('image/jpeg'), u32(0), zeros(16), u32(data.length), data),
];
const allComments = () =>
  comments(
    `TITLE=${TAGS.title}`,
    `ARTIST=${TAGS.artist}`,
    `ALBUMARTIST=${TAGS.albumArtist}`,
    `ALBUM=${TAGS.album}`,
    `GENRE=${TAGS.genre}`,
    `COMPOSER=${TAGS.composer}`,
    'TRACKNUMBER=3',
    'DISCNUMBER=2',
  );

// WAV: one second of silence, 8 kHz, mono, 16 bit.
const chunk = (id: string, data: Buffer, declared?: number) =>
  join(latin(id), le32(declared ?? data.length), data, zeros(data.length % 2));
const fmt = chunk('fmt ', join(le16(1), le16(1), le32(8000), le32(16_000), le16(2), le16(16)));
const samples = chunk('data', zeros(16_000));
const wav = (...chunks: Buffer[]) => {
  const body = join(latin('WAVE'), fmt, ...chunks);
  return join(latin('RIFF'), le32(body.length), body);
};
const info = (entries: Record<string, string>) =>
  chunk(
    'LIST',
    join(
      latin('INFO'),
      ...Object.entries(entries).map(([id, value]) => chunk(id, latin(`${value}\0`))),
    ),
  );

// M4A: the boxes a player needs, with two seconds of sound.
const atom = (name: string, ...children: (Buffer | number[])[]) => {
  const body = join(...children);
  return join(u32(body.length + 8), latin(name), body);
};
const data = (type: number, value: Buffer) => atom('data', u32(type), u32(0), value);
const item = (name: string, text: string) => atom(name, data(1, utf8(text)));
const allItems = (cover = COVER) => [
  item('©nam', TAGS.title),
  item('©ART', TAGS.artist),
  item('aART', TAGS.albumArtist),
  item('©alb', TAGS.album),
  item('©gen', TAGS.genre),
  item('©wrt', TAGS.composer),
  atom('trkn', data(0, join(u16(0), u16(3), u16(12), u16(0)))),
  atom('disk', data(0, join(u16(0), u16(2), u16(2)))),
  atom('covr', data(13, cover)),
];
/** What an ALAC track says of itself in its sample entry. */
const alacConfig = atom(
  'alac',
  u32(0),
  u32(4096),
  [0, 16, 40, 10, 14, 2],
  u16(255),
  u32(0),
  u32(0),
  u32(44_100),
);
const m4a = ({
  items = [] as Buffer[],
  codec = 'mp4a' as 'mp4a' | 'alac',
  soundLength = 1000,
} = {}) => {
  const entry = atom(
    codec,
    zeros(6),
    u16(1),
    zeros(8),
    u16(2),
    u16(16),
    zeros(4),
    u32(44_100 * 0x10000),
    codec === 'alac' ? alacConfig : [],
  );
  const stbl = atom(
    'stbl',
    atom('stsd', u32(0), u32(1), entry),
    atom('stts', u32(0), u32(1), u32(100), u32(882)),
    atom('stsz', u32(0), u32(soundLength / 100), u32(100)),
    atom('stsc', u32(0), u32(1), u32(1), u32(100), u32(1)),
    atom('stco', u32(0), u32(1), u32(0)),
  );
  const mdia = atom(
    'mdia',
    atom('mdhd', u32(0), u32(0), u32(0), u32(44_100), u32(88_200), u32(0)),
    atom('hdlr', u32(0), u32(0), latin('soun'), zeros(13)),
    atom('minf', stbl),
  );
  const moov = atom(
    'moov',
    atom('mvhd', u32(0), u32(0), u32(0), u32(1000), u32(2000), zeros(80)),
    atom('trak', atom('tkhd', u32(7), zeros(8), u32(1), zeros(68)), mdia),
    atom(
      'udta',
      atom(
        'meta',
        u32(0),
        atom('hdlr', u32(0), u32(0), latin('mdirappl'), zeros(9)),
        atom('ilst', ...items),
      ),
    ),
  );
  return join(
    atom('ftyp', latin('M4A '), u32(0), latin('M4A mp42isom')),
    moov,
    atom('mdat', zeros(soundLength)),
  );
};

function onDisk(name: string, bytes: Uint8Array): File {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(bytes);
  return file;
}

const read = (name: string, bytes: Uint8Array) => readTags(onDisk(name, bytes));

const reported = () => jest.mocked(reportProblem).mock.calls.map(([problem]) => problem);

beforeEach(() => {
  jest.mocked(reportProblem).mockClear();
  jest.restoreAllMocks();
});

const WITH_ALL_TAGS: [string, () => Buffer, number][] = [
  ['song.mp3', () => mp3(id3(allFrames())), MP3_SECONDS],
  ['song.m4a', () => m4a({ items: allItems() }), 2],
  ['song.flac', () => flac(allComments(), picture(COVER)), 2],
  ['song.wav', () => wav(chunk('id3 ', id3(allFrames())), samples), 1],
];
const WITH_NONE: [string, () => Buffer, number][] = [
  ['My Song.mp3', () => mp3(), MP3_SECONDS],
  ['My Song.m4a', () => m4a(), 2],
  ['My Song.flac', () => flac(), 2],
  ['My Song.wav', () => wav(samples), 1],
];

describe('a file with all tags', () => {
  test.each(WITH_ALL_TAGS)('%s', async (name, make, seconds) => {
    const tags = await read(name, make());
    const { cover, seconds: length, ...rest } = tags;
    expect(rest).toEqual(TAGS);
    expect(length).toBeCloseTo(seconds, 1);
    expect(Buffer.from(cover ?? []).equals(COVER)).toBe(true);
    expect(reported()).toEqual([]);
  });

  // ID3v2.3 has no separator of its own, so a slash in a name is part of the name.
  test.each(['mp3', 'wav'])('a slash is part of a name, not between two: %s', async (ending) => {
    const tag = id3([textFrame('TPE1', 'AC/DC'), textFrame('TCOM', 'Lennon/McCartney')]);
    const bytes = ending === 'mp3' ? mp3(tag) : wav(chunk('id3 ', tag), samples);
    await expect(read(`Slash.${ending}`, bytes)).resolves.toMatchObject({
      artist: 'AC/DC',
      composer: 'Lennon/McCartney',
    });
  });

  test('the cover is a copy of its own, not a view into the whole tag', async () => {
    const { cover } = await read('song.mp3', mp3(id3(allFrames())));
    expect(cover?.byteOffset).toBe(0);
    expect(cover?.buffer.byteLength).toBe(COVER.length);
  });

  test("a WAV file's own INFO list", async () => {
    const list = info({
      INAM: TAGS.title,
      IART: TAGS.artist,
      IPRD: TAGS.album,
      IGNR: TAGS.genre,
      ITRK: '3',
    });
    const tags = await read('song.wav', wav(list, samples));
    expect(tags).toMatchObject({
      title: TAGS.title,
      artist: TAGS.artist,
      album: TAGS.album,
      genre: TAGS.genre,
      track: 3,
      albumArtist: '',
    });
  });

  test('an M4A file with ALAC', async () => {
    const tags = await read('lossless.m4a', m4a({ items: allItems(), codec: 'alac' }));
    expect(tags).toMatchObject({ ...TAGS, seconds: 2 });
    expect(tags.cover).toHaveLength(COVER.length);
    expect(reported()).toEqual([]);
  });
});

describe('a file with no tags', () => {
  test.each(WITH_NONE)(
    '%s is called by its name, without the ending',
    async (name, make, seconds) => {
      const tags = await read(name, make());
      expect(tags).toEqual({
        title: 'My Song',
        artist: '',
        albumArtist: '',
        album: '',
        seconds: expect.closeTo(seconds, 1),
      });
      expect(reported()).toEqual([]);
    },
  );

  test('the name the listener knows the file by can be given apart', async () => {
    const stored = onDisk('0b9d6a52.mp3', mp3());
    await expect(readTags(stored, 'Road. Part 2.mp3')).resolves.toMatchObject({
      title: 'Road. Part 2',
    });
  });

  test('a name that is only an ending stays whole, and one without an ending too', async () => {
    const stored = onDisk('x.mp3', mp3());
    await expect(readTags(stored, '.mp3')).resolves.toMatchObject({ title: '.mp3' });
    await expect(readTags(stored, 'Demo')).resolves.toMatchObject({ title: 'Demo' });
  });
});

describe('a broken file', () => {
  const cut = (bytes: Buffer, length: number) => bytes.subarray(0, length);

  test.each<[string, string, () => Buffer]>([
    ['inside its tags', 'mp3', () => cut(mp3(id3(allFrames())), 40)],
    ['inside its tags', 'm4a', () => cut(m4a({ items: allItems() }), 300)],
    ['inside its sound', 'm4a', () => cut(m4a({ items: allItems() }), -500)],
    ['inside its tags', 'flac', () => cut(flac(allComments()), 80)],
    ['inside its tags', 'wav', () => cut(wav(chunk('id3 ', id3(allFrames())), samples), 90)],
    ['inside its sound', 'wav', () => cut(wav(samples), 9000)],
  ])('cut off %s: %s', async (_where, format, make) => {
    const tags = await read(`Half.${format}`, make());
    expect(tags.title).toEqual(expect.any(String));
    expect(tags.title).not.toBe('');
    expect(reported()).toEqual([{ code: 'tags-unreadable', format }]);
  });

  test('keeps the tags that were read before the cut', async () => {
    const tags = await read('Half.flac', cut(flac(allComments(), picture(COVER)), 250));
    expect(tags).toMatchObject({ ...TAGS, seconds: 2 });
    expect(tags.cover).toBeUndefined();

    const m4aTags = await read('Half.m4a', cut(m4a({ items: allItems() }), -500));
    expect(m4aTags).toMatchObject(TAGS);
  });

  test('a cut MP3 keeps its tags: nothing says how long it was', async () => {
    const tags = await read('Half.mp3', cut(mp3(id3(allFrames())), 5000));
    expect(tags).toMatchObject(TAGS);
  });

  test.each<[string, () => Buffer]>([
    ['mp3', () => mp3(id3(allFrames(), 200 * MB))],
    [
      'm4a',
      () => {
        const bytes = m4a({ items: allItems() });
        bytes.writeUInt32BE(0x7fffffff, bytes.indexOf('moov') - 4);
        return bytes;
      },
    ],
    ['flac', () => flac([4, allComments()[1], 0xffffff])],
    ['wav', () => wav(chunk('LIST', join(latin('INFO'), zeros(20)), 0x7fffffff))],
  ])('with a size in the header that is a lie: %s', async (format, make) => {
    const tags = await read(`Liar.${format}`, make());
    expect(tags.title).toBe('Liar');
    expect(reported()).toEqual([{ code: 'tags-unreadable', format }]);
  });

  test.each(['mp3', 'm4a', 'flac', 'wav', 'ogg', 'txt'])(
    'that is noise, or empty: %s',
    async (ending) => {
      const format = ['mp3', 'm4a', 'flac', 'wav'].includes(ending) ? ending : 'other';
      const noise = Buffer.from(Array.from({ length: 5000 }, (_, i) => (i * 31) % 251));
      for (const bytes of [noise, zeros(0)]) {
        jest.mocked(reportProblem).mockClear();
        await expect(read(`Junk.${ending}`, bytes)).resolves.toEqual({
          title: 'Junk',
          artist: '',
          albumArtist: '',
          album: '',
          seconds: 0,
        });
        expect(reported()).toEqual([{ code: 'tags-unreadable', format }]);
      }
    },
  );

  test('that is not there', async () => {
    const tags = await readTags(new File(Paths.cache, 'gone.mp3'));
    expect(tags).toMatchObject({ title: 'gone', seconds: 0 });
    expect(reported()).toEqual([{ code: 'read-failed', format: 'mp3' }]);
  });

  test('that stops being readable, without the message leaving the app', async () => {
    const file = onDisk('secret name.mp3', mp3(id3(allFrames())));
    const open = file.open.bind(file);
    jest.spyOn(file, 'open').mockImplementation((mode) => {
      const handle = open(mode);
      jest.spyOn(handle, 'readBytes').mockRejectedValue(new Error('secret name is gone'));
      return handle;
    });
    await expect(readTags(file)).resolves.toMatchObject({ title: 'secret name' });
    expect(reported()).toEqual([{ code: 'read-failed', format: 'mp3' }]);
  });
});

/** Counts what is read through the handle of a file, and whether it was closed. */
function watched(file: File) {
  const seen = { bytes: 0, closed: false };
  const open = file.open.bind(file);
  jest.spyOn(file, 'open').mockImplementation((mode) => {
    const handle = open(mode);
    const readBytes = handle.readBytes.bind(handle);
    const close = handle.close.bind(handle);
    jest.spyOn(handle, 'readBytes').mockImplementation(async (length) => {
      const bytes = await readBytes(length);
      seen.bytes += bytes.length;
      return bytes;
    });
    jest.spyOn(handle, 'close').mockImplementation(() => {
      seen.closed = true;
      close();
    });
    return handle;
  });
  return seen;
}

describe('limits', () => {
  test('the handle is closed, also after a broken file', async () => {
    for (const bytes of [mp3(id3(allFrames())), zeros(100)]) {
      const file = onDisk('a.mp3', bytes);
      const seen = watched(file);
      await readTags(file);
      expect(seen.closed).toBe(true);
    }
  });

  test('a tag larger than 32 MB is not read, and the sound behind it does not matter', async () => {
    const file = onDisk('Huge.mp3', mp3(id3([...allFrames(), apic(jpeg(33 * MB))])));
    const seen = watched(file);
    await expect(readTags(file)).resolves.toMatchObject({ title: 'Huge', artist: '' });
    expect(seen.bytes).toBeLessThan(MB);
    expect(reported()).toEqual([{ code: 'tags-unreadable', format: 'mp3' }]);
  });

  test('at most 32 MB are read in all, and what came before is kept', async () => {
    const big = picture(jpeg(12 * MB));
    const file = onDisk('Many.flac', flac(allComments(), big, big, big));
    const seen = watched(file);
    const tags = await readTags(file);
    expect(seen.bytes).toBeGreaterThan(20 * MB);
    expect(seen.bytes).toBeLessThanOrEqual(MAX_TAG_BYTES);
    expect(tags).toMatchObject(TAGS);
    expect(tags.cover).toHaveLength(12 * MB);
    expect(reported()).toEqual([{ code: 'tags-unreadable', format: 'flac' }]);
  });

  // Each byte of this looks like the start of an MP3 frame and is none: the parser would take
  // minutes over 32 MB of it, with the app standing still.
  test('noise that the parser would go through byte by byte is given up early', async () => {
    const file = onDisk('Noise.mp3', join(id3(allFrames()), Buffer.alloc(2 * MB, 0xff)));
    const seen = watched(file);
    await expect(readTags(file)).resolves.toMatchObject({ ...TAGS, seconds: 0 });
    expect(seen.bytes).toBeLessThan(MB / 2);
    expect(reported()).toEqual([{ code: 'tags-unreadable', format: 'mp3' }]);
  });

  // Files of nothing but tiny parts: each part is work for the parser, and no work for the file.
  test.each<[string, string, () => Buffer]>([
    [
      'empty ID3 tags',
      'mp3',
      () => Buffer.alloc(4 * MB, join(latin('ID3'), [3, 0, 0], syncsafe(0))),
    ],
    ['empty M4A atoms', 'm4a', () => m4a({ items: [Buffer.alloc(4 * MB, atom('free'))] })],
  ])('a file of %s is given up early', async (_what, format, make) => {
    const file = onDisk(`Tiny.${format}`, make());
    const seen = watched(file);
    await expect(readTags(file)).resolves.toMatchObject({ title: 'Tiny' });
    expect(seen.bytes).toBeLessThan(MB);
    expect(reported()).toEqual([{ code: 'tags-unreadable', format }]);
  });

  test('a FLAC file of empty blocks is given up early, and what came before is kept', async () => {
    const [, tags] = allComments();
    const file = onDisk(
      'Blocks.flac',
      join(
        latin('fLaC'),
        [0, 0, 0, streamInfo.length],
        streamInfo,
        [4, 0, 0, tags.length],
        tags,
        // Padding of no length, over and over, then the last block.
        Buffer.alloc(4 * MB, Buffer.from([1, 0, 0, 0])),
        [0x81, 0, 0, 0],
        [0xff, 0xf8],
        zeros(1000),
      ),
    );
    const seen = watched(file);
    await expect(readTags(file)).resolves.toMatchObject(TAGS);
    expect(seen.bytes).toBeLessThan(MB);
    expect(reported()).toEqual([{ code: 'tags-unreadable', format: 'flac' }]);
  });

  test('a large FLAC file that does not give its length is not read through for it', async () => {
    const bytes = join(flac(allComments()), zeros(MAX_TAG_BYTES));
    // STREAMINFO's count of samples, behind 'fLaC', its block's header and 14 bytes.
    bytes.fill(0, 22, 26);
    const file = onDisk('Stream.flac', bytes);
    const seen = watched(file);
    await expect(readTags(file)).resolves.toMatchObject({ ...TAGS, seconds: 0 });
    expect(seen.bytes).toBeLessThan(MB);
    expect(reported()).toEqual([]);
  });

  test('a cover of 20 MB is taken', async () => {
    const tags = await read('Big.mp3', mp3(id3(allFrames(jpeg(MAX_COVER_BYTES)))));
    expect(tags.cover).toHaveLength(MAX_COVER_BYTES);
    expect(reported()).toEqual([]);
  });

  test('a cover over 20 MB is left out, and the rest is kept', async () => {
    const tags = await read('Big.mp3', mp3(id3(allFrames(jpeg(MAX_COVER_BYTES + 1)))));
    expect(tags).toMatchObject(TAGS);
    expect(tags.cover).toBeUndefined();
    expect(reported()).toEqual([{ code: 'cover-failed', format: 'mp3' }]);
  });

  test('one cover only: the front, or else the first', async () => {
    const back = frame('APIC', join([0], latin('image/jpeg\0'), [4], latin('\0'), jpeg(32, 1)));
    const both = await read('a.mp3', mp3(id3([back, apic(COVER)])));
    expect(Buffer.from(both.cover ?? []).equals(COVER)).toBe(true);
    const only = await read('b.mp3', mp3(id3([back])));
    expect(only.cover).toHaveLength(32);
  });

  test('a tag that is not a text is left out, and nothing throws', async () => {
    // Type 21 is a number, type 0 is raw bytes.
    const items = [
      atom('©nam', data(21, u32(7))),
      atom('©ART', data(0, u32(7))),
      atom('©alb', data(21, u32(7))),
      atom('©gen', data(0, u32(7))),
      atom('©wrt', data(21, u32(7))),
      item('aART', TAGS.albumArtist),
    ];
    const tags = await read('Odd.m4a', m4a({ items }));
    expect(tags).toMatchObject({
      title: 'Odd',
      artist: '',
      albumArtist: TAGS.albumArtist,
      album: '',
    });
    expect(tags.genre).toBeUndefined();
  });

  test('a length that no song has is not taken, so that the library can still be read', async () => {
    const bytes = m4a({ items: allItems() });
    // A track's header of the long form, which says 2^62 units of one second.
    const long = atom('mdhd', u32(0x01000000), zeros(16), u32(1), u32(0x40000000), u32(0), u32(0));
    const at = bytes.indexOf('mdhd') - 4;
    const grown = join(bytes.subarray(0, at), long, bytes.subarray(at + bytes.readUInt32BE(at)));
    for (const box of ['moov', 'trak', 'mdia']) {
      const start = grown.indexOf(box) - 4;
      grown.writeUInt32BE(grown.readUInt32BE(start) + long.length - bytes.readUInt32BE(at), start);
    }
    await expect(read('Ages.m4a', grown)).resolves.toMatchObject({ ...TAGS, seconds: 0 });
  });

  // Each value is held against all before it: a small file of very many stops the app for seconds.
  describe('very many tags', () => {
    const title = `TITLE=${TAGS.title}`;
    /** As many comment blocks, each with as many of one key. */
    const blocks = (count: number, size: number, comment: (at: number) => string) =>
      Array.from({ length: count }, (_, block) =>
        comments(...Array.from({ length: size }, (_entry, at) => comment(block * size + at))),
      );

    test.each([
      ['genres', 'TCON'],
      ['composers', 'TCOM'],
      ['artists', 'TPE1'],
    ])('distinct %s, each in an ID3 frame of its own', async (_what, id) => {
      const frames = names(20_000).map((name) => textFrame(id, name));
      const tag = id3([textFrame('TIT2', TAGS.title), ...frames]);
      await expect(read('Many.mp3', mp3(tag))).resolves.toMatchObject({ title: 'Many' });
      expect(reported()).toEqual([{ code: 'tags-unreadable', format: 'mp3' }]);
    });

    test('a few in each of many ID3 frames, and what came before is kept', async () => {
      const frames = names(900).map((name) =>
        frame24('TCOM', ...['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((letter) => letter + name)),
      );
      const tag = id3v24([frame24('TIT2', TAGS.title), ...frames]);
      await expect(read('Many.mp3', mp3(tag))).resolves.toMatchObject({ title: TAGS.title });
      expect(reported()).toEqual([{ code: 'tags-unreadable', format: 'mp3' }]);
    });

    test.each(['TCON', 'TCOM'])('all in one ID3v2.4 frame: %s', async (id) => {
      const tags = await read('Many.mp3', mp3(id3v24([frame24(id, ...names(20_000))])));
      expect(tags.title).toBe('Many');
      expect(reported()).toEqual([{ code: 'tags-unreadable', format: 'mp3' }]);
    });

    // The parser joins the names of each role as it reads the frame, before it tells of any.
    test('a list of more people than a song has', async () => {
      const frame = frame24('TIPL', 'engineer', names(1100).join(','));
      await expect(read('Many.mp3', mp3(id3v24([frame])))).resolves.toMatchObject({
        title: 'Many',
      });
      expect(reported()).toEqual([{ code: 'tags-unreadable', format: 'mp3' }]);
    });

    test.each(['GENRE', 'COMPOSER', 'ARTISTS'])(
      'FLAC comments over several blocks, and what came before is kept: %s',
      async (key) => {
        const bytes = flac(allComments(), ...blocks(6, 1000, (at) => `${key}=n${at}`));
        await expect(read('Many.flac', bytes)).resolves.toMatchObject({ title: TAGS.title });
        expect(reported()).toEqual([{ code: 'tags-unreadable', format: 'flac' }]);
      },
    );

    // A repeat adds nothing to the list, but is held against all of it too.
    test('the same value over and over counts each time', async () => {
      const repeats = blocks(6, 1000, () => 'GENRE=Folk');
      const bytes = flac(...repeats, comments(title));
      await expect(read('Many.flac', bytes)).resolves.toMatchObject({ title: 'Many' });
      expect(reported()).toEqual([{ code: 'tags-unreadable', format: 'flac' }]);
    });

    // So the length of the texts counts as their number does.
    test.each(['GENRE', 'ARTISTS'])(
      'long ones are given up before there are so many: %s',
      async (key) => {
        const long = blocks(3, 900, (at) => `${key}=n${at}${'x'.repeat(500)}`);
        const bytes = flac(comments(title), ...long);
        await expect(read('Long.flac', bytes)).resolves.toMatchObject({ title: TAGS.title });
        expect(reported()).toEqual([{ code: 'tags-unreadable', format: 'flac' }]);
      },
    );

    test('as many as a file that is tagged in full could have are all read', async () => {
      const many = comments(...names(1000).map((name) => `COMPOSER=${name}`));
      const tags = await read('Full.flac', flac(many, comments(title)));
      expect(tags).toMatchObject({ title: TAGS.title });
      expect(tags.composer).toMatch(/^n0, n1, n2/);
      expect(reported()).toEqual([]);
    });
  });

  test('a long text is cut, so that it cannot fill the library', async () => {
    const long = `TITLE=${'x'.repeat(499)}\u{1F3B5}${'y'.repeat(100_000)}`;
    const tags = await read('a.flac', flac(comments(long, `ALBUM= two\r\nlines\0 `)));
    // The note is one character of two units, and is not cut in half.
    expect(tags.title).toBe('x'.repeat(499));
    expect(tags.album).toBe('two lines');
  });
});
