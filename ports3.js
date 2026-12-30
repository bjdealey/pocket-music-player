// The openings of the models with a dock connector: on the top edge the remote's socket, which the last two lack, the headphone jack and the
// Hold slot, each set straight into the steel, and on the bottom edge the dock connector with its cable. See section 1 of docs/ipod-3g-spec.md
// and of the later ones.
import { HAS_CLICK_WHEEL, HAS_JACK_BELOW, IS_BLACK, IS_FLAT, IS_MINI, IS_NANO, IS_NANO_2, IS_NANO_3, IS_CURVED, IS_NANO_5, IS_TUBE } from './generation.js?v=773474a659';
import { CORD, DARK, GOLD, HOLD_IS_LEFT, JACK_LINE, JACK_X, KNOB, KNOB_UP, LINE, ORANGE, PLUG_MM, SHADE, SLOT, STEEL, WHITE, distanceTo, hang, shapeOf, slab, stand } from './ports.js?v=773474a659';
import { cap, collar, curve, dye, face, ovalDistance, ovalHeight, spin, straight, wall } from './shapes.js?v=773474a659';

const GRAY = [0.6, 0.61, 0.635, 0];
const IN_PLATE = IS_TUBE || HAS_JACK_BELOW; // openings cut into one flat plate, or a tube's cap
// The tints that differ between colors. The parts hold only which one they have, as -1, -2 and so on, and the shader looks it up in the
// list below, so that a color can change without building the parts again.
export const [CAP, FRAME, SWITCH, FRAME_BELOW, BORE, BORE_ABOVE] = [-1, -2, -3, -4, -5, -6].map((place) => [place, 0, 0, 0]);
export function fittingTints() {
  // From the fifth on, black ones have black frames and a black Hold switch. The fourth's stay white.
  const cap = IS_CURVED ? (IS_BLACK ? [0.13, 0.13, 0.135, 0] : [0.8, 0.795, 0.78, 0]) : IS_NANO_2 && IS_BLACK ? [0.07, 0.07, 0.075, 0] : WHITE;
  const [frame, holdSwitch] = IS_CURVED ? [cap, [0.74, 0.74, 0.745, 0.6]] : IS_NANO_3 ? [[0.72, 0.725, 0.73, 0], [0.8, 0.805, 0.81, 0]] : IS_NANO_2 ? [cap, IS_BLACK ? [0.1, 0.1, 0.105, 0] : [0.9, 0.9, 0.895, 0]] : IS_NANO ? [[0.665, 0.66, 0.65, 0], [0.86, 0.86, 0.865, 0]] : IS_MINI ? [GRAY, GRAY] : IS_FLAT && IS_BLACK ? [[0.07, 0.07, 0.072, 0], [0.09, 0.09, 0.092, 0]] : [WHITE, GRAY];
  const bore = cap === WHITE ? DARK : [0.02, 0.02, 0.02, 0];
  return [cap, frame, holdSwitch, frame === WHITE ? SHADE : frame, bore, frame === WHITE ? SHADE : bore].flat();
}
export const REMOTE = IS_MINI ? { middle: [11.8, LINE], wide: 5.8, high: 2.9, rim: 0.3 } : { middle: [-6.65, LINE], wide: 6.8, high: 3.5, rim: 0.75 };
// The mini's remote socket and jack lie in one gray plate, level with the white cap around it.
export const PLATE_MINI = { middle: [14.85, LINE], wide: 13.1, high: 5.2 };
// The first nano's jack and dock connector lie side by side in one, on the bottom edge.
export const PLATE_NANO = { middle: [0, JACK_LINE], wide: 34, high: 4.5, corner: 1 };
// The third nano's three openings lie in a dull metal strip, which takes the place of the steel there and follows its curve.
export const STRIP = { middle: [0, 2], wide: 47, high: 8.6, corner: 1.8 };
export const JACK = IS_CURVED ? { radius: 1.85, bore: 1.75 } : IS_NANO_3 ? { radius: 1.9, bore: 1.75 } : IS_NANO ? { radius: 1.85, bore: 1.8 } : IS_MINI ? { radius: 2.1, bore: 1.8 } : IS_FLAT ? { radius: 2.4, bore: 1.85 } : { radius: 2.6, bore: 1.8 };
export const DOCK = IS_CURVED ? { middle: [IS_NANO_5 ? 4 : -3.85, LINE], wide: 21.4, high: 2.8, corner: 0.5, rim: 0.1 } : IS_NANO_3 ? { middle: [0, LINE], wide: 23.4, high: 3.1, corner: 0.5, rim: 0.35 } : IS_NANO_2 ? { middle: [-6.6, LINE], wide: 21.4, high: 2.6, corner: 0.6, rim: 0.1 } : IS_NANO ? { middle: [-4.5, JACK_LINE], wide: 22.6, high: 2.7, corner: 0.6, rim: 0.1 } : IS_MINI ? { middle: [0, LINE], wide: 22.4, high: 2.9, corner: 0.9, rim: 0.1 } : IS_FLAT ? { middle: [0, LINE], wide: 23, high: 4, corner: 1.2, rim: 0.7 } : { middle: [0, HAS_CLICK_WHEEL ? LINE + 0.15 : -0.9], wide: 24.2, high: 4.4, corner: 1.5, rim: 0.95 };
// The plug of Apple's dock connector to FireWire cable, as CABLE in ports.js: how far each part reaches, and half its width.
export const DOCK_CABLE = { shell: 5.5, wide: 13, high: 3.1, corner: 1.4, body: 17.5, sleeve: 27, sleeveWidth: 2.5, cord: 1.6 };
const DEEP = 6.5; // estimated

