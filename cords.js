// The cords of the two plugs: elastic curves that are pulled straight, resist bending and have a weight. Each runs from its plug to a
// point beyond the top of the picture, or beyond the bottom for a dock connector's cable, however the body is turned, so its end never shows. A hand can take hold of it anywhere and
// carry it about, and then more cord comes from beyond the picture.
import { HAS_DOCK, HAS_JACK_BELOW } from './generation.js?v=773474a659';
import { CABLE, EARPHONES, JACK_LINE, JACK_X, SOCKET } from './ports.js?v=773474a659';
import { DOCK, DOCK_CABLE } from './ports3.js?v=773474a659';
import { BODY, EYE, axes, seenAt } from './view.js?v=773474a659';

const NODES = 40;
const FINER = 4; // rings drawn for each node
const SIDES = 20;
const BEYOND = 80; // how far past the edge of the picture a cord ends, in millimetres
export const CLEAR = 20; // a plug leaves its port straight, this far, and is free then
const GONE = 130; // how far out a plug is when it is gone
const STEP = 1 / 120; // seconds
// What moves a node, per second per second: the pull of its neighbors for each millimetre, its weight, and the push of the body and
// of a hand for each millimetre. The weight is less than the real 9810, as if the cord were held up a little.
const PULL = 9000;
const WEIGHT = 350;
const PUSH = 4e5;
const FIXED = 1e11;

// "stiff" is over how many nodes a bend spreads. "damp" is what the air takes, per second. "round" is how wide the cord turns around
// a hand, in millimetres. "lean" spreads the two apart.
// "way" is -1 for a plug in the top edge and 1 for one in the bottom edge.
export const PLUGS = {
  cable: HAS_DOCK ? { at: DOCK.middle, way: 1, wide: DOCK_CABLE.wide, sleeve: DOCK_CABLE.sleeve, radius: DOCK_CABLE.cord, lean: 0, stiff: 4, damp: 4, round: 7 }
    : { at: SOCKET.middle, way: -1, wide: CABLE.wide, sleeve: CABLE.sleeve, radius: CABLE.cord, lean: 1.2, stiff: 5, damp: 4, round: 9 },
  earphones: { at: [JACK_X, JACK_LINE], way: HAS_JACK_BELOW ? 1 : -1, wide: EARPHONES.wide, sleeve: EARPHONES.sleeve, radius: EARPHONES.cord, lean: -0.8, stiff: 3.5, damp: 3, round: 5 },
};

const add = (a, b, scale = 1) => [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const length = Math.hypot(...a) || 1; return a.map((part) => part / length); };
const mix = (a, b, part) => a.map((from, i) => from + (b[i] - from) * part);
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const fromBody = (own, [x, y, z]) => [0, 1, 2].map((i) => x * own[0][i] + y * own[1][i] + z * own[2][i]);
const toBody = (own, point) => own.map((axis) => dot(axis, point));
const smallerAt = (z) => 1 - (z - BODY.front + BODY.thinner) / EYE;

// How far a plug has moved, along the body's own axes, when it is this many millimetres on its way out. "loose" is where a hand has
// carried it: { by, from }, how far along the picture's axes, and how far out it was then. It fades towards both ends of the way.
export function shiftOf(view, name, out, loose) {
  const own = axes(view);
  const shift = toBody(own, [0, PLUGS[name].way * Math.max(out - CLEAR, 0), 0]);
  shift[1] += PLUGS[name].way * Math.min(out, CLEAR);
  if (!loose || out <= CLEAR) return shift;
  return add(shift, toBody(own, loose.by), out <= loose.from ? (out - CLEAR) / (loose.from - CLEAR) : (GONE - out) / (GONE - loose.from));
}
// A place on a plug, so far out from its edge of the body, along the body's own axes.
export function placeOn(view, name, out, up, loose) {
  const { at: [x, z], way } = PLUGS[name];
  return add([x, way * (BODY.height / 2 + up), z - BODY.thinner], shiftOf(view, name, out, loose));
}
// Where a free plug is when a hand has carried it so far across the picture from where it came free: { out, loose }.
export function carried(view, name, x, y) {
  const far = Math.hypot(x, y);
  const { way } = PLUGS[name];
  const lift = 35 * Math.min(far / 40, 1); // towards the viewer, over the body
  const smaller = smallerAt(fromBody(axes(view), placeOn(view, name, CLEAR, 0))[2] + lift);
  const out = CLEAR + Math.min(Math.max(way * y * smaller, Math.min(far, 30)), 100);
  return { out, loose: { by: [x * smaller, y * smaller - way * (out - CLEAR), lift], from: out } };
}

