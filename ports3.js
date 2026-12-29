// The openings of the models with a dock connector: on the top edge the remote's socket, which the last two lack, the headphone jack and the
// Hold slot, each set straight into the steel, and on the bottom edge the dock connector with its cable. See section 1 of docs/ipod-3g-spec.md
// and of the later ones.
import { HAS_CLICK_WHEEL, HAS_COLOR, IS_BLACK } from './generation.js?v=a37ae22280';
import { CORD, DARK, GOLD, JACK_X, KNOB, LINE, ORANGE, PLUG_MM, SHADE, SLOT, STEEL, TOP, WHITE, distanceTo, shapeOf, slab, stand } from './ports.js?v=a37ae22280';
import { cap, collar, curve, dye, face, spin, straight, wall } from './shapes.js?v=a37ae22280';

// From the fifth on, black ones have black frames and a black Hold switch. The fourth's stay white.
const [FRAME, SWITCH] = HAS_COLOR && IS_BLACK ? [[0.07, 0.07, 0.072, 0], [0.09, 0.09, 0.092, 0]] : [WHITE, [0.6, 0.61, 0.635, 0]];
export const REMOTE = { middle: [-6.65, LINE], wide: 6.8, high: 3.5, rim: 0.75 };
export const JACK = HAS_COLOR ? { radius: 2.4, bore: 1.85 } : { radius: 2.6, bore: 1.8 };
export const DOCK = HAS_COLOR ? { middle: [0, LINE], wide: 23, high: 4, corner: 1.2, rim: 0.7 } : { middle: [0, HAS_CLICK_WHEEL ? -1.35 : -0.9], wide: 24.2, high: 4.4, corner: 1.5, rim: 0.95 };
// The plug of Apple's dock connector to FireWire cable, as CABLE in ports.js: how far each part reaches, and half its width.
export const DOCK_CABLE = { shell: 5.5, wide: 13, high: 3.1, corner: 1.4, body: 17.5, sleeve: 27, sleeveWidth: 2.5, cord: 1.6 };
const DEEP = 6.5; // estimated

// As "stand" in ports.js, for the bottom edge.
const hang = (vertices) => vertices.map(([x, y, z, nx, ny, nz, ...rest]) => [x, TOP + z, y, nx, nz, ny, ...rest]);
const pill = ({ middle, wide, high, corner = high / 2 }) => distanceTo({ middle, halfWidth: wide / 2, halfHeight: high / 2, corner });
// A frame with a soft edge that lines an opening down to its floor, and the thin dark gap between it and the steel.
const lined = (middle, edge, rim, deep) => [
  ...dye(collar(middle, edge, [[-rim, -deep], [-rim, -0.12], [0.03 - rim, -0.03], [0.12 - rim, 0.05], [-0.12, 0.05], [-0.03, 0], [0, -0.1], [0, -0.6]]), (v) => (v[2] < -2 && FRAME === WHITE ? SHADE : FRAME)),
  ...dye(collar(middle, edge, [[0, -0.5], [0.1, -0.5], [0.1, -0.06]]), DARK),
];

export function dockPorts() {
  const remote = pill(REMOTE);
  const jack = [JACK_X, LINE];
  const round = (radius) => (x, y) => Math.hypot(x - jack[0], y - jack[1]) - radius;
  const slotShape = shapeOf(SLOT.slice(0, 2), SLOT.slice(2, 4), SLOT[4]);
  const slot = distanceTo(slotShape);
  const [remoteX] = REMOTE.middle;
  const remoteParts = () => [
    ...lined(REMOTE.middle, remote, REMOTE.rim, 3),
    ...dye(face(REMOTE.middle, null, (x, y) => remote(x, y) + REMOTE.rim, -3), SHADE),
    ...[-1.1, 1.1].flatMap((x) => [-0.55, 0.55].flatMap((y) => slab([remoteX + x - 0.55, remoteX + x + 0.55], [LINE + y - 0.22, LINE + y + 0.22], [-3, -1.6], GOLD, 0.05))),
  ];
  const end = HAS_COLOR ? [SLOT[0] + 1.2, (x) => x - SLOT[0] - 2.6] : [SLOT[1] - 1.2, (x) => SLOT[1] - 2.6 - x];
  const top = [
    ...(HAS_COLOR ? [] : remoteParts()),
    // The Hold slot: steel sides, and an orange end that shows when the switch is on.
    ...dye(collar(slotShape.middle, slot, [[0, -1.2], [0, -0.1], [0.1, 0]]), STEEL),
    ...dye(face(slotShape.middle, null, slot, -1.2), SHADE),
    ...dye(face([end[0], LINE], null, (x, y) => Math.max(slot(x, y), end[1](x)), -1.1), ORANGE),
  ];
  const jackParts = [
    ...lined(jack, round(JACK.radius), JACK.radius - JACK.bore, 2),
    ...dye(collar(jack, round(JACK.bore), [[0, -PLUG_MM], [0, -5], [0, -2]]), (v) => (v[2] > -3 && FRAME === WHITE ? SHADE : DARK)),
    ...dye(face(jack, null, round(JACK.bore), -PLUG_MM), DARK),
  ];

  // The dock connector: a tongue with 30 contacts, half a millimetre apart, in a black well.
  const dock = pill(DOCK);
  const [dockX, dockY] = DOCK.middle;
  const connector = [
    ...lined(DOCK.middle, dock, DOCK.rim, 1.2),
    ...dye(collar(DOCK.middle, (x, y) => dock(x, y) + DOCK.rim, [[0, -DEEP], [0, -1.2]]), DARK),
    ...dye(face(DOCK.middle, null, (x, y) => dock(x, y) + DOCK.rim, -DEEP), DARK),
    ...slab([dockX - 8.6, dockX + 8.6], [dockY - 0.75, dockY - 0.05], [-DEEP, -1.4], [0.2, 0.2, 0.21, 0], 0.1),
    ...Array.from({ length: 30 }, (_, i) => dockX + (i - 14.5) * 0.5).flatMap((x) => slab([x - 0.13, x + 0.13], [dockY - 0.1, dockY + 0.03], [-DEEP, -1.7], [0.55, 0.53, 0.5, 0.6], 0.03, 0.02)),
    ...[-1, 1].flatMap((side) => slab([dockX + side * 10.2 - 0.35, dockX + side * 10.2 + 0.35], [dockY - 0.9, dockY - 0.4], [-DEEP, -1.5], STEEL, 0.05)), // the springs that catch the plug
  ];
  return {
    ports: { kind: 'fitting', vertices: stand(top) },
    jack: { kind: 'fitting', vertices: stand(jackParts) },
    hold: { kind: 'fitting', vertices: stand(slab(KNOB.slice(0, 2), KNOB.slice(2, 4), [-1.2, 0.12], SWITCH, KNOB[4], 0.2)) }, // drawn where it sits when Hold is on
    dock: { kind: 'fitting', vertices: hang(connector) },
  };
}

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
