// Everything printed or etched on the body, drawn from photos of real units. One picture holds all of it; only its
// opacity is used. Places are in millimetres from the body's center. See section 1 of docs/ipod-1g-spec.md.
import { etching, fireWireSymbol } from './brands.js?v=ff6a0ef3e7';
import { LAYOUT } from './model.js?v=ff6a0ef3e7';
import { ASIDE, RIDGE } from './ports.js?v=ff6a0ef3e7';

export const MARKS_SIZE = [4096, 2048];
export const MARKS_SCALE = 32; // pixels per millimetre
const { y: wheelY, inner, ring } = LAYOUT.wheel;
// low, high: the area in millimetres. corner: where it lies in the picture. The back is seen from behind, so its x runs the other way.
export const AREAS = {
  back: { low: [-18, -13], high: [18, 46], corner: [0, 0] },
  ring: { low: [-26, wheelY - 26], high: [26, wheelY + 26], corner: [1216, 0] },
  top: { low: [-19, 4.5], high: [22, 8.5], corner: [1216, 1728] },
};
const LABEL_RADIUS = (inner + ring) / 2;

export function paintMarks() {
  const canvas = Object.assign(document.createElement('canvas'), { width: MARKS_SIZE[0], height: MARKS_SIZE[1] });
  const c = canvas.getContext('2d');
  const area = ({ low, high, corner }, work) => {
    c.save();
    c.beginPath();
    c.rect(...corner, (high[0] - low[0]) * MARKS_SCALE, (high[1] - low[1]) * MARKS_SCALE);
    c.clip();
    c.translate(...corner);
    c.scale(MARKS_SCALE, MARKS_SCALE);
    c.translate(-low[0], -low[1]);
    work();
    c.restore();
  };
  const at = (x, y, work, size = 1, angle = 0) => { c.save(); c.translate(x, y); c.rotate(angle); c.scale(size, size); work(); c.restore(); };
  const line = (path, width, cap = 'butt') => { Object.assign(c, { lineWidth: width, lineCap: cap, lineJoin: 'round' }); c.stroke(new Path2D(path)); };
  const fill = (path, rule) => c.fill(new Path2D(path), rule);
  const arc = (x, y, radius, from, to, width) => { c.lineWidth = width; c.lineCap = 'butt'; c.beginPath(); c.arc(x, y, radius, (from * Math.PI) / 180, (to * Math.PI) / 180); c.stroke(); };
  // Text squeezed or stretched to a measured width, so that it does not depend on the computer's fonts.
  const write = (words, x, y, width, size, align = 'center', weight = '') => {
    Object.assign(c, { font: `${weight} 100px "Helvetica Neue", Helvetica, Arial, sans-serif`, textAlign: align, textBaseline: 'alphabetic' });
    const across = width / c.measureText(words).width;
    at(x, y, () => { c.scale(across, size / 100); c.fillText(words, 0, 0); });
  };

  const pen = { c, at, line, fill, arc, write };
  area(AREAS.back, () => etching(pen));
  area(AREAS.ring, () => {
    c.translate(0, wheelY);
    // Outlines, each around its own middle. An upside-down n is the u.
    const n = 'M-.635-.72H-.25L-.23-.55C-.12-.69 .02-.75 .18-.75C.48-.75 .635-.56 .635-.24V.72H.215V-.16C.215-.33 .15-.41 .02-.41C-.13-.41-.215-.31-.215-.12V.72H-.635z';
    const m = 'M-1.185-.72H-.8L-.78-.55C-.67-.69-.54-.75-.38-.75C-.18-.75-.02-.67 .07-.51C.19-.67 .36-.75 .56-.75C.98-.75 1.185-.57 1.185-.24V.72H.755V-.16C.755-.33 .69-.41 .56-.41C.35-.41 .215-.31 .215-.12V.72H-.215V-.16C-.215-.33-.28-.41-.41-.41C-.62-.41-.755-.31-.755-.12V.72H-1.185z';
    const e = 'M.645 .15H-.23C-.2 .35-.07 .45 .13 .45C.28 .45 .42 .41 .54 .34L.58 .65C.43 .74 .26 .78 .06 .78C-.39 .78-.65 .49-.65 .02C-.65-.45-.4-.78 .02-.78C.45-.78 .65-.45 .65-.06C.65 .02 .65 .09 .645 .15z M-.23-.13H.25C.25-.34 .17-.48 .01-.48C-.14-.48-.21-.33-.23-.13z';
    for (const [along, letter, angle] of [[-2.515, m, 0], [-0.3, e, 0], [1.365, n, 0], [3.065, n, Math.PI]]) {
      at(0, 0, () => at(0, -LABEL_RADIUS, () => fill(letter, 'evenodd'), 1, angle), 1, along / LABEL_RADIUS);
    }
    // The print has slightly soft corners, which the thin outline gives.
    const symbol = (path) => { fill(path); line(path, 0.12); };
    at(0.035, LABEL_RADIUS, () => symbol('M-1.91-.74L-.44 0L-1.91 .74z M.56-.8H.94V.8H.56z M1.46-.8H1.84V.8H1.46z'));
    const skip = 'M-1.51-.75L-.2 0L-1.51 .75z M-.09-.66L1.1 0L-.09 .66z M1.2-.79H1.51V.79H1.2z';
    at(LABEL_RADIUS, 0, () => symbol(skip));
    at(-LABEL_RADIUS, 0, () => { c.scale(-1, 1); symbol(skip); });
  });

  area(AREAS.top, () => {
    fireWireSymbol(pen, -ASIDE);
    at(-0.37, 0, () => { // centered on the jack
      line('M-.83 7V6.35A1.2 1.2 0 0 1 1.57 6.35V7', 0.15);
      line('M-.34 6.55V7.35 M1.08 6.55V7.35', 0.36, 'round');
    });
    c.translate((RIDGE[0] + RIDGE[1]) / 2 - 11.6, 0); // the bar lines up with the ridge of the Hold switch
    line('M11.6 5.1V7.65', 0.36);
    // HOLD
    line('M13.08 5.9V6.97 M13.83 5.9V6.97 M13.08 6.42H13.83 M15.55 5.9V6.87H16.13 M16.36 6H16.7A.43 .43 0 0 1 16.7 6.87H16.36z', 0.2);
    c.lineWidth = 0.2; c.beginPath(); c.ellipse(14.68, 6.435, 0.5, 0.45, 0, 0, 7); c.stroke();
  });
  return canvas;
}
