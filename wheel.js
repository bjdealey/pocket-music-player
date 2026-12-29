// Turns pointer movement around the wheel's center into wheel counts.
import { COUNTS_PER_TURN } from './ipod.js?v=150c33b6e2';
import { shortestTurn } from './view.js?v=150c33b6e2';

export const DEGREES_PER_COUNT = 360 / COUNTS_PER_TURN;
const SPEED_WINDOW_MS = 100;

export function createWheel() {
  let angle, remainder, recent;

  return {
    start(x, y) {
      angle = degrees(x, y);
      remainder = 0;
      recent = [];
    },
    // x and y are measured from the center. Returns the angle moved, whole counts, and degrees per second.
    move(x, y, time) {
      const next = degrees(x, y);
      const change = shortestTurn(angle, next);
      angle = next;
      recent = recent.filter((sample) => time - sample.time < SPEED_WINDOW_MS);
      recent.push({ time, change });
      const travelled = Math.abs(recent.reduce((sum, sample) => sum + sample.change, 0));

      remainder += change;
      const counts = Math.trunc(remainder / DEGREES_PER_COUNT);
      remainder -= counts * DEGREES_PER_COUNT;
      return { change, counts, speed: (travelled * 1000) / SPEED_WINDOW_MS };
    },
  };
}

const degrees = (x, y) => (Math.atan2(y, x) * 180) / Math.PI;
