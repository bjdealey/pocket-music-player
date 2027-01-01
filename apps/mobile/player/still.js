// In the page: the app has the drawing stop while another screen lies over the player's, and start
// again when the player is in front. A preview build on Android alone asks for it (#163). Only the
// drawing stops: messages, the queue, saving and the sound go on. The gates on `page.still` are edits
// of the site's code (edits.mjs). host.js takes the message here. See spec/interfaces.md, "The bridge".
/* global document */

export function drawing({ on }) {
  const { page, host } = globalThis;
  if (!on) {
    page.still = true;
    // Its own elements, which the app's messages still change, are not painted either.
    document.documentElement.style.visibility = 'hidden';
    host.finishDrawing();
    page.post({ type: 'drawingStopped' });
  } else if (page.still) {
    page.still = false;
    document.documentElement.style.visibility = '';
    host.drawNow();
  }
}