const pill = ({ middle, wide, high, corner = high / 2 }) => distanceTo({ middle, halfWidth: wide / 2, halfHeight: high / 2, corner });
// A frame with a soft edge that lines an opening down to its floor, and the thin dark gap between it and the steel.
// The openings in a plate only have a wall.
const lined = (middle, edge, rim, deep, tint = FRAME) => IN_PLATE ? dye(collar(middle, edge, [[-rim, -deep], [-rim, -0.1], [0.03 - rim, -0.03], [0.1 - rim, 0], ...(rim > 0.1 ? [[0, 0]] : [])]), tint) : [
  ...dye(collar(middle, edge, [[-rim, -deep], [-rim, -0.12], [0.03 - rim, -0.03], [0.12 - rim, 0.05], [-0.12, 0.05], [-0.03, 0], [0, -0.1], [0, -0.6]]), (v) => (v[2] < -2 ? FRAME_BELOW : FRAME)),
  ...dye(collar(middle, edge, [[0, -0.5], [0.1, -0.5], [0.1, -0.06]]), DARK),
];

export function dockPorts() {
  const remote = pill(REMOTE);
  const jack = [JACK_X, JACK_LINE];
  const round = (radius) => (x, y) => Math.hypot(x - jack[0], y - jack[1]) - radius;
  const slotShape = shapeOf(SLOT.slice(0, 2), SLOT.slice(2, 4), SLOT[4]);
  const slot = distanceTo(slotShape);
  const [remoteX] = REMOTE.middle;
  const remoteParts = () => [
    ...lined(REMOTE.middle, remote, REMOTE.rim, 3),
    ...dye(face(REMOTE.middle, null, (x, y) => remote(x, y) + REMOTE.rim, -3), SHADE),
    ...[-1.1, 1.1].flatMap((x) => [-0.55, 0.55].flatMap((y) => slab([remoteX + x - 0.55, remoteX + x + 0.55], [LINE + y - 0.22, LINE + y + 0.22], [-3, -1.6], GOLD, 0.05))),
  ];
  const end = HOLD_IS_LEFT ? [SLOT[0] + 1.2, (x) => x - SLOT[0] - (IS_CURVED ? 1.75 : 2.6)] : [SLOT[1] - 1.2, (x) => SLOT[1] - 2.6 - x];
  const top = [
    ...(IS_FLAT ? [] : remoteParts()),
    ...(IS_MINI ? plateMini() : []),
    // The Hold slot: steel sides, and an orange end that shows when the switch is on.
    ...dye(collar(slotShape.middle, slot, [[0, -1.2], [0, -0.1], [0.1, 0]]), IS_TUBE ? CAP : IS_NANO_3 ? FRAME : STEEL),
    ...dye(face(slotShape.middle, null, slot, -1.2), IS_TUBE ? CAP : SHADE),
    ...dye(face([end[0], LINE], null, (x, y) => Math.max(slot(x, y), end[1](x)), -1.1), ORANGE),
  ];
  const jackParts = [
    ...lined(jack, round(JACK.radius), JACK.radius - JACK.bore, 2),
    ...dye(collar(jack, round(JACK.bore), [[0, -PLUG_MM], [0, -5], [0, -2]]), (v) => (v[2] > -3 ? BORE_ABOVE : BORE)),
    ...dye(face(jack, null, round(JACK.bore), -PLUG_MM), BORE),
  ];

  // The dock connector: a tongue with 30 contacts, half a millimetre apart, in a black well.
  const dock = pill(DOCK);
  const [dockX, dockY] = DOCK.middle;
  const connector = [
    ...lined(DOCK.middle, dock, DOCK.rim, 1.2, HAS_JACK_BELOW ? FRAME : WHITE),
    ...dye(collar(DOCK.middle, (x, y) => dock(x, y) + DOCK.rim, [[0, -DEEP], [0, -1.2]]), DARK),
    ...dye(face(DOCK.middle, null, (x, y) => dock(x, y) + DOCK.rim, -DEEP), DARK),
    ...slab([dockX - 8.6, dockX + 8.6], [dockY - 0.75, dockY - 0.05], [-DEEP, -1.4], [0.2, 0.2, 0.21, 0], 0.1),
    ...Array.from({ length: 30 }, (_, i) => dockX + (i - 14.5) * 0.5).flatMap((x) => slab([x - 0.13, x + 0.13], [dockY - 0.1, dockY + 0.03], [-DEEP, -1.7], [0.55, 0.53, 0.5, 0.6], 0.03, 0.02)),
    ...[-1, 1].flatMap((side) => slab([dockX + side * 10.2 - 0.35, dockX + side * 10.2 + 0.35], [dockY - 0.9, dockY - 0.4], [-DEEP, -1.5], STEEL, 0.05)), // the springs that catch the plug
  ];
  return {
    ports: { kind: 'fitting', vertices: (IS_NANO_3 ? hang : stand)(top) },
    jack: { kind: 'fitting', vertices: (HAS_JACK_BELOW ? hang : stand)(jackParts) },
    hold: { kind: 'fitting', vertices: (IS_NANO_3 ? hang : stand)(slab(KNOB.slice(0, 2), KNOB.slice(2, 4), [-1.2, KNOB_UP], SWITCH, KNOB[4], 0.2)) }, // drawn where it sits when Hold is on
    dock: { kind: 'fitting', vertices: hang(IS_NANO && !IS_NANO_2 ? [...connector, ...plateNano()] : connector) },
  };
}

