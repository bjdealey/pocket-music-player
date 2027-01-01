// In the page: says when the model's first drawing begins and ends (#169). Only a preview build has it
// said: its app shows `player-ready` once the model itself is there, and on Android logs both times.
// The page is built with this off, and the app turns it on in its text of the page
// (src/page/preview.ts). Edits of the page's script call these. See spec/interfaces.md, "The bridge".
/* global requestAnimationFrame */

const TELLS_OF_DRAWING = false;
let told = false;

/** Before the model is set up. */
export function drawingBegins() {
  if (TELLS_OF_DRAWING) globalThis.page.post({ type: 'firstDrawing', done: false });
}

/** After a drawing of the model. The first is waited for, and said once. */
export function drawingDone(body) {
  if (!TELLS_OF_DRAWING || told || !body) return;
  told = true;
  // A readPixels: all that the drawing asked of WebGL is done.
  body.finish();
  // By the second frame from here, the one with the model in it has been made.
  const done = () => globalThis.page.post({ type: 'firstDrawing', done: true });
  requestAnimationFrame(() => requestAnimationFrame(done));
}
