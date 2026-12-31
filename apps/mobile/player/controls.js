// In the page: the app's native buttons, which do all that the wheel and its buttons do, for those who
// can't use those. host.js takes the app's messages to here. See spec/SPEC.md, R7.1.
import { cableMessage, touchBacklight, VOLUME_BAR_SECONDS } from './ipod.js';
import { tuning } from './tuning.js';
import { DEGREES_PER_COUNT } from './wheel.js';

/** The points of one press of a volume button. */
const VOLUME_STEP = 5;

/**
 * Whether the main menu shows, with nothing on it that Menu would end: a player that is off, a cable
 * or a ringing alarm. Hold doesn't count: Back leaves the app with it on too.
 */
const atHome = (ipod) =>
  ipod.on &&
  !ipod.booting &&
  ipod.stack.length === 1 &&
  !cableMessage(ipod) &&
  !(ipod.ringing > 0 && !ipod.locked);

/**
 * A button goes down and comes up with the finger, as one of the model's does. Android's Back is a
 * press of Menu that says so: on the main menu it presses nothing and tells the app, which leaves
 * (spec R1.8). The button was not down, so its coming up does nothing.
 */
export function press({ button, down, back }) {
  const { host, page } = globalThis;
  if (!down) host.up(button);
  else if (back && atHome(host.ipod)) page.post({ type: 'atHome' });
  else host.down(button);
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