// The faces of a tube's two caps around their openings. The mini's upper one leaves room for a gray plate. "shape" is the inside of the tube.
export function tubeCaps(shape) {
  const edge = IS_CURVED ? ovalDistance(shape) : distanceTo({ middle: [0, 0], ...shape });
  // One hole for each half of a face: left or right of "at".
  const halves = (outer, at, high, holes) => holes.flatMap(([middle, hole], i) => face(middle, hole, (x, y) => Math.max(outer(x, y), i ? at - x : x - at), 0, [[at, -high], [at, high]]));
  const [slot, plate] = [shapeOf(SLOT.slice(0, 2), SLOT.slice(2, 4), SLOT[4]), pill(PLATE_MINI)];
  const [x] = DOCK.middle;
  const aroundSlot = (px, py) => distanceTo(slot)(px, py) - 0.1;
  const between = IS_NANO_5 ? -8.6 : IS_CURVED ? 8.65 : 9.5;
  const below = [[DOCK.middle, pill(DOCK)], [[JACK_X, JACK_LINE], aroundJack]];
  if (IS_NANO_2 || IS_CURVED) return [
    ...stand(face(slot.middle, aroundSlot, edge, 0)),
    ...hang(halves(edge, between, IS_CURVED ? ovalHeight(shape, between) : shape.halfHeight, IS_NANO_5 ? below.reverse() : below)),
  ];
  return [
    ...stand(halves(edge, 0, shape.halfHeight, [[slot.middle, aroundSlot], [PLATE_MINI.middle, plate]])),
    ...hang(face([x, LINE], pill(DOCK), edge, 0)),
  ];
}
// A plate around two openings, given as the middle and edge of each, from left to right. "at" is where the two halves of the plate meet.
const plateOf = (shape, at, holes) => {
  const plate = pill(shape);
  const [, y] = shape.middle;
  const corners = [[at, y - shape.high / 2], [at, y + shape.high / 2]];
  return holes.flatMap(([middle, hole], i) => face(middle, hole, (px, py) => Math.max(plate(px, py), i ? at - px : px - at), 0, corners));
};
const aroundJack = (x, y) => Math.hypot(x - JACK_X, y - JACK_LINE) - JACK.radius;
const plateMini = () => dye(plateOf(PLATE_MINI, (REMOTE.middle[0] + REMOTE.wide / 2 + JACK_X - JACK.radius) / 2, [[REMOTE.middle, pill(REMOTE)], [[JACK_X, LINE], aroundJack]]), GRAY);
const plateNano = () => dye([
  ...plateOf(PLATE_NANO, 9.5, [[DOCK.middle, pill(DOCK)], [[JACK_X, JACK_LINE], aroundJack]]),
  ...collar(PLATE_NANO.middle, pill(PLATE_NANO), [[0, -0.6], [0, 0]].reverse()),
], FRAME);

