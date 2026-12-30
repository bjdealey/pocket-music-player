// The body's size and rotation. Units are millimetres and axes follow CSS: x right, y down, z to the viewer.
// "front" and "back" are the distances from the axis it turns about. The second generation is thinner, all of it at the back.
// The page's styles repeat these sizes.
import { GENERATION, HAS_CLICK_WHEEL, HAS_COLOR, HAS_DOCK, HAS_METAL_FRONT, IS_FLAT, IS_MINI, IS_NANO, IS_NANO_2, IS_NANO_3, IS_CURVED, IS_NANO_5, IS_PHOTO } from './generation.js?v=0acebcc8b5';

export const BODY = IS_MINI ? { width: 50.8, height: 91.4, front: 6.35, back: 6.35 } : IS_NANO_2 ? { width: 40, height: 90, front: 3.25, back: 3.25 } : IS_NANO ? { width: 40, height: 90, front: 3.45, back: 3.45 } : IS_NANO_3 ? { width: 52.3, height: 69.8, front: 3.25, back: 3.25 } : IS_CURVED ? { width: 38.7, height: 90.7, front: 3.1, back: 3.1 } : HAS_METAL_FRONT ? { width: 61.8, height: 103.5, front: 5.25, back: 5.25 } : IS_FLAT ? { width: 61, height: 103.5, front: 5.45, back: 5.45 } : IS_PHOTO ? { width: 61, height: 104.1, front: 9.525, back: 9.525 } : HAS_CLICK_WHEEL ? { width: 61, height: 104.1, front: 7.25, back: 7.25 } : HAS_DOCK ? { width: 61, height: 104.1, front: 7.85, back: 7.85 } : { width: 61.8, height: 102, front: 9.95, back: GENERATION === 2 ? 8.35 : 9.95 };
BODY.thinner = 0; // how much closer to the middle the front and the back lie in the color shown. paint.js knows it, and body.js sets it.
// The screen: how wide it is in millimetres, and its pixels.
export const LCD = IS_MINI ? { mm: 30.36, across: 138, down: 110 } : IS_NANO ? { mm: 29.57, across: 176, down: 132 } : IS_PHOTO ? { mm: 39.67, across: 220, down: 176 } : IS_NANO_3 ? { mm: 39.84, across: 320, down: 240 } : IS_CURVED ? { mm: 29.88, across: 240, down: IS_NANO_5 ? 376 : 320 } : HAS_COLOR ? { mm: 49.92, across: 320, down: 240 } : { mm: 38.4, across: 160, down: 128 };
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

// Where a point of the body is seen, in millimetres from the middle of the stage. Points go from the body's center.
export function seenAt(view, point) {
  const own = axes(view);
  const [x, y, z] = [0, 1, 2].map((i) => point[0] * own[0][i] + point[1] * own[1][i] + point[2] * own[2][i]);
  const smaller = 1 - (z - BODY.front + BODY.thinner) / EYE;
  return [x / smaller, y / smaller];
}

// Where a line of sight through (x, y) meets the front face, from the face's center. The front lies at z = 0 when unturned.
export function pointOnFront(view, x, y) {
  const [right, down, out] = axes(view);
  const half = BODY.front - BODY.thinner;
  const center = [out[0] * half, out[1] * half, out[2] * half - half];
  const ray = [x, y, -EYE];
  const t = dot([center[0], center[1], center[2] - EYE], out) / dot(ray, out);
  const hit = [ray[0] * t - center[0], ray[1] * t - center[1], EYE + ray[2] * t - center[2]];
  return [dot(hit, right), dot(hit, down)];
}
