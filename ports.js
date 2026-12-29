// The top edge: FireWire socket, headphone jack and Hold switch, in a white plate, or on the second generation each in a white frame
// of its own, with a cover over the socket. Sizes were measured from photos of real units' top edges; how deep things go is
// estimated. See section 1 of docs/ipod-1g-spec.md and of docs/ipod-2g-spec.md. The parts of the models with a dock connector are in ports3.js.
import { GENERATION, HAS_CLICK_WHEEL, HAS_DOCK, HAS_JACK_BELOW, HAS_METAL_FRONT, IS_FLAT, IS_MINI, IS_NANO, IS_NANO_2, IS_NANO_3, IS_CURVED, IS_NANO_5 } from './generation.js?v=4e8a94852a';
import { boxDistance, cap, collar, curve, dye, face, spin, straight, wall } from './shapes.js?v=4e8a94852a';
import { BODY } from './view.js?v=4e8a94852a';

const IS_SECOND = GENERATION === 2;
export const TOP = BODY.height / 2 - 0.05; // from the body's center to the plate
export const HOLD_IS_LEFT = IS_FLAT || IS_MINI;
export const HOLD_TRAVEL_MM = IS_NANO || IS_CURVED ? -1.5 : IS_NANO_3 ? -1.7 : HOLD_IS_LEFT ? -1.8 : HAS_DOCK ? 1.8 : IS_SECOND ? 1.5 : 1.7;
export const PLATE = { half: 24, back: -7.05, front: 4.15, corner: 2 };

// The fourth and the fifth nano's outline as its ends show it, and that of the plate set into each end.
export const OVAL = { halfWidth: BODY.width / 2, halfHeight: BODY.front, power: 2.75 };
export const OVAL_INSIDE = { halfWidth: 17.4, halfHeight: 2.4, power: 2.75 };

// The jack is in the middle, with the FireWire socket and the Hold slot equally far to each side, all on one line. The fifth and sixth
// generations and the mini have the Hold slot on the left and the jack on the right. The nanos' jack is in the bottom edge, on the left on the fifth, and the third one's Hold slot too.
export const JACK_X = IS_NANO_5 ? -12.4 : IS_CURVED ? 12.3 : IS_NANO_3 ? 19.7 : IS_NANO_2 ? 16.7 : IS_NANO ? 14.8 : IS_MINI ? 18.7 : IS_FLAT ? 22.9 : 0;
export const ASIDE = IS_NANO_5 ? -12.9 : IS_CURVED ? -12.75 : IS_NANO_3 ? -19.1 : IS_NANO_2 ? -13.1 : IS_NANO ? -11.1 : IS_MINI ? -14.5 : HAS_METAL_FRONT ? -16.4 : IS_FLAT ? -16.5 : HAS_DOCK ? 17.7 : IS_SECOND ? 16.2 : 15.9;
export const LINE = IS_CURVED ? 0 : IS_NANO_3 ? -0.2 : IS_NANO_2 ? 0 : IS_NANO ? -1.1 : IS_MINI ? 0 : HAS_METAL_FRONT ? -0.5 : IS_FLAT ? 0.3 : HAS_CLICK_WHEEL ? BODY.front - 8.75 : HAS_DOCK ? -1.15 : IS_SECOND ? -1.3 : -1.75;
export const JACK_LINE = IS_NANO && !IS_NANO_2 ? -0.35 : LINE;
// The second generation's openings in the steel: two boxes and a circle, all as high, each with a frame this wide.
export const OPENING = { wide: 16.2, high: 8.7, corner: 1.4, frame: 0.5 };
const SINK = IS_SECOND ? 1.9 : 0; // how deep the socket lies, under its cover
// The cover over the socket. It swings about a line near its outer end; its lip is beside the jack.
export const COVER = { box: [-23.7, -8.7, LINE - 3.75, LINE + 3.75, 0.85], lip: [-10.15, -8.8, LINE - 3.6, LINE + 3.6, 0.6], lipHeight: 0.65, hinge: [-22.9, 0.9 - TOP], opens: 100 };

