// In the page: the phone's tilt and battery, which the app reads from the phone's own sensors.
// host.js takes the app's messages to here. See spec/SPEC.md, R1.4 and R1.5.

/**
 * The phone's tilt, as the angles of a deviceorientation event. How the model turns by it is in the
 * page's script, which an edit changes: it does nothing where the system asks for less motion.
 */
export function motion(message) {
  globalThis.host.kept.tiltBy?.(message);
}

export function battery({ level, charging }) {
  const { ipod, act } = globalThis.host;
  act(() => {
    ipod.battery = { level, charging };
  });
}
