// The body's size and rotation. Units are millimetres and axes follow CSS: x right, y down, z to the viewer.
export const BODY = { width: 61.8, height: 102, depth: 19.9 };
export const EYE = 400; // viewing distance; the CSS perspective uses the same number

// The shortest way to turn from one direction to another, in degrees, from -180 up to 180.
export const shortestTurn = (from, to) => ((((to - from + 180) % 360) + 360) % 360) - 180;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// The body's own x, y and z axes after turning by yaw, then pitch, in degrees. Same as CSS rotateX(pitch) rotateY(yaw).
export function axes({ yaw, pitch }) {
  const [sy, cy] = [Math.sin((yaw * Math.PI) / 180), Math.cos((yaw * Math.PI) / 180)];
  const [sp, cp] = [Math.sin((pitch * Math.PI) / 180), Math.cos((pitch * Math.PI) / 180)];
  return [[cy, sy * sp, -sy * cp], [0, cp, sp], [sy, -cy * sp, cy * cp]];
}

// Where a line of sight through (x, y) meets the front face, from the face's center. The front lies at z = 0 when unturned.
export function pointOnFront(view, x, y) {
  const [right, down, out] = axes(view);
  const half = BODY.depth / 2;
  const center = [out[0] * half, out[1] * half, out[2] * half - half];
  const ray = [x, y, -EYE];
  const t = dot([center[0], center[1], center[2] - EYE], out) / dot(ray, out);
  const hit = [ray[0] * t - center[0], ray[1] * t - center[1], EYE + ray[2] * t - center[2]];
  return [dot(hit, right), dot(hit, down)];
}