export function dockCable() {
  const { shell, wide, high, corner, body, sleeve, sleeveWidth, cord } = DOCK_CABLE;
  const [x, y] = DOCK.middle;
  const placed = (vertices) => vertices.map((v) => v.with(0, v[0] + x).with(1, v[1] + y));
  const grip = { halfWidth: wide, halfHeight: high, corner };
  const [base, round] = [0.3, 1];
  const [mark, front] = [(base + body) / 2 + 0.5, y + high]; // the outline of a dock connector, printed on the side that faces forward
  const printed = (across, along) => slab([x + across[0], x + across[1]], [front - 0.02, front + 0.015], along, [0.5, 0.5, 0.51, 0], 0.005, 0.005);
  // Rings run round the sleeve, so that it bends without kinking.
  const rings = Array.from({ length: 7 }, (_, i) => body + 0.9 + i * 1.2).flatMap((z) => [[sleeveWidth, z - 0.45], [sleeveWidth, z + 0.3], [sleeveWidth - 0.5, z + 0.35], [sleeveWidth - 0.5, z + 0.7]]);
  return { kind: 'plug', vertices: hang([
    ...slab([x - 10.6, x + 10.6], [y - 1.1, y + 1.1], [-shell, base], STEEL, 0.3),
    ...slab([x - 9, x + 9], [y - 0.75, y + 0.85], [-shell - 0.02, -shell + 0.2], DARK, 0.2, 0.01),
    ...dye(placed([...cap(grip, 0.3, base, -1), ...wall(grip, [...curve(0.3, base + 0.3, -0.3, -1).reverse(), ...straight(base + 0.3, body - round), ...curve(round, body - round, round, 1)]), ...cap(grip, round, body, 1)]), CORD),
    ...printed([-2.4, 2.4], [mark - 1, mark - 0.8]), ...printed([-2.4, 2.4], [mark + 0.8, mark + 1]),
    ...printed([-2.4, -2.2], [mark - 1, mark + 1]), ...printed([2.2, 2.4], [mark - 1, mark + 1]), ...printed([-1.4, 1.4], [mark - 0.1, mark + 0.1]),
    ...dye(spin([[sleeveWidth, body - 0.2], ...rings, [cord - 0.1, sleeve]].reverse(), { x, y }), CORD),
  ]) };
}
