// In the page: the covers of the listener's own songs, which the app has. A song with a cover gets a
// function that asks for it, as the site's covers.js takes one. It imports nothing: own-songs.js
// imports it. host.js takes the app's answers here. See spec/interfaces.md, "The bridge".

/** How long an answer is waited for. */
const MOST_WAIT_MS = 10_000;

// A change of model makes this module anew, and the songs keep the functions of the one before. So
// what is waited for stays on `globalThis.page`.
const asked = () => (globalThis.page.covers ??= { last: 0, waiting: new Map() });

/**
 * The `cover` of the song with this ID. It gives the picture's `data:` address, and fails if the app
 * has none or doesn't answer: covers.js then shows what the site shows without a cover.
 */
export const coverFor = (id) => () =>
  new Promise((resolve, reject) => {
    const covers = asked();
    const ask = (covers.last += 1);
    let timer;
    const end = (data) => {
      clearTimeout(timer);
      covers.waiting.delete(ask);
      if (data === null) reject(new Error('No cover'));
      else resolve(data);
    };
    timer = setTimeout(() => end(null), MOST_WAIT_MS);
    covers.waiting.set(ask, end);
    globalThis.page.post({ type: 'cover', id, ask });
  });

/** The app's answer. One for a number that nobody waits for is dropped. */
export function cover({ ask, data }) {
  asked().waiting.get(ask)?.(data);
}
