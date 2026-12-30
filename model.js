// Builds the body's parts in millimetres, at sizes measured from photos of real units.
import { HAS_CLICK_WHEEL, HAS_DOCK, HAS_JACK_BELOW, HAS_METAL_FRONT, IS_FLAT, IS_MINI, IS_NANO, IS_NANO_2, IS_NANO_3, IS_CURVED, IS_NANO_5, IS_PHOTO, IS_TUBE } from './generation.js?v=0acebcc8b5';
import { OVAL, OVAL_INSIDE, TOP, plugParts, portParts, stand } from './ports.js?v=0acebcc8b5';
import { CAP, dockCable, dockPorts, tubeCaps } from './ports3.js?v=0acebcc8b5';
import { band, bent, boxDistance, curve, dome, dye, cap, face, outline, ovalEdge, range, spin, straight, surface, wall } from './shapes.js?v=0acebcc8b5';
import { BODY } from './view.js?v=0acebcc8b5';

// Offsets are from the body's center. See section 1 of docs/ipod-1g-spec.md.
// Everything on the front is centered. The clear margin beside the ring equals the one above the window, 5.1 mm.
export const CORNER = IS_TUBE ? 0 : IS_NANO ? 4.3 : IS_NANO_3 ? 4.6 : HAS_METAL_FRONT ? 6.7 : 6;
// For the tubes, the size across and the depth give the shape: how round the sides are, and how thick the metal is.
export const TUBE = IS_NANO_2 ? { corner: 3.1, thick: 0.45 } : { corner: 5.9, thick: 0.5 };
export const LAYOUT = IS_MINI ? {
  window: { width: 34.3, height: 26.4, y: -26.8, corner: 1 },
  wheel: { y: 17.1, ring: 19.2, select: 6.35 },
  screenZ: BODY.front - 1.6,
  screenBorder: 0.3,
  front: BODY.front,
} : IS_NANO_2 ? {
  window: { width: 31.7, height: 24, y: -29, corner: 0.8 },
  wheel: { y: 13.3, ring: 15.15, select: 6.6 },
  screenZ: BODY.front - 1.2,
  screenBorder: 0.9,
  front: BODY.front,
} : IS_NANO ? {
  window: { width: 31.9, height: 24.4, y: -28.5, corner: 0.8 },
  wheel: { y: 13.6, ring: 15.3, select: 6.7 },
  screenZ: BODY.front - 1.2,
  screenBorder: 0.95,
  front: BODY.front,
} : IS_NANO_3 ? {
  window: { width: 44.3, height: 32.4, y: -14.7, corner: 1 }, // 4 mm from the top and from each side
  wheel: { y: 17.4, ring: 13.45, select: 6.65 },
  screenZ: BODY.front - 1.2,
  screenBorder: 1.1,
  front: BODY.front,
} : IS_NANO_5 ? {
  window: { width: 33.3, height: 50.2, y: -17.5, corner: 0.9 },
  wheel: { y: 25.4, ring: 13.45, select: 6.45 },
  screenZ: BODY.front - 1.2,
  screenBorder: 1.6,
  front: BODY.front,
} : IS_CURVED ? {
  window: { width: 33.4, height: 43.2, y: -21, corner: 1.1 },
  wheel: { y: 21.9, ring: 14.3, select: 6.6 },
  screenZ: BODY.front - 1.2,
  screenBorder: 1.55,
  front: BODY.front, // in the middle: it curves back towards both sides
} : HAS_METAL_FRONT ? {
  window: { width: 52.6, height: 40.3, y: -27.4, corner: 1.1 },
  wheel: { y: 21.6, ring: 19.05, select: 6.95 },
  screenZ: 3.8,
  screenBorder: 0.8,
  front: BODY.front,
} : IS_FLAT ? {
  window: { width: 52, height: 39.7, y: -27.2, corner: 1 },
  wheel: { y: 21.3, ring: 19.05, select: 6.75 },
  screenZ: 3.8,
  screenBorder: 0.8,
  front: BODY.front,
} : HAS_CLICK_WHEEL ? {
  window: { width: 41.8, height: 34.4, y: -28.6, corner: 1.5 },
  wheel: { y: 20.3, ring: 21.65, select: 6.95 }, // as far from the window as from the bottom edge
  screenZ: BODY.front - 2.35,
  screenBorder: 0.9,
  front: BODY.front,
} : HAS_DOCK ? {
  window: { width: 42, height: 34.6, y: -29.1, corner: 1.5 },
  buttons: { y: -2.1, apart: 13.6, radius: 5.7 }, // four in a row
  wheel: { y: 26.3, ring: 20.05, select: 7.4 },
  screenZ: 5.5,
  screenBorder: 0.9,
  front: BODY.front, // white and clear plastic in one
} : {
  window: { width: 41.6, height: 34.3, y: -28.75, corner: 1.5 },
  wheel: { y: 18.8, ring: 25.8, inner: 20.15, select: 7.05 },
  screenZ: 7.1,
  screenBorder: 0.6, // black, around the glass of the LCD
  front: 8.8, // how far in front of the body's middle the white front lies
};
// Heights of the wheel and buttons, from the body's middle. Estimates. The shader in body.js works out shadows from the same numbers.
// The third generation has none of these: its front is one piece, and the shader draws the shallow hollows in it. On the fourth
// to seventh, the wheel and Select are flat.
export const HEIGHTS = {
  ring: { edge: 9.3, bulge: 1.25 },
  dish: { from: LAYOUT.wheel.select + 0.16, to: LAYOUT.wheel.inner - 0.28, low: 8.9 }, // rises 1 mm on the way out
  dome: { to: LAYOUT.wheel.select - 0.4, top: 9.8, drop: 0.8 },
};
const LIP = 8.62; // the back of the white front
const SEAM = 4.2; // where the steel meets the white and clear front

