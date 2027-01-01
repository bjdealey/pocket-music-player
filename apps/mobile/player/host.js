// In the page: what joins the running player to the app. The page's script imports it, so it is made
// anew with each start and shares the site's own instances of the modules. What must outlive a change
// of model is on `globalThis.page`, which page.js makes. The running player is `globalThis.host`, which
// an edit of the page's script sets. See spec/interfaces.md, "The bridge".
import { readToPage } from './bridge.js';
import { press, turn, volume } from './controls.js';
import { active, ended, status } from './following.js';
import { cover } from './own-covers.js';
import { battery, motion } from './phone.js';
import { saveNow } from './saved.js';
import { drawing } from './still.js';
import { sync } from './syncing.js';

/** What takes each type of message from the app. A type that nothing takes is left alone. */
export const handlers = {
  // An app that goes to the background may be ended there: what is kept is told at once.
  active: (message) => {
    active(message);
    if (!message.active) saveNow();
  },
  battery,
  cover,
  drawing,
  ended,
  library: sync,
  motion,
  press,
  status,
  turn,
  volume,
};

// The app calls this with each of its messages. A change of model puts the new start's in its place.
globalThis.hear = (message) => {
  const found = readToPage(message);
  if (found) handlers[found.type]?.(found);
};