// The point beyond the picture where a cord ends, along the picture's axes. "top" is how far the picture goes that way from its middle.
function endOf(name, own, top) {
  const { at: [x, z], lean, way } = PLUGS[name];
  const start = fromBody(own, [x, (way * BODY.height) / 2, z - BODY.thinner]);
  const side = fromBody(own, [PLUGS.cable.at[0], 0, 0]);
  const depth = side[2] * Math.sign(lean) * 0.5 - 10;
  return [start[0] + side[0] * lean, way * (top + BEYOND) * smallerAt(depth), depth];
}

// An easy bend from a plug to the end of its cord, as nodes. The cord starts out along it, and has its length.
function bendOf({ root, up, end }, way) {
  const far = apart(root, end);
  const [leaving, arriving] = [up.map((part) => part * far), [0, way * far, 0]];
  return Array.from({ length: NODES }, (_, i) => {
    const t = i / (NODES - 1);
    const [a, b, c, d] = [(1 + 2 * t) * (1 - t) ** 2, t * (1 - t) ** 2, t * t * (3 - 2 * t), t * t * (t - 1)];
    return root.map((part, axis) => a * part + b * leaving[axis] + c * end[axis] + d * arriving[axis]);
  });
}

export function createCord(name) {
  const { stiff, damp, round, sleeve, radius, way: outwards } = PLUGS[name];
  const half = [BODY.width / 2 + radius, BODY.height / 2 + radius, 0]; // the last one follows the color
  let nodes = null;
  let before = null; // where the nodes were a step ago, which is also their speed
  let ends = null; // { root, up, end }
  let held = null;
  let calmFrames = 0;

  const endsNow = (view, out, top, loose) => {
    const own = axes(view);
    return { root: fromBody(own, placeOn(view, name, out, sleeve + 1.5, loose)), up: own[1].map((part) => outwards * part), end: endOf(name, own, top) };
  };
  // The nodes that are not free, and where they are. The first two belong to the plug, so that the cord leaves its sleeve straight and
  // never parts from it. Three belong to a hand, which bends the cord around a finger.
  function pinned({ root, up, end }) {
    const pins = new Map([[0, add(root, up, -Math.min((1.6 * apart(root, held?.at ?? end)) / (held?.node ?? NODES), 10))], [1, root], [NODES, end]]);
    if (held) for (const k of [-1, 0, 1]) pins.set(held.node + k, add(held.at, held.way, k * round));
    return pins;
  }

  // How near a place seen at x, y must be to lie on the side of the body that faces the viewer. Nothing where the body is not in the way.
  function nearest(own, x, y) {
    const at = (z) => [x * smallerAt(z), y * smallerAt(z), z];
    const [eye, there] = [toBody(own, at(150)), toBody(own, at(-150))];
    let [enters, leaves] = [0, 1];
    half.forEach((size, axis) => {
      const way = there[axis] - eye[axis];
      const cuts = [(-size - eye[axis]) / way, (size - eye[axis]) / way].sort((a, b) => a - b);
      [enters, leaves] = [Math.max(enters, cuts[0]), Math.min(leaves, cuts[1])];
    });
    return enters < leaves ? 150 - 300 * enters : -Infinity;
  }
  // Where a node is moved to when it is in the body, which is a box here. Near a hand it stays on the side that the hand is on.
  function outside(own, i, node) {
    if (held && Math.abs(i - held.node) < 12) {
      const [x, y] = seen(node);
      const depth = nearest(own, x, y);
      return node[2] < depth ? [x * smallerAt(depth), y * smallerAt(depth), depth] : null;
    }
    const point = toBody(own, node);
    const deep = point.map((part, axis) => half[axis] - Math.abs(part));
    if (Math.min(...deep) <= 0) return null;
    const axis = deep.indexOf(Math.min(...deep));
    point[axis] = Math.sign(point[axis] || 1) * half[axis];
    return fromBody(own, point);
  }

  // Finds the nodes for which all forces are in balance at the end of the step, so that no step is too long. Each force reaches two
  // nodes away at most, so this is a band matrix: "diagonal", and "one" and "two" beside it.
  function balance(inertia, aims, pushes) {
    const bend = PULL * stiff * stiff;
    const size = NODES + 1;
    const [diagonal, one, two] = [new Float64Array(size).fill(inertia), new Float64Array(size), new Float64Array(size)];
    const sums = aims.map((aim) => [aim[0] * inertia, aim[1] * inertia + WEIGHT, aim[2] * inertia]);
    for (let i = 0; i < NODES; i++) { diagonal[i] += PULL; diagonal[i + 1] += PULL; one[i] -= PULL; }
    for (let i = 1; i < NODES; i++) {
      diagonal[i - 1] += bend; diagonal[i] += 4 * bend; diagonal[i + 1] += bend;
      one[i - 1] -= 2 * bend; one[i] -= 2 * bend;
      two[i - 1] += bend;
    }
    for (const [i, { to, force }] of pushes) { diagonal[i] += force; sums[i] = add(sums[i], to, force); }
    for (let i = 0; i < size; i++) {
      for (const [next, beside] of [[i + 1, one], [i + 2, two]]) {
        if (next >= size) continue;
        const part = beside[i] / diagonal[i];
        diagonal[next] -= part * beside[i];
        if (beside === one && i + 2 < size) one[next] -= part * two[i];
        sums[next] = add(sums[next], sums[i], -part);
      }
    }
    for (let i = size - 1; i >= 0; i--) {
      if (i + 1 < size) sums[i] = add(sums[i], sums[i + 1], -one[i]);
      if (i + 2 < size) sums[i] = add(sums[i], sums[i + 2], -two[i]);
      sums[i] = sums[i].map((part) => part / diagonal[i]);
    }
    return sums;
  }

  // How much cord it takes to turn from one way to another: none for straight on, half a circle for straight back.
  const turn = (a, b) => (Math.PI / 4) * round * (1 - dot(unit(a), unit(b))) ** 2;

  // Shares the nodes out anew between the two sides of a hand, so that they stay evenly spread.
  function share({ root, up, end }) {
    const [near, far] = [add(held.to, root, -1), add(end, held.to, -1)];
    const [lower, upper] = [Math.hypot(...near) + turn(up, near), Math.hypot(...far) + turn(near, far)];
    const node = Math.min(Math.max(Math.round(1 + ((NODES - 1) * lower) / (lower + upper)), 5), NODES - 5);
    const way = add(add(unit(near), unit(far)), held.way, 0.5);
    held.way = unit([way[0] || 1e-3, way[1], 0]); // the loop is seen from its open side
    if (node === held.node) return;
    const place = (i) => (i < node ? 1 + ((i - 1) * (held.node - 1)) / (node - 1) : held.node + ((i - node) * (NODES - held.node)) / (NODES - node));
    const anew = (list) => list.map((point, i) => {
      if (!i) return point;
      const from = Math.min(Math.floor(place(i)), NODES - 1);
      return mix(list[from], list[from + 1], place(i) - from);
    });
    [nodes, before] = [anew(nodes), anew(before)];
    held.node = node;
  }

  function step(own, now, calm) {
    const kept = calm ? 0 : Math.exp(-damp * STEP);
    const aims = nodes.map((node, i) => add(node, add(node, before[i], -1), kept));
    const inertia = calm ? PULL / 10 : 1 / STEP ** 2;
    const pins = pinned(now);
    const pushes = new Map([...pins].map(([i, to]) => [i, { to, force: FIXED }]));
    before = nodes;
    nodes = balance(inertia, aims, pushes);
    for (let again = 0; again < 2; again++) {
      nodes.forEach((node, i) => {
        const to = i < 5 || pushes.has(i) ? null : outside(own, i, node); // the plug keeps the first nodes clear
        if (to) pushes.set(i, { to, force: PUSH });
      });
      nodes = balance(inertia, aims, pushes);
    }
    pins.forEach((to, i) => { nodes[i] = to; }); // exactly
  }

  return {
    // Moves on by so many seconds. Returns the nodes, along the picture's axes, and whether the cord still moves.
    // "calm" is for people who prefer less motion: the cord still follows, but does not swing.
    follow(view, out, top, seconds, { loose, calm = false } = {}) {
      half[2] = BODY.front - BODY.thinner + radius;
      const own = axes(view);
      const next = endsNow(view, out, top, loose);
      if (!nodes) {
        ends = next;
        before = nodes = [next.root, ...bendOf(next, outwards)];
        for (let i = 0; i < 60; i++) step(own, next, true); // it hangs already when it comes into view
        before = nodes;
      }
      if (held) share(next);
      const last = nodes.slice();
      const count = Math.max(Math.round(seconds / STEP), 1);
      const from = { ends, at: held?.at };
      for (let i = 1; i <= count; i++) {
        const part = i / count;
        if (held) held.at = mix(from.at, held.to, part);
        step(own, { root: mix(from.ends.root, next.root, part), up: unit(mix(from.ends.up, next.up, part)), end: mix(from.ends.end, next.end, part) }, calm);
      }
      ends = next;
      const moved = Math.max(...nodes.map((node, i) => apart(node, last[i])));
      calmFrames = moved < 0.02 && !held ? calmFrames + 1 : 0;
      return { nodes, moves: calmFrames < 8 };
    },
    // Takes hold at a place in the picture, in millimetres from its middle.
    hold(x, y) {
      const away = nodes.map((node) => { const [seenX, seenY] = seen(node); return Math.hypot(seenX - x, seenY - y); });
      const node = Math.min(Math.max(away.indexOf(Math.min(...away)), 5), NODES - 5);
      const [seenX, seenY] = seen(nodes[node]);
      held = { node, at: nodes[node], to: nodes[node], way: unit(add(nodes[node + 1], nodes[node - 1], -1)), off: [seenX - x, seenY - y], depth: nodes[node][2] };
      calmFrames = 0;
    },
    // Carries what it holds to another place, in front of the body where that is in the way.
    pull(view, x, y) {
      if (!held) return;
      held.off = held.off.map((part) => part * 0.7); // the cord slides to where the finger is
      const own = axes(view);
      const [toX, toY] = [x + held.off[0], y + held.off[1]];
      const depth = Math.max(nearest(own, toX, toY), held.depth);
      held.to = [toX * smallerAt(depth), toY * smallerAt(depth), depth];
    },
    letGo() { held = null; },
    reset() { nodes = null; held = null; calmFrames = 0; },
  };
}

