// Which iPod this page shows: 1, the original of 2001, 2, the one with the touch wheel of 2002, 3, the one with the dock connector
// of 2003, or 4, the one with the click wheel of 2004. It is read once, when the page loads, because every size follows from it.
// Choosing another one saves it and loads the page again.
export const GENERATIONS = ['1st Generation', '2nd Generation', '3rd Generation', '4th Generation'];
const saved = (() => { try { return JSON.parse(localStorage.getItem('ipod-1g'))?.model; } catch { return undefined; } })();
export const GENERATION = [2, 3, 4].includes(saved) ? saved : 1;
export const HAS_DOCK = GENERATION >= 3; // a white front in one piece on a steel back, with the dock connector at the bottom
export const HAS_CLICK_WHEEL = GENERATION === 4;