// A flat front with the window and wheel holes really cut out, so their edges stay smooth.
function plate(shape, z, alsoAt = []) {
  const { window: glass, wheel } = LAYOUT;
  const split = IS_MINI ? -7.9 : IS_NANO ? -9 : IS_NANO_3 ? 2.7 : IS_NANO_5 ? 9.8 : IS_CURVED ? 4.1 : IS_FLAT ? -2.5 : -9.5;
  const outer = boxDistance(shape);
  const hole = boxDistance({ halfWidth: glass.width / 2, halfHeight: glass.height / 2, y: glass.y, corner: glass.corner });
  const reach = (inside, y, angle) => {
    let length = 0;
    for (let i = 0; i < 80; i++) length -= inside(length * Math.cos(angle), y + length * Math.sin(angle));
    return length;
  };
  const piece = (y, inner, edge) => {
    // Where the two pieces meet the sides, so no corner is cut off.
    const corners = [1, -1].map((side) => (Math.atan2(split - y, side * shape.halfWidth) + 2 * Math.PI) % (2 * Math.PI));
    const angles = [...range(720).map((part) => part * 2 * Math.PI), ...corners, ...alsoAt.map(([px, py]) => (Math.atan2(py - y, px) + 2 * Math.PI) % (2 * Math.PI))].sort((a, b) => a - b);
    return surface([inner, edge], angles, (inside, angle) => {
      const length = reach(inside, y, angle);
      return [length * Math.cos(angle), y + length * Math.sin(angle), z, 0, 0, 1];
    });
  };
  return [
    ...piece(glass.y, hole, (x, y) => Math.max(outer(x, y), y - split - 0.01)),
    ...piece(wheel.y, (x, y) => Math.hypot(x, y - wheel.y) - wheel.ring - 0.12, (x, y) => Math.max(outer(x, y), split - y)),
  ];
}

