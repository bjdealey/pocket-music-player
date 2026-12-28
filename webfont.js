// Makes a TrueType font out of a bitmap font from font.js, so that page text can use the iPod's own letters.
const DOT = 100; // font units per LCD pixel
const DOTS_PER_EM = 12;
const BASELINE = 9; // rows above it

const bytes = (size, fill) => { const view = new DataView(new ArrayBuffer(size)); fill(view); return new Uint8Array(view.buffer); };
const shorts = (...values) => bytes(values.length * 2, (view) => values.forEach((value, i) => view.setInt16(i * 2, value)));

// One rectangle for each unbroken run of pixels in a row.
function outline({ rows }) {
  const boxes = rows.flatMap((row, y) => [...row.matchAll(/#+/g)].map(({ 0: run, index }) => [index, BASELINE - y - 1, index + run.length, BASELINE - y].map((n) => n * DOT)));
  if (!boxes.length) return new Uint8Array(0);
  const corners = boxes.flatMap(([left, bottom, right, top]) => [[left, bottom], [left, top], [right, top], [right, bottom]]);
  const [xs, ys] = [0, 1].map((axis) => corners.map((corner) => corner[axis]));
  const steps = (values) => values.map((value, i) => value - (values[i - 1] ?? 0));
  const head = shorts(boxes.length, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), ...boxes.map((_, i) => i * 4 + 3), 0);
  return Uint8Array.from([...head, ...corners.map(() => 1), ...shorts(...steps(xs), ...steps(ys))]);
}

export function webfont(font) {
  const chars = Object.keys(font).sort((a, b) => a.codePointAt() - b.codePointAt());
  const glyphs = [font['?'], ...chars.map((char) => font[char])]; // the first stands for anything missing
  const outlines = glyphs.map(outline);
  const padded = outlines.map(({ length }) => (length + 3) & ~3);
  const starts = padded.reduce((all, length) => [...all, all.at(-1) + length], [0]);
  const count = glyphs.length;
  const widest = Math.max(...glyphs.map(({ advance }) => advance)) * DOT;
  const [up, below] = [10 * DOT, 3 * DOT];

  const tables = {
    'OS/2': bytes(78, (v) => {
      v.setInt16(2, widest); v.setUint16(4, 400); v.setUint16(6, 5);
      v.setUint16(62, 64); v.setUint16(64, chars[0].codePointAt()); v.setUint16(66, chars.at(-1).codePointAt());
      v.setInt16(68, up); v.setInt16(70, -below); v.setUint16(74, up); v.setUint16(76, below);
    }),
    cmap: bytes(12 + 16 + chars.length * 12, (v) => {
      v.setUint16(2, 1); v.setUint16(4, 3); v.setUint16(6, 10); v.setUint32(8, 12);
      v.setUint16(12, 12); v.setUint32(16, 16 + chars.length * 12); v.setUint32(24, chars.length);
      chars.forEach((char, i) => [char.codePointAt(), char.codePointAt(), i + 1].forEach((n, j) => v.setUint32(28 + i * 12 + j * 4, n)));
    }),
    glyf: bytes(starts.at(-1), (v) => outlines.forEach((data, i) => new Uint8Array(v.buffer).set(data, starts[i]))),
    head: bytes(54, (v) => {
      v.setUint32(0, 0x10000); v.setUint32(12, 0x5f0f3cf5); v.setUint16(18, DOTS_PER_EM * DOT);
      v.setInt16(38, -below); v.setInt16(40, widest); v.setInt16(42, up); v.setUint16(46, 8); v.setInt16(48, 2); v.setInt16(50, 1);
    }),
    hhea: bytes(36, (v) => { v.setUint32(0, 0x10000); v.setInt16(4, up); v.setInt16(6, -below); v.setUint16(10, widest); v.setInt16(18, 1); v.setUint16(34, count); }),
    hmtx: shorts(...glyphs.flatMap(({ advance }) => [advance * DOT, 0])),
    loca: bytes(starts.length * 4, (v) => starts.forEach((start, i) => v.setUint32(i * 4, start))),
    maxp: bytes(32, (v) => { v.setUint32(0, 0x10000); v.setUint16(4, count); v.setUint16(6, 400); v.setUint16(8, 100); v.setUint16(14, 2); }),
    name: shorts(0, 0, 6),
    post: bytes(32, (v) => v.setUint32(0, 0x30000)),
  };
  // hmtx's second number is the gap before the first ink.
  glyphs.forEach(({ rows }, i) => {
    const gap = Math.min(...rows.map((row) => row.indexOf('#')).filter((x) => x >= 0));
    new DataView(tables.hmtx.buffer).setInt16(i * 4 + 2, Number.isFinite(gap) ? gap * DOT : 0);
  });

  const names = Object.keys(tables);
  let at = 12 + names.length * 16;
  const places = names.map((name) => { const start = at; at += (tables[name].length + 3) & ~3; return start; });
  return bytes(at, (v) => {
    const range = 2 ** Math.floor(Math.log2(names.length));
    v.setUint32(0, 0x10000); v.setUint16(4, names.length); v.setUint16(6, range * 16); v.setUint16(8, Math.log2(range)); v.setUint16(10, (names.length - range) * 16);
    const whole = new Uint8Array(v.buffer);
    names.forEach((name, i) => {
      const entry = 12 + i * 16;
      [...name].forEach((char, j) => v.setUint8(entry + j, char.charCodeAt()));
      // shortcut: table checksums stay 0, which browsers accept; fill them in before saving the font to a file.
      v.setUint32(entry + 8, places[i]);
      v.setUint32(entry + 12, tables[name].length);
      whole.set(tables[name], places[i]);
    });
  }).buffer;
}