// The standard 6-contact FireWire socket (IEEE 1394), in mm: the hole in its steel shell, with two corners cut off so that
// a plug fits only one way, and the tongue in it with contacts `pitch` apart. From a connector maker's drawing.
export const SOCKET = { middle: [IS_SECOND ? -14.3 : -ASIDE, LINE], wide: 11.3, high: 6.2, corner: 0.4, cut: 1.6, tongue: 6.9, core: 1.48, pitch: 2 };
export const SHELL = IS_SECOND ? 0.05 : 0.6; // the rolled front edge of the shell; on the second generation none of it shows
const DEEP = 11; // from the shell's front to the bottom of the socket: a little more than the plug's shell
// The headphone jack takes a 3.5 mm plug, 14 mm long.
const BORE = 1.8;
export const PLUG_MM = 14;
export const WELL = IS_SECOND ? OPENING.high / 2 - OPENING.frame : 3.75;
// The Hold slot, and its switch and ridge where they sit when Hold is on: left, right, back, front, corner.
export const SLOT = IS_CURVED ? [ASIDE - 2.15, ASIDE + 2.15, -1.45, 1.45, 1.4] : IS_NANO_3 ? [ASIDE - 2.5, ASIDE + 2.5, LINE - 1.7, LINE + 1.7, 1.7] : IS_NANO_2 ? [ASIDE - 5.2, ASIDE + 5.2, LINE - 1.35, LINE + 1.35, 1.35] : IS_NANO ? [ASIDE - 4.4, ASIDE + 4.4, LINE - 1.25, LINE + 1.25, 1.25] : IS_MINI ? [ASIDE - 6, ASIDE + 6, -1.8, 1.8, 1.8] : IS_FLAT ? [ASIDE - 6.15, ASIDE + 6.15, LINE - 1.65, LINE + 1.65, 1.65] : HAS_DOCK ? [ASIDE - 6.5, ASIDE + 6.5, LINE - 1.9, LINE + 1.9, 1.9] : IS_SECOND ? [ASIDE - 7.6, ASIDE + 7.6, LINE - 3.85, LINE + 3.85, 0.9] : [ASIDE - 6.275, ASIDE + 6.275, LINE - 3.7, LINE + 3.7, 1];
export const KNOB = HOLD_IS_LEFT ? [SLOT[0] + 0.1 - HOLD_TRAVEL_MM, SLOT[1] - 0.1, SLOT[2] + 0.1, SLOT[3] - 0.1, SLOT[4] - 0.1] : HAS_DOCK ? [SLOT[0] + 0.1, SLOT[1] - 1.82, LINE - 1.8, LINE + 1.8, 1.8] : IS_SECOND ? [8.75, 22.15, LINE - 3.75, LINE + 3.75, 0.8] : [9.75, 20.35, -5.36, 1.86, 0.85];
export const KNOB_UP = IS_CURVED ? 0.7 : 0.12; // how far it stands up
export const RIDGE = IS_SECOND ? [15.03, 15.87, LINE - 3.25, LINE + 3.25, 0.4] : [10.2, 10.85, -4.75, 1.25, 0.25];

// What plugs in, as measured in photos of Apple's own cables: how far each part reaches above the plate, and half its width.
export const CABLE = { shell: 10.8, wide: 7.2, high: 4.5, corner: 2.4, body: 15.3, sleeve: 24.3, ...(IS_SECOND ? { sleeveWidth: 3.4, cord: 2 } : { sleeveWidth: 4.3, cord: 2.7 }) };
export const EARPHONES = { seat: HAS_DOCK ? 0.06 : -0.95, wide: 3.05, body: 7.75, sleeve: 16.15, sleeveWidth: 1.6, cord: 1 };

export const WHITE = [0.93, 0.932, 0.925, 0];
export const CORD = [0.945, 0.945, 0.938, 0];
const CREAM = [0.88, 0.865, 0.82, 0];
const BLUSH = [0.94, 0.85, 0.79, 0];
export const ORANGE = [0.93, 0.29, 0.05, 0];
export const SHADE = [0.5, 0.49, 0.47, 0];
export const DARK = [0.1, 0.095, 0.09, 0];
export const STEEL = [0.78, 0.77, 0.74, 1];
const INSIDE = [0.68, 0.67, 0.64, 0.25]; // the shell's own metal, dull and out of the light
export const GOLD = [0.95, 0.72, 0.36, 1];
const RUBBER = [0.74, 0.73, 0.69, 0];

