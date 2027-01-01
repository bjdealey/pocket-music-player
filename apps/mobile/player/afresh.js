// In place of the site's afresh.js, which fetches each module again: the page has no address to
// fetch from, so whatever started it makes the modules again, as `globalThis.remake`.
export const loadAfresh = async (text) => globalThis.remake(text);