// The clear front covers the window and is cut only for the wheel.
function clearFront(box, z) {
  const { wheel } = LAYOUT;
  const outer = boxDistance({ halfWidth: box.halfWidth - 0.45, halfHeight: box.halfHeight - 0.45, corner: box.corner - 0.45 });
  return surface([0, 1], range(720).map((part) => part * 2 * Math.PI), (edge, angle) => {
    let length = wheel.ring + 0.12;
    if (edge) for (let i = 0, step; i < 200 && (step = outer(length * Math.cos(angle), wheel.y + length * Math.sin(angle))) < -1e-6; i++) length -= step;
    return [length * Math.cos(angle), wheel.y + length * Math.sin(angle), z, 0, 0, 1];
  });
}

const turned = (profile) => spin(profile, { y: LAYOUT.wheel.y });

// The click wheel is one flat ring that tips under a finger, with Select in its middle. Both are level with the front.
function clickWheel(front) {
  const { ring, select } = LAYOUT.wheel;
  const [gap, bottom, soft] = [0.12, front - 1.2, 0.15];
  const edge = (radius, inwards) => range(6).map((part) => [radius + inwards * soft * (1 - Math.sin((part * Math.PI) / 2)), front - soft * (1 - Math.cos((part * Math.PI) / 2))]);
  return {
    well: { kind: 'panel', vertices: turned([[ring + gap, bottom], [ring + gap, front]]) },
    gap: { kind: 'gap', vertices: turned([[0, bottom], [ring + gap, bottom]]) },
    wheel: { kind: 'wheel', vertices: turned([[select + gap, bottom], ...edge(select + gap, 1).reverse(), ...edge(ring, -1), [ring, bottom]]) },
    select: { kind: 'button', vertices: turned([[0, front], ...edge(select, -1), [select, bottom]]) },
  };
}

// The models with a dock connector: a white front on a steel back. It is rounded all the way to its edges, or on the later ones flat.
function dockParts() {
  const { window: glass, front, screenZ } = LAYOUT;
  const [seam, lip, bend] = IS_NANO ? [0.5, front - 0.18, 1.5] : IS_NANO_3 ? [1.75, front - 0.18, 2] : [HAS_METAL_FRONT ? 3.15 : IS_FLAT ? 3.05 : HAS_CLICK_WHEEL ? front - 4.7 : 2.95, front - 0.18, HAS_METAL_FRONT ? 2.2 : HAS_CLICK_WHEEL ? 3 : 3.95];
  const [inset, round] = IS_NANO_3 ? [3.2, 1.7] : HAS_METAL_FRONT ? [3.7, 0.99] : IS_FLAT ? [0.6, 0.6] : [3.2, 4]; // how far in and how far back the front's edges curve
  const box = { halfWidth: BODY.width / 2, halfHeight: BODY.height / 2, corner: CORNER };
  const shell = { halfWidth: box.halfWidth - 0.08, halfHeight: box.halfHeight - 0.08, corner: CORNER - 0.08 };
  const flat = { halfWidth: shell.halfWidth - inset + 0.03, halfHeight: shell.halfHeight - inset + 0.03, corner: shell.corner - inset + 0.03 };
  const hole = { halfWidth: glass.width / 2, halfHeight: glass.height / 2, y: glass.y, corner: glass.corner };
  const corners = outline(flat).map((o) => [o.x + o.dx * o.corner, o.y + o.dy * o.corner]);
  const top = HAS_CLICK_WHEEL ? plate(flat, front, corners) : face([0, glass.y], boxDistance(hole), boxDistance(flat), front, corners);
  const pane = (z) => cap({ ...hole, y: 0 }, 0, z, 1).map((v) => v.with(1, v[1] + glass.y));
  // In the photo's thinner color the shader shortens the steel sides behind z = -2.4, where nothing is cut into them or printed on them.
  return {
    panel: { kind: 'panel', vertices: [...wall(shell, [...straight(seam, front - round), ...curve(inset, front - round, round, 1, IS_NANO_3 ? 1 / 3 : HAS_METAL_FRONT ? 2 / 3 : 0)]), ...top, ...wall(hole, straight(lip, front), -1)] },
    surround: { kind: 'fitting', vertices: dye([...wall(hole, straight(screenZ, lip), -1)], [0.065, 0.06, 0.058, 0]) },
    screen: { kind: 'screen', vertices: pane(screenZ) },
    ...(HAS_CLICK_WHEEL ? clickWheel(front) : {}),
    ...dockPorts(),
    ...plugParts(),
    cable: dockCable(),
    steel: { kind: 'steel', vertices: [...wall(box, IS_PHOTO ? [...straight(seam, -2.4), ...straight(-2.4, bend - BODY.back).slice(1)] : straight(seam, bend - BODY.back)), ...dome(box, bend - BODY.back, bend, IS_NANO_3 ? 3.5 : 7), ...band(box, { halfWidth: HAS_JACK_BELOW ? box.halfWidth - 1.2 : 29.3, halfHeight: box.halfHeight - 1.2, corner: HAS_JACK_BELOW ? CORNER - 1.2 : 4.8 }, seam - 0.02)] },
    clear: { kind: 'clear', vertices: pane(front) },
  };
}

