// In the page: the app's native buttons, which do all that the wheel and its buttons do, for those who
// can't use those. host.js takes the app's messages to here. See spec/SPEC.md, R7.1.
import { cableMessage, touchBacklight, VOLUME_BAR_SECONDS } from './ipod.js';
import { tuning } from './tuning.js';
import { DEGREES_PER_COUNT } from './wheel.js';

/** The points of one press of a volume button. */
const VOLUME_STEP = 5;

/** A button goes down and comes up with the finger, as one of the model's does. */
export function press({ button, down }) {
  const { host } = globalThis;
  if (down) host.down(button);
  else host.up(button);
}

/** Turns the wheel by whole rows, clockwise for more than none, as the arrow keys do. */
export function turn({ rows }) {
  const { ipod, act, rotate, turnWheel } = globalThis.host;
  const counts = Math.sign(rows) * tuning.countsPerRow;
  for (let row = 0; row < Math.abs(rows); row += 1) {
    turnWheel(counts * DEGREES_PER_COUNT);
    act(() => {
      // What a finger left of a row would be added to this one, or taken from it.
      ipod.carry = 0;
      rotate(ipod, counts);
    });
  }
}

/** Changes the volume alone, on every page. A player that ignores its wheel ignores this too. */
export function volume({ steps }) {
  const { ipod, act } = globalThis.host;
  act(() => {
    if (!ipod.on || ipod.booting || ipod.locked || cableMessage(ipod)) return;
    const heard = Math.min(ipod.volume, ipod.volumeLimit);
    ipod.volume = Math.min(Math.max(heard + steps * VOLUME_STEP, 0), ipod.volumeLimit);
    ipod.volumeBar = VOLUME_BAR_SECONDS; // Now Playing shows it, and says it
    ipod.idle = 0;
    touchBacklight(ipod);
  });
}
