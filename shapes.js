// Building blocks for the body's parts: lists of vertices, in millimetres.
export const FLOATS_PER_VERTEX = 10; // place 3, normal 3, tint 4 (red, green, blue, metal)

export const range = (count) => Array.from({ length: count + 1 }, (_, i) => i / count);

// A surface from rows of points; at(row, column) gives [x, y, z, nx, ny, nz].
export function surface(rows, columns, at) {
  const vertex = (row, column) => [...at(row, column), 0, 0, 0, 0];
  const triangles = [];
  for (let i = 1; i < rows.length; i++) {
    for (let j = 1; j < columns.length; j++) {
      const [a, b, c, d] = [vertex(rows[i - 1], columns[j - 1]), vertex(rows[i - 1], columns[j]), vertex(rows[i], columns[j - 1]), vertex(rows[i], columns[j])];
      triangles.push(a, b, c, c, b, d);
    }
  }
  return triangles;
}

export const outline = ({ halfWidth, halfHeight, y = 0, corner }, steps = Math.min(48, Math.ceil(4 + corner * 10))) => {
  const points = [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]].flatMap(([sx, sy, start]) => range(steps).map((part) => {
    const angle = ((start + 90 * part) * Math.PI) / 180;
    return { x: sx * (halfWidth - corner), y: y + sy * (halfHeight - corner), dx: Math.cos(angle), dy: Math.sin(angle), corner };
  }));
  return [...points, points[0]];
};

// The side of a rounded box. Profile rows are { inset, z, side, front }, the last two being the normal's direction.
export const wall = (shape, profile, flip = 1) => surface(profile, outline(shape), ({ inset, z, side, front }, o) =>
  [o.x + o.dx * (o.corner - inset), o.y + o.dy * (o.corner - inset), z, flip * o.dx * side, flip * o.dy * side, front]);
export const cap = (shape, inset, z, front) => surface([0, 1], outline(shape), (part, o) =>
  [part * (o.x + o.dx * (o.corner - inset)), part * (o.y + o.dy * (o.corner - inset)), z, 0, 0, front]);

export const straight = (from, to) => [{ inset: 0, z: from, side: 1, front: 0 }, { inset: 0, z: to, side: 1, front: 0 }];
// "start" is where on the quarter turn it begins, from 0 to 1. After 0 it meets the wall at an angle, and bends more evenly.
export const curve = (inset, z, height, front, start = 0) => range(Math.min(32, Math.ceil(2 + Math.abs(height) * 60))).map((part) => {
  const [from, angle] = [start, start + (1 - start) * part].map((turn) => (turn * Math.PI) / 2);
  const [wide, high] = [inset / Math.cos(from), height / (1 - Math.sin(from))];
  const [side, out] = [Math.cos(angle) / wide, Math.sin(angle) / Math.abs(high)];
  const length = Math.hypot(side, out);
  return { inset: inset - wide * Math.cos(angle), z: z + high * (Math.sin(angle) - Math.sin(from)), side: side / length, front: (front * out) / length };
});

export const boxDistance = ({ halfWidth, halfHeight, y = 0, corner }) => (px, py) => {
  const [qx, qy] = [Math.abs(px) - halfWidth + corner, Math.abs(py - y) - halfHeight + corner];
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - corner;
};

// An oval with flatter sides and rounder ends than an ellipse has: a superellipse. "ovalHeight" is how far it reaches up at x, and
// "ovalDistance" is about how far a place lies outside it, never more than that.
export const ovalHeight = ({ halfWidth, halfHeight, power }, x) => halfHeight * Math.max(1 - Math.abs(x / halfWidth) ** power, 0) ** (1 / power);
export const ovalDistance = ({ halfWidth, halfHeight, power }) => (x, y) => ((Math.abs(x / halfWidth) ** power + Math.abs(y / halfHeight) ** power) ** (1 / power) - 1) * halfHeight;
// Its edge between two angles, with the direction it faces.
export const ovalEdge = ({ halfWidth, halfHeight, power }, from, to) => range(400).map((part) => {
  const angle = from + (to - from) * part;
  const [x, y] = [Math.cos(angle), Math.sin(angle)].map((way) => Math.sign(way) * Math.abs(way) ** (2 / power));
  const [dx, dy] = [[x, halfWidth], [y, halfHeight]].map(([way, half]) => Math.sign(way) * Math.abs(way) ** (power - 1) / half);
  const length = Math.hypot(dx, dy);
  return { x: x * halfWidth, y: y * halfHeight, dx: dx / length, dy: dy / length };
});

// Cuts triangles until none is wider than this, so that they can be bent. Each edge is cut by its own width alone, so no gaps open.
export function finer(vertices, wide) {
  const result = [];
  const cut = (triangle) => {
    const widths = triangle.map((from, i) => Math.abs(triangle[(i + 1) % 3][0] - from[0]));
    const i = widths.indexOf(Math.max(...widths));
    if (widths[i] <= wide) return result.push(...triangle);
    const [a, b, c] = [triangle[i], triangle[(i + 1) % 3], triangle[(i + 2) % 3]];
    const middle = a.map((part, k) => (part + b[k]) / 2);
    cut([a, middle, c]);
    cut([middle, b, c]);
  };
  for (let i = 0; i < vertices.length; i += 3) cut(vertices.slice(i, i + 3));
  return result;
}
// Bends what was built flat over the top of an oval.
export const bent = (vertices, oval) => finer(vertices, 1).map(([x, y, z, nx, ny, nz, ...rest]) => {
  const slope = (ovalHeight(oval, x + 1e-3) - ovalHeight(oval, x - 1e-3)) / 2e-3;
  const length = Math.hypot(nx - slope * nz, ny, nz) || 1;
  return [x, y, z + ovalHeight(oval, x) - oval.halfHeight, (nx - slope * nz) / length, ny / length, nz / length, ...rest];
});

