// Which iPod this page shows: 1, the original of 2001, 2, the one with the touch wheel of 2002, or 3, the one with the dock connector
// of 2003. It is read once, when the page loads, because every size follows from it. Choosing another one saves it and loads the
// page again.
export const GENERATIONS = ['1st Generation', '2nd Generation', '3rd Generation'];
const saved = (() => { try { return JSON.parse(localStorage.getItem('ipod-1g'))?.model; } catch { return undefined; } })();
export const GENERATION = [2, 3].includes(saved) ? saved : 1;
export const IS_THIRD = GENERATION === 3;
