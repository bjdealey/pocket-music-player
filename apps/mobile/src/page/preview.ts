// What a preview build changes in the text of the built page, each text with what takes its place.
// Production builds get the page as it was built. None of these texts is in a script that the content
// policy knows by its hash, and each is in the built page once (boot.test.ts). This file imports
// nothing, so that the browser tests make the same changes (player/browser/preview.spec.ts).

type Changes = readonly (readonly [string, string])[];

/** On both systems: the page says when the model's first drawing begins and ends (player/drawn.js). */
export const TELLS: Changes = [
  ['const TELLS_OF_DRAWING = false;', 'const TELLS_OF_DRAWING = true;'],
];

// On Android, whose emulator on GitHub has no graphics chip: it draws the model so slowly that the
// app's window stands still. What cost most there was measured in Chromium with software WebGL (#169):
// the shader, then the pictures of the room that the model reflects.
export const LIGHTER: Changes = [
  // A canvas of one pixel for each CSS pixel, without antialiasing.
  ["getContext('webgl', { antialias: true })", "getContext('webgl', { antialias: false })"],
  ['Math.round(size * devicePixelRatio * finer)', 'Math.round(size)'],
  // A simpler shader: no shadows and no reflected room. A function of it returns at once, and the
  // rest of it is left out of the shader that is made.
  [
    'float sunlight(vec2 spot, float z, float low) {',
    'float sunlight(vec2 spot, float z, float low) { return 1.;',
  ],
  ['float portLight(vec2 p, float z) {', 'float portLight(vec2 p, float z) { return 1.;'],
  ['float printShadow() {', 'float printShadow() { return 0.;'],
  ['vec3 seen(vec3 r, float level) {', 'vec3 seen(vec3 r, float level) { return vec3(.8);'],
  // One shader to make, not two: the clear layer over the front is blended, and is not drawn.
  [
    'if (isPlug && (!pose[name] || wider[0])) continue;',
    "if (kind === 'clear' || (isPlug && (!pose[name] || wider[0]))) continue;",
  ],
  // The room is painted all the same, so its six pictures are small and are not blurred.
  ['{ width: SIZE, height: SIZE }', '{ width: SIZE / 8, height: SIZE / 8 }'],
  ["c.filter = 'blur(2px)';", 'c.scale(1 / 8, 1 / 8);'],
];
