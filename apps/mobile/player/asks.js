// In the page: what the player asks of the app, beside the music. The page's script imports it, and
// edits of that script call it. See spec/interfaces.md, "The bridge".
import { tuning } from './tuning.js';

/** The row "Your Music" of Settings, Simulator was chosen: the app opens its screen. */
export const openYourMusic = () => globalThis.page.post({ type: 'yourMusic' });

/** At the start and at each change of size: in Fill Screen the app hides its bar. */
export const tellSize = (full) => globalThis.page.post({ type: 'size', full });

/**
 * The Simulator's Copy Values. The app puts the text on the clipboard: the web view's own way there
 * isn't to be relied on.
 */
export function copyValues(screen) {
  globalThis.page.post({ type: 'copy', text: JSON.stringify(tuning, null, 2) });
  screen.said = { copy: 'Copied' };
}