// The minis and the second nano: a flattened metal tube with holes for the window and the wheel, and a plastic cap in each end.
function tubeParts() {
  const { window: glass, front, screenZ } = LAYOUT;
  const { corner, thick } = TUBE;
  const [half, soft, lip, sunk] = [BODY.width / 2, 0.12, front - 0.8, 0.25]; // sunk: how deep the clear window lies in its hole
  const end = BODY.height / 2 - TOP;
  // Lying down, as the ports are built: the end of the tube faces up.
  const inside = (by) => ({ halfWidth: half - by, halfHeight: front - by, corner: corner - by });
  const upper = stand([
    ...wall(inside(0), [...straight(-TOP, end - soft), ...curve(soft, end - soft, soft, 1)]),
    ...band(inside(soft), inside(thick), end),
    ...wall(inside(thick), straight(-0.3, end), -1),
  ]);
  const lower = upper.map(([x, y, z, nx, ny, nz, ...rest]) => [x, -y, z, nx, -ny, nz, ...rest]);
  const isFlat = (triangle) => triangle.every(([, , z, , , nz]) => z > front - 1e-6 && nz > 1 - 1e-9); // the plate takes its place
  const tube = [...upper, ...lower].map((_, i, all) => (i % 3 ? [] : all.slice(i, i + 3))).filter((triangle) => triangle.length && !isFlat(triangle)).flat();
  const flat = { halfWidth: half - corner, halfHeight: BODY.height / 2 - soft, corner: 0 };
  const corners = [-1, 1].flatMap((x) => [-1, 1].map((y) => [x * flat.halfWidth, y * flat.halfHeight]));
  const hole = { halfWidth: glass.width / 2, halfHeight: glass.height / 2, y: glass.y, corner: glass.corner };
  const pane = (z) => cap({ ...hole, y: 0 }, 0, z, 1).map((v) => v.with(1, v[1] + glass.y));
  return {
    panel: { kind: 'panel', vertices: [...tube, ...plate(flat, front, corners), ...wall(hole, straight(lip, front), -1)] },
    caps: { kind: 'fitting', vertices: dye(tubeCaps(inside(thick)), CAP) },
    surround: { kind: 'fitting', vertices: dye([...wall(hole, straight(screenZ, lip), -1)], [0.065, 0.06, 0.058, 0]) },
    screen: { kind: 'screen', vertices: pane(screenZ) },
    ...clickWheel(front),
    ...dockPorts(),
    ...plugParts(),
    cable: dockCable(),
    clear: { kind: 'clear', vertices: pane(front - sunk) },
  };
}

