// Turns the iPod against the way the phone or tablet is tilted, as if it stood still behind the glass.
const RETURN_SECONDS = 4; // however the phone is held, that soon becomes the new rest
const MOST = 18; // degrees
const TREMBLE = 0.6; // degrees that a hand moves without meaning to
const SIN = (degrees) => Math.sin((degrees * Math.PI) / 180);
const COS = (degrees) => Math.cos((degrees * Math.PI) / 180);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const within = (value, most) => Math.min(Math.max(value, -most), most);
const steady = (degrees) => Math.sign(degrees) * Math.max(Math.abs(degrees) - TREMBLE, 0);

// The device's right, its top and its glass as directions in the world, from the angles of a deviceorientation event.
function directions({ alpha, beta, gamma }) {
  const [sa, ca, sb, cb, sg, cg] = [SIN(alpha), COS(alpha), SIN(beta), COS(beta), SIN(gamma), COS(gamma)];
  return [
    [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg],
    [-sa * cb, ca * cb, sb],
    [ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg],
  ];
}

// "follow" takes each event, and how far the picture is turned on the glass. It returns the degrees to add to the view.
// It adds up small turns, because the event's own angles jump when a phone is held upright.
export function createTilt() {
  let before = null;
  let yaw = 0;
  let pitch = 0;
  return {
    follow(event, turned = 0) {
      const now = directions(event);
      const seconds = before ? (event.timeStamp - before.time) / 1000 : Infinity;
      if (seconds < 0.5) {
        const [right, top] = before.now;
        const [x, y] = [dot(right, now[2]), dot(top, now[2])].map((part) => (Math.asin(within(part, 1)) * 180) / Math.PI);
        const fade = Math.exp(-seconds / RETURN_SECONDS);
        yaw = within(yaw * fade - (x * COS(turned) - y * SIN(turned)), MOST);
        pitch = within(pitch * fade - (x * SIN(turned) + y * COS(turned)), MOST);
      }
      before = { now, time: event.timeStamp };
      return { yaw: steady(yaw), pitch: steady(pitch) };
    },
  };
}
