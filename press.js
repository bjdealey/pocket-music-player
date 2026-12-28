// How a button moves under a finger: it snaps down to a hard stop, and springs back a little past its rest.
// Values are guesses that look right; no measurement of the real switch was found.
const DOWN = { pull: 110, damping: 1 };
const BACK = { pull: 75, damping: 0.6 };
const STEP_SECONDS = 0.001;

export function createPress() {
  let at = 0, speed = 0, landed = true;

  return {
    push() { landed = false; },
    // Moves on by this many seconds and returns the place: 0 at rest, 1 fully down. A quick tap still goes all the way down.
    step(held, seconds) {
      for (let left = Math.min(seconds, 0.5); left > 0; left -= STEP_SECONDS) {
        const goal = held || !landed ? 1 : 0;
        const { pull, damping } = goal ? DOWN : BACK;
        speed += (pull ** 2 * (goal - at) - 2 * damping * pull * speed) * STEP_SECONDS;
        at += speed * STEP_SECONDS;
        if (Math.abs(goal - at) < 0.004 && Math.abs(speed) < 1) {
          [at, speed] = [goal, 0];
          if (goal) landed = true;
        }
      }
      return at;
    },
  };
}
