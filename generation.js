// Which iPod this page shows: 1, the original of 2001, or 2, the one with the touch wheel of 2002. It is read once, when the page
// loads, because every size follows from it. Choosing the other one saves it and loads the page again.
export const GENERATIONS = ['1st Generation', '2nd Generation'];
const saved = (() => { try { return JSON.parse(localStorage.getItem('ipod-1g'))?.model; } catch { return undefined; } })();
export const GENERATION = saved === 2 ? 2 : 1;