// Where a node is seen, in millimetres from the middle of the picture.
export const seen = (node) => seenAt({ yaw: 0, pitch: 0 }, node);

// The corners of the triangles in what "skinOf" returns.
const RINGS = NODES * FINER;
export const SKIN_INDICES = new Uint16Array(Array.from({ length: RINGS * SIDES }, (_, i) => {
  const [a, b] = [i + Math.floor(i / SIDES), i + Math.floor(i / SIDES) + SIDES + 1];
  return [a, a + 1, b, b, a + 1, b + 1];
}).flat());
// The surface of a cord along the body's own axes: place and normal of each vertex.
export function skinOf(name, nodes, view) {
  const own = axes(view);
  const { radius } = PLUGS[name];
  const line = nodes.map((node) => toBody(own, node));
  const skin = new Float32Array((RINGS + 1) * (SIDES + 1) * 6);
  let side = null;
  let at = 0;
  for (let ring = 0; ring <= RINGS; ring++) {
    const i = Math.min(Math.floor(ring / FINER), NODES - 1);
    const t = ring / FINER - i;
    const [b, c] = [line[i], line[i + 1]];
    const [a, d] = [line[i - 1] ?? add(b, add(c, b, -1), -1), line[i + 2] ?? add(c, add(c, b, -1))];
    const point = b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3));
    const along = unit(b.map((_, k) => c[k] - a[k] + 2 * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t + 3 * (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t));
    side ??= Math.abs(along[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
    side = unit(add(side, along, -dot(side, along))); // carried on from ring to ring, so that the skin does not twist
    const other = cross(along, side);
    for (let j = 0; j <= SIDES; j++) {
      const angle = (j / SIDES) * 2 * Math.PI;
      const normal = add(side.map((part) => part * Math.cos(angle)), other, Math.sin(angle));
      skin.set([...add(point, normal, radius), ...normal], at);
      at += 6;
    }
  }
  return skin;
}