// Parts are built lying flat, x to the right, y to the front of the iPod, z out of the plate; this stands them up.
export const stand = (vertices) => vertices.map(([x, y, z, nx, ny, nz, ...rest]) => [x, -TOP - z, y, nx, -nz, ny, ...rest]);
// The same for the bottom edge.
export const hang = (vertices) => vertices.map(([x, y, z, nx, ny, nz, ...rest]) => [x, TOP + z, y, nx, nz, ny, ...rest]);
export const shapeOf = ([left, right], [back, front], corner) => ({
  middle: [(left + right) / 2, (back + front) / 2], halfWidth: (right - left) / 2, halfHeight: (front - back) / 2, corner,
});
export const distanceTo = ({ middle: [x, y], ...shape }) => { const box = boxDistance(shape); return (px, py) => box(px - x, py - y); };

export function slab(across, along, [from, to], tint, corner = 0.08, round = 0.06) {
  const { middle: [x, y], ...shape } = shapeOf(across, along, corner);
  const vertices = [...wall(shape, [...straight(from, to - round), ...curve(round, to - round, round, 1)]), ...cap(shape, round, to, 1)];
  return dye(vertices.map((v) => v.with(0, v[0] + x).with(1, v[1] + y)), tint);
}

// The soft raised rim around each opening, from its edge outwards.
const lip = (width) => [[0, -0.12], [0.03, 0], [0.12, 0.14], [0.28, 0.2], [width - 0.32, 0.2], [width - 0.16, 0.14], [width - 0.05, 0.025], [width, 0]];

// Apple's 6-pin FireWire cable and the plug of its earphones, both all the way in. cords.js adds the cords.
export function plugParts() {
  const { middle, wide, high, corner, cut } = SOCKET;
  const box = distanceTo({ middle, halfWidth: wide / 2, halfHeight: high / 2, corner });
  const shell = (x, y) => Math.max(box(x, y), (x - middle[0] - wide / 2 + Math.abs(y - middle[1]) - high / 2 + cut) * Math.SQRT1_2);
  const grip = { halfWidth: CABLE.wide, halfHeight: CABLE.high, corner: CABLE.corner };
  const base = 0.3;
  const round = CABLE.corner - 0.2;
  const atSocket = (vertices) => vertices.map((v) => v.with(0, v[0] + middle[0]).with(1, v[1] + middle[1]));
  const { shell: deep, body, sleeve, sleeveWidth, cord } = CABLE;
  const cable = [
    ...dye(collar(middle, shell, [[-0.15, -deep], [-0.15, base]]), (v) => (v[2] < -DEEP / 2 ? CORD : STEEL)),
    ...dye(collar(middle, shell, [[-0.13, 1.6 - deep], [-0.13, base]]), STEEL),
    ...dye(face(middle, null, (x, y) => shell(x, y) + 0.15, -deep), CORD),
    ...slab([middle[0] - 3.8, middle[0] + 3.8], [middle[1] - 1.3, middle[1] + 1.3], [-deep - 0.03, -deep], DARK, 0.2, 0.01), // the slot for the tongue
    ...dye(atSocket([...cap(grip, 0.3, base, -1), ...wall(grip, [...curve(0.3, base + 0.3, -0.3, -1).reverse(), ...straight(base + 0.3, body - round), ...curve(round, body - round, round, 1)]), ...cap(grip, round, body, 1)]), CORD),
    ...dye(spin([[sleeveWidth, body - 0.5], [sleeveWidth - 0.4, sleeve - 0.6], [sleeveWidth - 0.6, sleeve - 0.15], [sleeveWidth - 1, sleeve], [cord - 0.1, sleeve]].reverse(), { x: middle[0], y: middle[1] }), CORD),
  ];

  const { seat, wide: thick } = EARPHONES;
  const tip = seat - PLUG_MM;
  const metal = [[0.02, 0], [0.45, 0.12], [1.5, 1.6], [1.5, 1.85], [1.15, 3], [1.2, 3.3], [1.75, 3.9], [1.75, 4.6], [1.75, 5.4], [1.75, 7.7], [1.75, 8.5], [1.75, PLUG_MM]];
  const rings = [[1.76, 4.6], [1.76, 5.4]];
  const earphones = [
    ...dye(spin(metal.map(([radius, z]) => [radius, tip + z]).reverse(), { x: JACK_X, y: JACK_LINE }), STEEL),
    ...[0, 3.1].flatMap((up) => dye(spin(rings.map(([radius, z]) => [radius, tip + z + up]).reverse(), { x: JACK_X, y: JACK_LINE }), CORD)),
    ...dye(spin([[1.7, seat], [thick - 0.15, seat], [thick, seat + 0.15], [thick, EARPHONES.body - 0.7], [thick - 0.2, EARPHONES.body - 0.2], [thick - 0.7, EARPHONES.body], [1.6, EARPHONES.body]].reverse(), { x: JACK_X, y: JACK_LINE }), CORD),
    ...dye(spin([[EARPHONES.sleeveWidth, EARPHONES.body - 0.2], [EARPHONES.sleeveWidth - 0.05, EARPHONES.sleeve - 0.2], [EARPHONES.sleeveWidth - 0.25, EARPHONES.sleeve], [EARPHONES.cord - 0.05, EARPHONES.sleeve]].reverse(), { x: JACK_X, y: JACK_LINE }), CORD),
  ];
  return { cable: { kind: 'plug', vertices: stand(cable) }, earphones: { kind: 'plug', vertices: (HAS_JACK_BELOW ? hang : stand)(earphones) } };
}