// The fourth and the fifth nano: a tube that is curved all round, cut off straight at both ends. Its front is built flat and then bent, glass and
// wheel too. Only the screen behind the glass is flat.
function ovalParts() {
  const { window: glass, front, screenZ } = LAYOUT;
  const [side, soft, lip] = [18, 0.1, front - 0.8]; // side: how far from the middle the bent front reaches
  const end = BODY.height / 2 - TOP;
  const swept = (edge, rows, flip = 1) => surface(rows, edge, ({ inset, z, side: out, front: up }, o) => [o.x - o.dx * inset, o.y - o.dy * inset, z, flip * o.dx * out, flip * o.dy * out, up]);
  const [round, inside] = [OVAL, OVAL_INSIDE].map((oval) => ovalEdge(oval, 0, 2 * Math.PI));
  const from = Math.acos((side / OVAL.halfWidth) ** (OVAL.power / 2));
  const upper = stand([
    ...swept(ovalEdge(OVAL, Math.PI - from, 2 * Math.PI + from), straight(-TOP, end - soft)),
    ...swept(round, curve(soft, end - soft, soft, 1)),
    ...surface([round, inside], [...round.keys()], (edge, i) => (edge === round ? [edge[i].x - edge[i].dx * soft, edge[i].y - edge[i].dy * soft, end, 0, 0, 1] : [edge[i].x, edge[i].y, end, 0, 0, 1])),
    ...swept(inside, straight(-0.3, end), -1),
  ]);
  const lower = upper.map(([x, y, z, nx, ny, nz, ...rest]) => [x, -y, z, nx, -ny, nz, ...rest]);
  const flat = { halfWidth: side, halfHeight: BODY.height / 2 - soft, corner: 0 };
  const corners = [-1, 1].flatMap((x) => [-1, 1].map((y) => [x * flat.halfWidth, y * flat.halfHeight]));
  const hole = { halfWidth: glass.width / 2, halfHeight: glass.height / 2, y: glass.y, corner: glass.corner };
  const pane = (z) => cap({ ...hole, y: 0 }, 0, z, 1).map((v) => v.with(1, v[1] + glass.y));
  const wheel = Object.entries(clickWheel(front)).map(([name, { kind, vertices }]) => [name, { kind, vertices: bent(vertices, OVAL) }]);
  return {
    panel: { kind: 'panel', vertices: [...upper, ...lower, ...bent([...plate(flat, front, corners), ...wall(hole, straight(lip, front), -1)], OVAL)] },
    caps: { kind: 'fitting', vertices: dye(tubeCaps(OVAL_INSIDE), CAP) },
    surround: { kind: 'fitting', vertices: dye(bent(wall(hole, straight(screenZ - 1.2, lip), -1), OVAL), [0.065, 0.06, 0.058, 0]) },
    screen: { kind: 'screen', vertices: pane(screenZ) },
    ...Object.fromEntries(wheel),
    ...dockPorts(),
    ...plugParts(),
    cable: dockCable(),
    clear: { kind: 'clear', vertices: bent(pane(front - 0.04), OVAL) },
  };
}

