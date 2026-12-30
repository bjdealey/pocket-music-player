// How fast each iPod's screen shows a new picture: how many pictures its software draws in a second, how often the panel is scanned, and
// how long its liquid crystal takes to turn. No drawing here. The figures and where they come from are in docs/ipod-displays.md.
import { HAS_COLOR, HAS_METAL_FRONT, SHOWN } from './generation.js?v=422c1ba9dc';

// "redraws" and "scans" are for each second. "response" is in seconds, from 10 to 90 percent of a change.
const [GRAY, COLOR] = [0.165, 0.028];
export const PANEL = {
  scans: SHOWN === 1 || SHOWN === 2 ? 96 : !HAS_COLOR ? 87 : SHOWN === 5 ? 47 : 60,
  response: HAS_COLOR ? COLOR : GRAY,
};
PANEL.redraws = HAS_METAL_FRONT ? 30 : PANEL.scans; // for the others no figure is known, so only the panel holds them back

const TENTH_TO_NINE_TENTHS = Math.log(9); // of a change that slows down evenly, in units of its time constant
const CLOSE = 3; // of 255: too little to see

// "offer" takes the newest picture, as words of four colors. "step" moves on to a time in seconds, and says whether "words" has changed.
export function createPanel(words, { redraws, scans, response } = PANEL) {
  const bytes = new Uint8ClampedArray(words.buffer, words.byteOffset, words.byteLength);
  const levels = new Float32Array(bytes.length);
  const drawn = new Uint32Array(words.length); // by the software
  const target = new Uint32Array(words.length); // sent to the panel
  const goal = new Uint8Array(target.buffer);
  const kept = Math.exp(-TENTH_TO_NINE_TENTHS / (response * scans)); // of the old picture after one scan
  let isFirst = true;
  let isSent = true;
  let isStill = true;
  let isWoken = false; // it was still, and time has passed that no change took part in
  let [redraw, scan] = [0, 0];
  return {
    get isStill() { return isStill; },
    offer(picture) {
      if (!isFirst && picture.every((word, i) => word === drawn[i])) return false;
      drawn.set(picture);
      isWoken ||= isStill;
      isSent = isStill = false;
      if (isFirst) { // nothing was there before
        for (const place of [target, words]) place.set(picture);
        levels.set(goal);
        isSent = isStill = true;
        isWoken = false;
      }
      isFirst = false;
      return true;
    },
    step(seconds) {
      const [redrawNow, scanNow] = [redraws, scans].map((rate) => Math.floor(seconds * rate));
      if (!isSent && redrawNow !== redraw) {
        target.set(drawn);
        isSent = true;
      }
      const passed = isWoken ? 1 : scanNow - scan;
      isWoken = false;
      [redraw, scan] = [redrawNow, scanNow];
      if (isStill || !passed) return false;
      const part = 1 - kept ** passed;
      let most = 0;
      for (let i = 0; i < levels.length; i++) {
        const left = goal[i] - levels[i];
        levels[i] += left * part;
        most = Math.max(most, Math.abs(left));
      }
      if (!most) { // nothing was sent yet, or what was sent is what it showed
        isStill = isSent;
        return false;
      }
      most *= 1 - part;
      if (most < CLOSE) levels.set(goal);
      isStill = isSent && most < CLOSE;
      bytes.set(levels);
      return true;
    },
  };
}