export function portParts() {
  const jack = [0, LINE];
  const round = (radius) => (x, y) => Math.hypot(x - jack[0], y - jack[1]) - radius;
  const slotShape = shapeOf(SLOT.slice(0, 2), SLOT.slice(2, 4), SLOT[4]);
  const slot = distanceTo(slotShape);
  const { middle, wide, high, corner, cut } = SOCKET;
  const socketBox = distanceTo({ middle, halfWidth: wide / 2, halfHeight: high / 2, corner });
  const socket = (x, y) => Math.max(socketBox(x, y), (x - middle[0] - wide / 2 + Math.abs(y - middle[1]) - high / 2 + cut) * Math.SQRT1_2);

  const { wide: openWide, high: openHigh, corner: openCorner, frame } = OPENING;
  const opening = (x) => distanceTo({ middle: [x, LINE], halfWidth: openWide / 2, halfHeight: openHigh / 2, corner: openCorner });
  const tray = (x, y) => opening(-ASIDE)(x, y) + frame;
  const frames = () => [[[-ASIDE, LINE], opening(-ASIDE)], [jack, round(openHigh / 2)], [slotShape.middle, opening(ASIDE)]].flatMap(([center, edge]) => [
    ...dye(collar(center, edge, [[-frame, -0.12], [0.08 - frame, 0.03], [0.1 - frame, 0.05], [-0.1, 0.05], [-0.08, 0.03], [0, -0.12], [0, -0.6]]), WHITE),
    ...dye(collar(center, edge, [[0, -0.5], [0.1, -0.5], [0.1, -0.06]]), DARK), // the thin gap between frame and steel
  ]);
  const trayParts = () => [
    ...dye(collar([-ASIDE, LINE], tray, [[0, -SINK], [0, -0.12]]), CREAM),
    ...dye(face(middle, (x, y) => socket(x, y) - SHELL, tray, -SINK), CREAM),
  ];

  const outline = distanceTo(shapeOf([-PLATE.half, PLATE.half], [PLATE.back, 8], PLATE.corner));
  const plate = (x, y) => Math.max(outline(x, y), y - PLATE.front);
  const cell = (center, hole, left, right) => face(center, hole, (x, y) => Math.max(plate(x, y) + 0.1, x - right, left - x), 0,
    [left, right].flatMap((x) => [[x, PLATE.back + 0.1], [x, PLATE.front - 0.1]]));
  const holes = [[middle, (x, y) => socket(x, y) - SHELL, 0.85, -40, -6.6], [jack, round(WELL), 0.85, -6.6, 6.6], [slotShape.middle, slot, 0.9, 6.6, 40]];

  const plateParts = [
    ...(IS_SECOND ? [...frames(), ...trayParts()] : dye([
      ...holes.flatMap(([center, hole, width, left, right]) => [
        ...cell(center, (x, y) => hole(x, y) - width, Math.max(left, 0.1 - PLATE.half), Math.min(right, PLATE.half - 0.1)),
        ...collar(center, hole, lip(width)),
      ]),
      ...collar([0, -1.5], plate, [[0, -1.2], [0, -0.1], [-0.03, -0.03], [-0.1, 0]].reverse()),
    ], WHITE)),
    // The well around the jack.
    ...dye(collar(jack, round(WELL), [[-0.3, -5], [-0.12, -2.6], [0, -0.12]]), (v) => (v[2] < -2 ? [0.5, 0.46, 0.4, 0] : CREAM)),
    // The Hold slot. A flat orange stripe near its right end reflects faintly in the foot of the wall beside it.
    ...dye(collar(slotShape.middle, slot, [[0.05, -1.2], [0.05, -0.8], [0, -0.12]]), (v) => (v[2] > -1 ? WHITE : v[0] > SLOT[1] - 0.8 ? BLUSH : SHADE)),
    ...dye(face(slotShape.middle, null, (x, y) => slot(x, y) - 0.06, -1.2), WHITE),
    ...slab(IS_SECOND ? [22.1, 23.5] : [20.1, 21.3], IS_SECOND ? [LINE - 3.6, LINE + 3.6] : [-5.2, 1.7], [-1.3, -1.18], ORANGE, 0.5, 0.01),
  ];

  // The jack stands on the board: a plain white ring on a wider foot, which is open towards the back.
  const housing = distanceTo(shapeOf([jack[0] - 3.4, jack[0] + 3.4], [LINE - 3.45, LINE + 4.1], 0.3));
  const where = { x: jack[0], y: jack[1] };
  const jackParts = [
    ...dye(face(jack, round(BORE + 0.2), housing, -5), [0.42, 0.39, 0.34, 0]),
    ...dye(spin([[2.88, -5], [2.88, -3.1], [2.78, -3], [2.6, -2.95]].reverse(), { ...where, from: -71, to: 251, gap: 0.01 }), WHITE),
    // Its hole is as white as the rest and only gets darker with depth.
    ...dye(spin([[2.6, -5], [2.6, -1.2], [2.54, -1.02], [2.4, -0.95], [BORE + 0.2, -0.95], [BORE + 0.05, -1.02], [BORE, -1.2], [BORE, -3], [BORE, -7], [BORE, -PLUG_MM]].reverse(), where),
      (v) => (Math.hypot(v[0] - jack[0], v[1] - jack[1]) > BORE + 0.01 || v[2] > -2 ? WHITE : v[2] > -4 ? [0.72, 0.71, 0.68, 0] : v[2] > -8 ? [0.4, 0.39, 0.37, 0] : DARK)),
    ...dye(face(jack, null, round(BORE), -PLUG_MM), DARK),
    ...dye(collar(jack, housing, [[0, -5], [0, -PLUG_MM - 0.2]].reverse()), DARK),
    ...slab([jack[0] - 3.4, jack[0] + 3.4], [LINE - 3.45, LINE + 4.1], [-PLUG_MM - 0.3, -PLUG_MM - 0.1], DARK, 0.3),
    ...slab([jack[0] - 0.74, jack[0] + 0.74], [jack[1] - 3.4, jack[1] - 2.62], [-5, -3.1], DARK),
    // The contacts: one shows in the hole's back wall, two stand beside the ring.
    ...slab([jack[0] - 0.6, jack[0] + 0.6], [jack[1] - 1.9, jack[1] - 1.66], [-3.5, -2.2], DARK),
    ...slab([jack[0] - 0.45, jack[0] + 0.45], [jack[1] - 1.9, jack[1] - 1.55], [-3.4, -2.4], STEEL),
    ...[-1, 1].flatMap((side) => slab([jack[0] + side * 2.9 - 0.25, jack[0] + side * 2.9 + 0.25], [jack[1] - 0.8, jack[1] + 0.8], [-5, -2.6], STEEL)),
  ];

  // The tongue: a thin core with four ribs, and three contacts on each face of it, between the ribs.
  const [left, top] = SOCKET.middle;
  const beside = (x, half) => [left + x - half, left + x + half];
  const ribs = [[-3.05, 0.4], [-1, 0.33], [1, 0.33], [3.05, 0.4]].flatMap(([x, half]) => slab(beside(x, half), [top - 0.94, top + 0.94], [-DEEP, -1.22], WHITE, 0.1, 0.12));
  const contacts = [-SOCKET.pitch, 0, SOCKET.pitch].flatMap((x) => [-1, 1].flatMap((side) =>
    slab(beside(x, 0.42), [top + side * 0.77 - 0.11, top + side * 0.77 + 0.11], [-DEEP, -1.45], GOLD, 0.06, 0.1)));
  // On both long walls of the shell, two springs that hold the plug, with the cuts beside them.
  const springs = [-1, 1].flatMap((side) => {
    const at = (height) => [top + side * (SOCKET.high / 2 - height), top + side * SOCKET.high / 2].sort((a, b) => a - b);
    return [
      ...[-4.05, -1.55, 1.55, 4.05].flatMap((x) => slab(beside(x, 0.25), at(0.04), [-6.5, -1.3], DARK, 0.01, 0.01)),
      ...[-2.8, 2.8].flatMap((x) => slab(beside(x, 0.95), at(0.12), [-6.5, -2.2], INSIDE, 0.05, 0.1)),
    ];
  });
  const firewire = [
    ...dye(collar(SOCKET.middle, socket, [[0, -DEEP], [0, -1.01], ...(IS_SECOND ? [[0, 0], [SHELL, 0]] : [[0, -0.3], [0.04, -0.14], [0.14, -0.03], [0.3, 0], [0.46, -0.03], [0.56, -0.14], [SHELL, -0.3], [SHELL, -DEEP]])]), (v) => (v[2] < -1 ? INSIDE : STEEL)),
    ...dye(face(SOCKET.middle, null, socket, -DEEP), INSIDE),
    ...slab([left - 4, left + 4], [top - 0.75, top + 0.75], [-DEEP, 0.1 - DEEP], DARK, 0.05, 0.02),
    ...slab([left - SOCKET.tongue / 2 + 0.1, left + SOCKET.tongue / 2 - 0.1], [top - SOCKET.core / 2, top + SOCKET.core / 2], [-DEEP, -1.3], WHITE, 0.08, 0.1),
    ...ribs, ...contacts, ...springs,
  ];

  const knob = [
    ...slab(KNOB.slice(0, 2), KNOB.slice(2, 4), [-1.2, 0.12], WHITE, KNOB[4], 0.2),
    ...slab([KNOB[0] - 0.05, KNOB[1] + 0.05], [KNOB[2] - 0.05, KNOB[3] + 0.05], [-1.25, -1.1], SHADE, 0.9, 0.02), // the shadow at its foot
    ...slab(RIDGE.slice(0, 2), RIDGE.slice(2, 4), [0, 0.4], WHITE, RIDGE[4], 0.24),
  ];
  const [box, lipBox] = [COVER.box, COVER.lip];
  const under = [[box[0] + 0.3, box[1] - 0.3], [box[2] + 0.3, box[3] - 0.3]];
  const cover = () => [
    ...slab(box.slice(0, 2), box.slice(2, 4), [-1, 0.08], WHITE, box[4], 0.15),
    ...slab(lipBox.slice(0, 2), lipBox.slice(2, 4), [0, COVER.lipHeight], WHITE, lipBox[4], 0.3),
    ...slab(...under, [-1.7, -1], RUBBER, 0.7, 0.05),
    ...dye(face(shapeOf(...under).middle, null, distanceTo(shapeOf(...under, 0.7)), -1.7), RUBBER), // its underside shows when it is open
    ...dye(face(shapeOf(...under).middle, null, distanceTo(shapeOf(box.slice(0, 2), box.slice(2, 4), box[4])), -1), WHITE),
  ];
  return {
    ...(IS_SECOND && { cover: { kind: 'fitting', vertices: stand(cover()) } }), // drawn shut
    ports: { kind: 'fitting', vertices: stand(plateParts) },
    firewire: { kind: 'fitting', vertices: stand(firewire.map((v) => v.with(2, v[2] - SINK))) },
    jack: { kind: 'fitting', vertices: stand(jackParts) },
    hold: { kind: 'fitting', vertices: stand(knob) }, // drawn where it sits when Hold is on
  };
}
