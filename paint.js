// What the color shown is made of, as numbers for the shader in body.js, so that one color can turn into another.
import { COLOR, HAS_CLICK_WHEEL, HAS_DOCK, HAS_METAL_FRONT, IS_BLACK, IS_CURVED, IS_FLAT, IS_MINI, IS_MINI_2, IS_NANO, IS_NANO_2, IS_NANO_3, IS_NANO_5, IS_PHOTO, IS_RED, IS_SEVENTH, IS_TUBE, SHOWN } from './generation.js?v=765aa2e26e';
import { fittingTints } from './ports3.js?v=765aa2e26e';

// Measured in Apple's pictures and in photos: the front with Select, the wheel and its print.
const front = () => IS_NANO_5 ? { Silver: [0.741, 0.745, 0.738], Black: [0.27, 0.27, 0.278], Purple: [0.27, 0.198, 0.48], Blue: [0.188, 0.495, 0.808], Green: [0.16, 0.433, 0.218], Yellow: [1, 0.793, 0.234], Orange: [0.912, 0.517, 0.18], Red: [0.691, 0.155, 0.131], Pink: [0.756, 0.2, 0.427] }[COLOR] : IS_CURVED ? { Silver: [0.789, 0.786, 0.787], Black: [0.382, 0.374, 0.382], Purple: [0.408, 0.329, 0.657], Blue: [0.241, 0.504, 0.679], Green: [0.52, 0.718, 0.303], Yellow: [0.883, 0.773, 0.264], Orange: [0.846, 0.557, 0.242], Red: [0.762, 0.213, 0.184], Pink: [0.768, 0.294, 0.587] }[COLOR] : IS_NANO_3 ? { Silver: [0.903, 0.92, 0.932], Blue: [0.574, 0.847, 0.848], Green: [0.633, 0.838, 0.66], Pink: [0.828, 0.365, 0.608], Black: [0.231, 0.245, 0.268], Red: [0.653, 0.193, 0.278] }[COLOR] : IS_NANO_2 ? { Silver: [0.999, 1, 1], Blue: [0.273, 0.649, 0.838], Green: [0.651, 0.864, 0.327], Pink: [0.872, 0.301, 0.608], Black: [0.09, 0.115, 0.15], Red: [0.87, 0.19, 0.195] }[COLOR] : IS_MINI_2 && COLOR !== 'Silver' ? { Blue: [0.327, 0.724, 0.885], Pink: [0.885, 0.503, 0.681], Green: [0.621, 0.762, 0.32] }[COLOR] : IS_MINI ? { Silver: [0.959, 0.969, 0.975], Gold: [0.975, 0.876, 0.64], Blue: [0.647, 0.828, 0.998], Pink: [1, 0.735, 0.851], Green: [0.864, 1, 0.597] }[COLOR] : !IS_BLACK ? (HAS_METAL_FRONT ? [0.912, 0.92, 0.914] : IS_NANO ? [0.97, 0.987, 0.99] : IS_FLAT ? [0.955, 0.957, 0.955] : HAS_CLICK_WHEEL ? [0.975, 0.975, 0.975] : HAS_DOCK ? [0.945, 0.945, 0.945] : [0.955, 0.957, 0.955]) : IS_SEVENTH ? [0.444, 0.443, 0.449] : HAS_METAL_FRONT ? [0.235, 0.237, 0.243] : [0.003, 0.008, 0.015];
const hasDarkWheel = () => IS_BLACK || IS_CURVED && COLOR === 'Silver';
const wheel = () => (IS_NANO_2 || IS_NANO_3 || IS_CURVED) && hasDarkWheel() ? [0.125, 0.13, 0.14] : IS_TUBE ? [0.93, 0.93, 0.922] : IS_RED ? [0.80, 0.115, 0.13] : IS_BLACK ? (HAS_METAL_FRONT ? [0.06, 0.06, 0.062] : IS_NANO ? [0.09, 0.09, 0.1] : [0.12, 0.138, 0.146]) : HAS_METAL_FRONT ? [0.905, 0.91, 0.915] : IS_FLAT && !IS_NANO ? [0.735, 0.75, 0.765] : IS_NANO ? [0.75, 0.765, 0.775] : [0.79, 0.797, 0.796];
const wheelPrint = () => IS_NANO_2 || IS_CURVED ? (hasDarkWheel() ? [0.80, 0.80, 0.80] : [0.64, 0.65, 0.655]) : IS_MINI_2 && COLOR !== 'Silver' ? { Blue: [0.20, 0.65, 0.80], Pink: [0.86, 0.45, 0.62], Green: [0.56, 0.66, 0.28] }[COLOR] : IS_MINI ? [0.62, 0.625, 0.625] : HAS_METAL_FRONT && !IS_BLACK ? [0.50, 0.525, 0.55] : [1.02, 1.02, 1.02];

export const paint = () => ({
  frontColor: front(),
  wheelColor: wheel(),
  printColor: wheelPrint(),
  backColor: IS_RED && IS_FLAT ? [0.17, 0.17, 0.18] : [0.8, 0.8, 0.795], // the fifth's Black/Red has a black back too
  gapShade: [hasDarkWheel() ? 0.03 : HAS_CLICK_WHEEL ? 0.42 : 0.13], // the dark around the wheel
  black: [Number(IS_BLACK)],
  blackLight: [Number(IS_BLACK && SHOWN !== 6)], // as in light.js
  thinner: [IS_PHOTO && IS_RED ? 1.525 : 0], // the photo with 20 GB is 16 mm thick, not 19.05: this much less on each side
  tints: fittingTints(),
});

// A mixture of two such paints: 0 is all the first, 1 all the second.
export const mixed = (from, to, part) => Object.fromEntries(Object.entries(to).map(([name, values]) => [name, values.map((value, i) => from[name][i] + (value - from[name][i]) * part)]));