const packed = (parts) => Object.entries(parts).map(([name, { kind, vertices }]) => ({ name, kind, vertices: new Float32Array(vertices.flat()) }));
export function buildParts() {
  if (HAS_DOCK) return packed(IS_CURVED ? ovalParts() : IS_TUBE ? tubeParts() : dockParts());
  const { wheel, window: glass } = LAYOUT;
  const { ring, dish, dome: top } = HEIGHTS;
  const box = { halfWidth: BODY.width / 2, halfHeight: BODY.height / 2, corner: CORNER };
  const inner = { halfWidth: 29.4, halfHeight: 49.5, corner: 4.5 };
  const hole = { halfWidth: glass.width / 2, halfHeight: glass.height / 2, y: glass.y, corner: glass.corner };
  const rim = { ...hole, halfWidth: hole.halfWidth + 1, halfHeight: hole.halfHeight + 1 };
  const { front, back } = BODY;
  const BEND = 3.95; // how far from the back the sides begin to curve
  const pressable = range(24).map((part) => [wheel.inner + part * (wheel.ring - wheel.inner), ring.edge + ring.bulge * (1 - Math.abs(2 * part - 1) ** 3)]);
  const button = (from) => spin([[wheel.inner, 7.6], ...pressable, [wheel.ring, 7.6]], { from, to: from + 90, gap: 0.09, y: wheel.y });

  // The wheel is a shallow dish and Select a low dome, both with soft edges.
  const dishAt = (radius) => dish.low + (radius ** 2 - dish.from ** 2) / (dish.to ** 2 - dish.from ** 2);
  // From the flat towards the edge at this radius. Inwards is where the part lies: 1 outside the radius, -1 inside it.
  const rounded = (radius, z, inwards) => range(6).slice(1).map((part) => [radius + inwards * 0.4 * (1 - Math.sin((part * Math.PI) / 2)), z - 0.25 * (1 - Math.cos((part * Math.PI) / 2))]);

  const parts = {
    seam: { kind: 'panel', vertices: band({ halfWidth: 30.55, halfHeight: 50.65, corner: 5.65 }, { halfWidth: 29.3, halfHeight: 49.4, corner: 4.4 }, SEAM) },
    panel: { kind: 'panel', vertices: [...wall(inner, [...straight(SEAM, 8.55), ...curve(0.25, 8.55, 0.25, 1)]), ...plate({ halfWidth: 29.15, halfHeight: 49.25, corner: 4.25 }, LAYOUT.front), ...wall(hole, straight(LIP, LAYOUT.front), -1), ...turned([[wheel.ring + 0.12, 7], [wheel.ring + 0.12, LAYOUT.front]])] },
    gap: { kind: 'gap', vertices: turned([[0, 7.5], [wheel.ring + 0.2, 7.5]]) },
    next: { kind: 'button', vertices: button(-45) },
    play: { kind: 'button', vertices: button(45) },
    previous: { kind: 'button', vertices: button(135) },
    menu: { kind: 'button', vertices: button(225) },
    wheel: { kind: 'wheel', vertices: turned([[dish.from, 7.6], ...rounded(dish.from, dishAt(dish.from), 1).reverse(), ...range(12).map((part) => dish.from + 0.4 + part * (dish.to - dish.from - 0.8)).map((radius) => [radius, dishAt(radius)]), ...rounded(dish.to, dishAt(dish.to), -1), [dish.to, 7.6]]) },
    select: { kind: 'button', vertices: turned([...range(12).map((part) => [part * top.to, top.top - top.drop * part ** 2]), ...rounded(wheel.select, top.top - top.drop, -1), [wheel.select, 7.6]]) },
    // The LCD lies at the bottom of a black frame, behind the white front's thin edge.
    surround: { kind: 'fitting', vertices: dye([
      ...wall(hole, straight(LAYOUT.screenZ, LIP), -1),
      ...wall(rim, straight(LAYOUT.screenZ, LIP)),
      ...band(rim, hole, LIP),
    ], [0.065, 0.06, 0.058, 0]) },
    screen: { kind: 'screen', vertices: cap({ ...hole, y: 0 }, 0, LAYOUT.screenZ, 1).map((v) => v.with(1, v[1] + glass.y)) },
    ...portParts(),
    ...plugParts(),
    steel: { kind: 'steel', vertices: [...wall(box, straight(SEAM, BEND - back)), ...dome(box, BEND - back, BEND), ...band(box, { halfWidth: 29.7, halfHeight: 49.8, corner: 4.8 }, SEAM - 0.02)] },
    // Last, because everything behind it shows through.
    clear: { kind: 'clear', vertices: [...wall(box, [...straight(SEAM, front - 0.45), ...curve(0.45, front - 0.45, 0.45, 1)]), ...clearFront(box, front)] },
  };
  return packed(parts);
}