// Spins a profile of [radius, z] around a point. Gap leaves a straight slit at each end of the arc.
export function spin(profile, { x = 0, y = 0, from = 0, to = 360, gap = 0 } = {}) {
  const rows = profile.map(([radius, z], i) => {
    const [before, after] = [profile[Math.max(i - 1, 0)], profile[Math.min(i + 1, profile.length - 1)]];
    const [dr, dz] = [after[0] - before[0], after[1] - before[1]];
    const length = Math.hypot(dr, dz);
    return { radius, z, side: -dz / length, front: dr / length };
  });
  const angleOf = (radius, part) => {
    const slit = radius ? gap / radius : 0;
    return (from * Math.PI) / 180 + slit + part * (((to - from) * Math.PI) / 180 - 2 * slit);
  };
  const steps = range(to - from);
  const top = surface(rows, steps, ({ radius, z, side, front }, part) => {
    const angle = angleOf(radius, part);
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle), z, side * Math.cos(angle), side * Math.sin(angle), front];
  });
  const ends = gap ? [0, 1].flatMap((part) => surface([0, 1], rows, (depth, { radius, z }) => {
    const angle = angleOf(radius, part);
    const out = part ? 1 : -1;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle), z - depth * 2, -out * Math.sin(angle), out * Math.cos(angle), 0];
  })) : [];
  return [...top, ...ends];
}

// The steel's back: it leaves the sides steeply and flattens out over "reach", as the photos of real units show, without a crease
// anywhere, so reflections flow around it.
export function dome({ halfWidth, halfHeight, corner }, from, depth, reach = 7) {
  const [rounder, power] = [-0.45, 3];
  const at = (part, o) => {
    const inset = reach * part ** 2;
    const grown = corner + rounder * inset;
    const [sx, sy] = [Math.sign(o.x), Math.sign(o.y)];
    const left = 1 - part ** 2;
    const fallen = Math.sqrt(1 - left ** power);
    // How fast the surface falls, and how fast it moves inwards, as part grows. The second eases into each corner, or
    // reflections would bend sharply where the straight edge ends.
    const fall = part ? (depth * power * left ** (power - 1) * part) / fallen : depth * Math.sqrt(power);
    const inwards = (1 + (1 + rounder) * (Math.SQRT2 - 1) * (2 * o.dx * o.dy) ** 2) * 2 * reach * part;
    const length = Math.hypot(fall, inwards);
    return [
      sx * (halfWidth - inset - grown) + o.dx * grown, sy * (halfHeight - inset - grown) + o.dy * grown, from - depth * fallen,
      (o.dx * fall) / length, (o.dy * fall) / length, -inwards / length,
    ];
  };
  const shape = outline({ halfWidth, halfHeight, corner });
  const middle = { halfWidth: halfWidth - reach, halfHeight: halfHeight - reach, corner: corner + rounder * reach };
  return [...surface(range(48), shape, at), ...cap(middle, 0, from - depth, -1)];
}

// The flat strip between two outlines at one depth.
export const band = (outer, inner, z) => {
  const from = outline(outer);
  const to = outline(inner, (from.length - 1) / 4 - 1); // as many points as the outer one has
  return surface([from, to], [...from.keys()], (edge, i) => {
    const o = edge[i];
    return [o.x + o.dx * o.corner, o.y + o.dy * o.corner, z, 0, 0, 1];
  });
};

// Gives every vertex a color and says whether it is metal. The tint can depend on the vertex.
export const dye = (vertices, tint) => vertices.map((v) => [...v.slice(0, 6), ...(typeof tint === 'function' ? tint(v) : tint)]);

const circle = range(360).map((part) => part * 2 * Math.PI);
// The point in this direction from the middle where the shape's distance function reaches `out`.
function rim([x, y], distance, out, angle) {
  let length = 0;
  for (let i = 0, step; i < 200 && (step = out - distance(x + length * Math.cos(angle), y + length * Math.sin(angle))) > 1e-5; i++) length += step;
  return [x + length * Math.cos(angle), y + length * Math.sin(angle)];
}

// Follows a hole's edge with a profile of [distance outside the edge, z]: its walls, its rounded rim, or both.
export function collar(middle, distance, profile) {
  const rows = profile.map(([out, z], i) => {
    const [before, after] = [profile[Math.max(i - 1, 0)], profile[Math.min(i + 1, profile.length - 1)]];
    const [dr, dz] = [after[0] - before[0], after[1] - before[1]];
    const length = Math.hypot(dr, dz);
    return circle.map((angle) => {
      const [x, y] = rim(middle, distance, out, angle);
      const [gx, gy] = [distance(x + 0.01, y) - distance(x - 0.01, y), distance(x, y + 0.01) - distance(x, y - 0.01)];
      const steep = -dz / length / Math.hypot(gx, gy);
      return [x, y, z, gx * steep, gy * steep, dr / length];
    });
  });
  return surface(rows, [...circle.keys()], (row, i) => row[i]);
}

// A flat face at one depth, from the edge of one shape to the edge of another. Corners keep the outer edge sharp.
export function face(middle, inner, outer, z, corners = []) {
  const angles = [...circle, ...corners.map(([x, y]) => (Math.atan2(y - middle[1], x - middle[0]) + 2 * Math.PI) % (2 * Math.PI))].sort((a, b) => a - b);
  return surface([inner, outer], angles, (distance, angle) => [...(distance ? rim(middle, distance, 0, angle) : middle), z, 0, 0, 1]);
}
