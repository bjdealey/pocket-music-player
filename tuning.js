// How the controls feel. The Simulator page in Settings lists them by group; a label and its value must fit one LCD line.
// None of these values is confirmed; docs/ipod-1g-spec.md gives the basis for each.
import { HAS_CLICK_WHEEL, HAS_COLOR } from './generation.js?v=6bfee2b972';

export const CONTROLS = [
  { key: 'countsPerRow', group: 'wheel', label: 'Turn per Row', value: 4, min: 1, max: 12, step: 1, show: (v) => `${v * 3.75}°` },
  { key: 'fastFrom', group: 'wheel', label: 'Speeds Up At', value: 240, min: 60, max: 720, step: 20, show: (v) => `${v}°/s` },
  { key: 'fastEvery', group: 'wheel', label: 'Extra Row Per', value: 120, min: 20, max: 400, step: 10, show: (v) => `${v}°/s` },
  { key: 'fastMost', group: 'wheel', label: 'Most Rows at Once', value: 12, min: 1, max: 40, step: 1, show: (v) => `${v}` },
  { key: 'volumePerTurn', group: 'wheel', label: 'Volume per Turn', value: 96, min: 10, max: 200, step: 2, show: (v) => `${v}%` },
  { key: 'menu', group: 'hold', label: HAS_COLOR ? 'Main Menu (Menu)' : 'Light (Menu)', value: 2, min: 0.5, max: 6, step: 0.1, show: (v) => `${v} s` },
  { key: 'play', group: 'hold', label: 'Off (Play)', value: 3, min: 0.5, max: 8, step: 0.1, show: (v) => `${v} s` },
  { key: 'reset', group: 'hold', label: 'Reset (Both)', value: HAS_CLICK_WHEEL ? 6 : 5, min: 1, max: 12, step: 0.5, show: (v) => `${v} s` },
  { key: 'skip', group: 'hold', label: 'Seek (Skip)', value: 0.6, min: 0.2, max: 2, step: 0.1, show: (v) => `${v} s` },
];

export const tuning = {};

// Sets every value: from "saved" where it holds a number in range, otherwise the default.
export function applyTuning(saved) {
  for (const { key, value, min, max } of CONTROLS) {
    const wanted = saved?.[key];
    tuning[key] = Number.isFinite(wanted) && wanted >= min && wanted <= max ? wanted : value;
  }
}

applyTuning();
