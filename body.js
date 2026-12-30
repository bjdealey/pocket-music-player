// Draws the iPod with WebGL. The page's own controls lie over it, invisible, and take the touches.
import { PLUGS as CORDS, SKIN_INDICES, shiftOf } from './cords.js?v=1e3d93bbcd';
import { BODY, EYE, LCD, axes } from './view.js?v=1e3d93bbcd';
import { AREAS, MARKS_SCALE, MARKS_SIZE, paintMarks } from './marks.js?v=1e3d93bbcd';
import { COLOR, GENERATION, HAS_ALUMINIUM, HAS_CLICK_WHEEL, HAS_COLOR, HAS_DOCK, HAS_JACK_BELOW, HAS_METAL_FRONT, IS_BLACK, IS_FLAT, IS_MINI, IS_MINI_2, IS_NANO, IS_NANO_2, IS_NANO_3, IS_CURVED, IS_NANO_5, IS_RED, IS_SEVENTH, IS_TUBE } from './generation.js?v=1e3d93bbcd';
import { CORNER, HEIGHTS, LAYOUT, TUBE, buildParts } from './model.js?v=1e3d93bbcd';
import { SPREAD } from './light.js?v=1e3d93bbcd';
import { ASIDE, CABLE, CORD, COVER, EARPHONES, HOLD_TRAVEL_MM, JACK_X, KNOB, KNOB_UP, LINE, OPENING, OVAL, PLATE, RIDGE, SHELL, SLOT, SOCKET, TOP, WELL } from './ports.js?v=1e3d93bbcd';
import { DOCK, JACK, PLATE_MINI, PLATE_NANO, REMOTE, STRIP } from './ports3.js?v=1e3d93bbcd';
import { paintRoom } from './room.js?v=1e3d93bbcd';
import { FLOATS_PER_VERTEX } from './shapes.js?v=1e3d93bbcd';

// What each color is made of, measured in Apple's pictures and in photos: the front with Select, the wheel, its print and the dark around it.
const FACE = IS_NANO_5 ? { Silver: 'vec3(.741, .745, .738)', Black: 'vec3(.27, .27, .278)', Purple: 'vec3(.27, .198, .48)', Blue: 'vec3(.188, .495, .808)', Green: 'vec3(.16, .433, .218)', Yellow: 'vec3(1., .793, .234)', Orange: 'vec3(.912, .517, .18)', Red: 'vec3(.691, .155, .131)', Pink: 'vec3(.756, .2, .427)' }[COLOR] : IS_CURVED ? { Silver: 'vec3(.789, .786, .787)', Black: 'vec3(.382, .374, .382)', Purple: 'vec3(.408, .329, .657)', Blue: 'vec3(.241, .504, .679)', Green: 'vec3(.52, .718, .303)', Yellow: 'vec3(.883, .773, .264)', Orange: 'vec3(.846, .557, .242)', Red: 'vec3(.762, .213, .184)', Pink: 'vec3(.768, .294, .587)' }[COLOR] : IS_NANO_3 ? { Silver: 'vec3(.903, .92, .932)', Blue: 'vec3(.574, .847, .848)', Green: 'vec3(.633, .838, .66)', Pink: 'vec3(.828, .365, .608)', Black: 'vec3(.231, .245, .268)', Red: 'vec3(.653, .193, .278)' }[COLOR] : IS_NANO_2 ? { Silver: 'vec3(.999, 1., 1.)', Blue: 'vec3(.273, .649, .838)', Green: 'vec3(.651, .864, .327)', Pink: 'vec3(.872, .301, .608)', Black: 'vec3(.09, .115, .15)', Red: 'vec3(.87, .19, .195)' }[COLOR] : IS_MINI_2 && COLOR !== 'Silver' ? { Blue: 'vec3(.327, .724, .885)', Pink: 'vec3(.885, .503, .681)', Green: 'vec3(.621, .762, .32)' }[COLOR] : IS_MINI ? { Silver: 'vec3(.959, .969, .975)', Gold: 'vec3(.975, .876, .64)', Blue: 'vec3(.647, .828, .998)', Pink: 'vec3(1., .735, .851)', Green: 'vec3(.864, 1., .597)' }[COLOR] : !IS_BLACK ? (HAS_METAL_FRONT ? 'vec3(.912, .92, .914)' : IS_NANO ? 'vec3(.97, .987, .99)' : IS_FLAT ? 'vec3(.955, .957, .955)' : HAS_CLICK_WHEEL ? 'vec3(.975, .975, .975)' : HAS_DOCK ? 'vec3(.945, .945, .945)' : 'vec3(.955, .957, .955)') : IS_SEVENTH ? 'vec3(.444, .443, .449)' : HAS_METAL_FRONT ? 'vec3(.235, .237, .243)' : 'vec3(.003, .008, .015)';
const CAMERA_PLATE = { middle: [13, 29.6], wide: 5.2, high: 12.45, corner: 2.6 };
const HAS_DARK_WHEEL = IS_BLACK || IS_CURVED && COLOR === 'Silver';
const WHEEL_FACE = (IS_NANO_2 || IS_NANO_3 || IS_CURVED) && HAS_DARK_WHEEL ? 'vec3(.125, .13, .14)' : IS_TUBE ? 'vec3(.93, .93, .922)' : IS_RED ? 'vec3(.80, .115, .13)' : IS_BLACK ? (HAS_METAL_FRONT ? 'vec3(.06, .06, .062)' : IS_NANO ? 'vec3(.09, .09, .1)' : 'vec3(.12, .138, .146)') : HAS_METAL_FRONT ? 'vec3(.905, .91, .915)' : IS_FLAT && !IS_NANO ? 'vec3(.735, .75, .765)' : IS_NANO ? 'vec3(.75, .765, .775)' : 'vec3(.79, .797, .796)';
const WHEEL_PRINT = IS_NANO_2 || IS_CURVED ? (HAS_DARK_WHEEL ? 'vec3(.80)' : 'vec3(.64, .65, .655)') : IS_MINI_2 && COLOR !== 'Silver' ? { Blue: 'vec3(.20, .65, .80)', Pink: 'vec3(.86, .45, .62)', Green: 'vec3(.56, .66, .28)' }[COLOR] : IS_MINI ? 'vec3(.62, .625, .625)' : HAS_METAL_FRONT && !IS_BLACK ? 'vec3(.50, .525, .55)' : 'vec3(1.02)';
const GAP_SHADE = HAS_DARK_WHEEL ? '.03' : HAS_CLICK_WHEEL ? '.42' : '.13';
const BACK = IS_RED && IS_FLAT ? 'vec3(.17, .17, .18)' : 'vec3(.80, .80, .795)'; // the fifth's Black/Red has a black back too
const PRESS_MM = 0.6;
const { ring: RING, dish: DISH, dome: DOME } = HEIGHTS;
const LEAN_MM = 0.15; // how much lower Select goes on the side under the finger
const RING_BUTTONS = { menu: [0, -1], next: [1, 0], play: [0, 1], previous: [-1, 0] };
// A ring button sinks and tips at once: it turns about a line under the wheel, this far from the center, so its outer edge goes down the most.
const HINGE = 8;
const TIP = PRESS_MM / (LAYOUT.wheel.ring - HINGE);
// How far a pressed part lies below its rest, as a plane: [at the wheel's center, more per mm to the right, more per mm down].
function sunkPlane(name, pose) {
  if (HAS_CLICK_WHEEL && name === 'wheel') return tippedPlane(pose);
  const pressed = pose[name];
  if (name === 'select') return [pressed * PRESS_MM, ...pose.lean.map((side) => (pressed * LEAN_MM * side) / LAYOUT.wheel.select)];
  const way = RING_BUTTONS[name];
  return way ? [-pressed * TIP * HINGE, ...way.map((part) => pressed * TIP * part)] : [0, 0, 0];
}
// The click wheel tips as one piece about its far edge, so the pressed side goes down this far and its middle half of that.
const CLICK_MM = 0.4; // estimated
function tippedPlane(pose) {
  const [x, y] = [pose.next - pose.previous, pose.play - pose.menu];
  return [Math.min(Math.hypot(x, y), 1) * CLICK_MM / 2, ...[x, y].map((way) => (way * CLICK_MM) / 2 / LAYOUT.wheel.ring)];
}
const ROOM_MM = 260; // from the iPod to each side of the room it reflects
const KINDS = ['fitting', 'clear', 'steel', 'panel', 'button', 'wheel', 'gap', 'screen', 'plug'];
const PLUGS = Object.keys(CORDS);
const OUT_MM = 130; // how far a plug goes before it is gone
// How far out a plug is, in millimetres, when it is this far in, from 0 to 1. It lands gently. pluggedAt is the other way round.
export const outOf = (plugged) => OUT_MM * (1 - plugged) ** 2;
export const pluggedAt = (out) => 1 - Math.sqrt(Math.min(Math.max(out / OUT_MM, 0), 1));
// Looking in through the front, the clear layer makes the white behind it look nearer than it is. From the side it shows where
// it really lies, this much deeper.
const DEEPER_MM = 0.45;
// The cover of the FireWire port is open before the plug gets there, and shuts behind it. Gives the cosine and sine of its angle.
function swingOf(name, pose) {
  const part = name === 'cover' ? Math.min(pose.cable / 0.5, 1) : 0;
  const angle = (part * part * (3 - 2 * part) * COVER.opens * Math.PI) / 180;
  return [Math.cos(angle), Math.sin(angle)];
}
const LCD_MM = [LCD.mm, (LCD.mm * LCD.down) / LCD.across];
const LCD_PIXELS = `vec2(${LCD.across}., ${LCD.down}.)`;
// The LCD lies behind the front, so it is drawn this much larger to keep its pixels whole when seen squarely.
const LCD_SCALE = 1 + (BODY.front - LAYOUT.screenZ) / EYE;

const float = (value) => value.toFixed(5);
const pair = (values) => `vec2(${values.map(float)})`;
// How far a place on the top edge is from a part given as in ports.js.
const within = ([left, right, back, front, corner], place) => `box(${place} - ${pair([(left + right) / 2, (back + front) / 2])}, ${pair([(right - left) / 2, (front - back) / 2])}, ${float(corner)})`;
// What differs between the two top edges, for the shader: how far a place is from the nearest opening, how high the parts in and around
// the openings stand, and where the steel is cut.
const boxed = ({ middle: [x, y], wide, high, corner = high / 2 }) => [x - wide / 2, x + wide / 2, y - high / 2, y + high / 2, corner];
const TOP_EDGE = HAS_DOCK ? `
const float TOP_STEEL = .68;
float besideCable(vec2 p) { return 1.; } // the cable is at the other end
float fromPorts(vec2 p) { return ${IS_NANO_3 ? '9.' : IS_NANO || IS_CURVED ? within(SLOT, 'p') : `min(${IS_FLAT ? '' : `min(${within(boxed(IS_MINI ? PLATE_MINI : REMOTE), 'p')}, `}length(p - ${pair([JACK_X, LINE])}) - ${float(JACK.radius)}${IS_FLAT ? '' : ')'}, ${within(SLOT, 'p')})`}; }
float rimHeight(float away) { return 0.; }
bool isRim(float away) { return away > 0.; }
float besideJack(vec2 p) { return fromPorts(p) > ${float(-REMOTE.rim)} ? .05 : -3.; }
bool isCut(vec2 p) { return fromPorts(p) < .1; }` : GENERATION === 2 ? `
const float TOP_STEEL = .68; // in photos the steel is grayer than the white frames in it, though the room's ceiling is white
float opening(vec2 p) { return box(p, ${pair([OPENING.wide / 2, OPENING.high / 2])}, ${float(OPENING.corner)}); }
float fromPorts(vec2 p) {
  p.y -= ${float(LINE)};
  return min(min(opening(p + vec2(${float(ASIDE)}, 0.)), opening(p - vec2(${float(ASIDE)}, 0.))), length(p) - ${float(OPENING.high / 2)});
}
float rimHeight(float away) { return 0.; }
bool isRim(float away) { return away > ${float(-OPENING.frame)}; }
float besideJack(vec2 p) {
  if (p.x > ${float(-ASIDE / 2)}) return -5.;
  return plugsOut.x < 129. ? -1.9 : ${within(COVER.lip, 'p')} < 0. ? ${float(COVER.lipHeight)} : .08;
}
bool isCut(vec2 p) { return fromPorts(p) < .1; }` : `
const float TOP_STEEL = 1.;
float fromPorts(vec2 p) {
  vec2 socket = p - ${pair(SOCKET.middle)};
  float cut = (socket.x + abs(socket.y) - ${float((SOCKET.wide + SOCKET.high) / 2 - SOCKET.cut)}) * ${float(Math.SQRT1_2)};
  return min(min(max(box(socket, ${pair([SOCKET.wide / 2, SOCKET.high / 2])}, ${float(SOCKET.corner)}), cut) - ${float(SHELL)}, length(p - ${pair([0, LINE])}) - ${float(WELL)}), ${within(SLOT, 'p')});
}
float rimHeight(float away) { return .2 * smoothstep(0., .2, away) * (1. - smoothstep(.5, .85, away)); }
bool isRim(float away) { return away > 0.; }
float besideJack(vec2 p) { return p.x < ${float(-ASIDE / 2)} && fromPorts(p) > ${float(-SHELL)} ? 0. : -5.; }
bool isCut(vec2 p) { return box(p - vec2(0., ${float((PLATE.back + 8) / 2)}), ${pair([PLATE.half - 0.05, (8 - PLATE.back) / 2 - 0.05])}, ${float(PLATE.corner)}) < 0.; }`;
// Little light reaches the place where the cable's plug meets the top edge.
const BESIDE_CABLE = HAS_DOCK ? '' : `
float besideCable(vec2 p) {
  float cable = max(box(p - ${pair(SOCKET.middle)}, ${pair([CABLE.wide, CABLE.high])}, ${float(CABLE.corner)}), 0.) + plugsOut.x;
  return 1. - .4 * exp(-cable / 1.4);
}`;
// How much ink or etching lies at a place, in one area of the picture of marks.
const inked = (name, place) => `inked(${place}, ${pair(AREAS[name].low)}, ${pair(AREAS[name].high)}, ${pair(AREAS[name].corner)})`;

const HOLLOW_MM = 0.3; // estimated
// The front, for the shader. FRONT holds what its parts have in common, PANEL colors the white front, WHEEL the ring buttons, the wheel
// and Select, and SHADES darkens those.
const FRONT = HAS_CLICK_WHEEL ? '' : HAS_DOCK ? `
// The front is one piece. The wheel, all but its middle, and the four buttons are shallow hollows in it. This is how far a place
// lies outside the nearest one.
float fromHollows(vec2 p) {
  vec2 button = vec2(abs(abs(p.x) - ${float(LAYOUT.buttons.apart)}) - ${float(LAYOUT.buttons.apart / 2)}, p.y - ${float(LAYOUT.buttons.y)});
  float r = length(p - vec2(0., ${float(LAYOUT.wheel.y)}));
  return min(length(button) - ${float(LAYOUT.buttons.radius)}, max(r - ${float(LAYOUT.wheel.ring)}, ${float(LAYOUT.wheel.select)} - r));
}
float hollow(vec2 p) { return ${float(HOLLOW_MM)} * (smoothstep(-.4, .3, fromHollows(p)) - 1.); }` : `
// The height of the buttons, from 0 at the wheel to 1 at the outside.
float pressable(float across) { return ${float(RING.edge)} + ${float(RING.bulge)} * (1. - pow(abs(2. * clamp(across, 0., 1.) - 1.), 3.)); }
// Heights of the wheel's dish and of Select's dome at rest.
float dishHeight(float r) { return ${float(DISH.low)} + (r * r - ${float(DISH.from ** 2)}) / ${float(DISH.to ** 2 - DISH.from ** 2)}; }
float domeHeight(float r) { return ${float(DOME.top)} - ${float(DOME.drop)} * r * r / ${float(DOME.to ** 2)}; }

// Which ring button lies this way from the wheel's center, how far down it is, and how far away the nearest cut is.
vec2 ringSide(vec2 p) { return abs(p.x) > abs(p.y) ? vec2(sign(p.x), 0.) : vec2(0., sign(p.y)); }
float ringHeld(vec2 p) { return abs(p.x) > abs(p.y) ? (p.x > 0. ? held.y : held.w) : (p.y > 0. ? held.z : held.x); }
float ringSunk(vec2 p) { return ringHeld(p) * ${float(TIP)} * (dot(p, ringSide(p)) - ${float(HINGE)}); }
float fromCuts(vec2 p) { return abs(abs(p.x) - abs(p.y)) * ${float(Math.SQRT1_2)}; }
float acrossRing(float r) { return (r - ${float(LAYOUT.wheel.inner)}) / ${float(LAYOUT.wheel.ring - LAYOUT.wheel.inner)}; }

// How far the parts this way from the wheel's center stand above a spot. A button does not count itself.
// On a ring button only what a press adds counts: the light fitted to photos already holds the rest.
float rise(vec2 p, vec2 spot, float z, float low) {
  float r = length(p);
  if (kind == 4 && length(spot) > ${float(LAYOUT.wheel.inner - 0.2)}) {
    float edge = low - pressable(acrossRing(length(spot))) + pressable(0.);
    if (r < ${float(LAYOUT.wheel.inner)}) return edge;
    if (r > ${float(LAYOUT.wheel.ring)}) return edge - ${float(RING.edge - LAYOUT.front)};
    return ringSide(p) == ringSide(spot) ? 0. : low - ringSunk(p);
  }
  if (r > ${float(LAYOUT.wheel.ring)}) return ${float(LAYOUT.front)} - z;
  if (r > ${float(LAYOUT.wheel.inner)}) return pressable(acrossRing(r)) - ringSunk(p) * smoothstep(0., 2.5, fromCuts(p)) - z; // the wide light blurs the step at a cut
  if (r > ${float(LAYOUT.wheel.select)}) return kind == 5 ? 0. : dishHeight(r) - z;
  return kind == 4 ? 0. : domeHeight(r) - dot(selectSunk, vec3(1., p)) - z;
}
// How much sunlight reaches a spot, seen from it across the real heights. How soft the edges are is fitted to photos.
float sunlight(vec2 spot, float z, float low) {
  vec2 way = shadeWay();
  float slope = max(length(way), .01), horizon = 0., far = .12;
  for (int i = 0; i < 24; i++) {
    horizon = max(horizon, rise(spot + way / slope * far, spot, z, low) / far);
    far *= 1.17;
  }
  return 1. - .24 * smoothstep(.48, .93, horizon * slope);
}
// How much a step of this height, this far away, hides of the sky.
float hides(float height, float away) { return max(height, 0.) / (max(height, 0.) + max(away, 0.) + .05); }`;
const PRINT_SHADOW = HAS_DOCK ? '' : `
// The symbols on the top edge are printed on the clear layer, so they throw a soft shadow on the white under it.
float printShadow() {
  vec3 sun = normalize(SUN) * turn;
  vec2 p = own.xz + sun.xz / max(-sun.y, .35);
  float ink = 0.;
  // Blurred over about 0.7 mm, the middle of what photos show.
  for (int i = -3; i < 4; i++) for (int j = -3; j < 4; j++) {
    vec2 place = vec2(i, j), weight = 4. - abs(place);
    ink += weight.x * weight.y * ${inked('top', 'p + mat2(.1, .05, -.05, .1) * place')}; // turned, so the samples never line up with a stroke
  }
  return ink / 256.;
}`;
// Aluminium, blasted with fine beads: a dull metal with a grain that fades where screen pixels are too few to draw it. The fifth nano's is
// polished under its color, so it has no grain, and a gloss on top.
const ALUMINIUM = !HAS_ALUMINIUM ? '' : IS_NANO_5 ? `
    color = ${FACE};
    metal = 1.;
    rough = .3;
    blasted = true;` : `
    vec2 bead = ${IS_TUBE ? 'vec2(abs(own.x) - abs(own.z) + 99. * step(0., own.x), own.y)' : `(own.xy - (own.z - ${float(LAYOUT.front)}) * ownNormal.xy)`} * 11.; // so that it does not streak round the edge
    float shown = 1. - smoothstep(.35, 1.1, max(fwidth(bead.x), fwidth(bead.y)));
    vec2 speck = vec2(grain(bead), grain(bead + 57.)) - .5;
    n = normalize(n + turn * vec3(speck, 0.) * .05 * shown);
    color = ${FACE} * (1. + .22 * shown * speck.x);
    metal = 1.;
    rough = .82;
    blasted = true;`;
// How far forward the front lies here. The fourth and the fifth nano's curves.
const FRONT_Z = IS_CURVED ? 'frontAt(own.x)' : float(LAYOUT.front);
const FRONT_AT = !IS_CURVED ? '' : `
float frontAt(float x) { return ${float(OVAL.halfHeight)} * pow(max(1. - pow(abs(x) / ${float(OVAL.halfWidth)}, ${float(OVAL.power)}), 0.), ${float(1 / OVAL.power)}); }`;
const ETCHED = !IS_TUBE ? '' : `
    color = mix(color, vec3(${IS_NANO_2 || IS_CURVED ? '1.2' : '.96'}), .8 * ${inked('back', 'vec2(-own.x, own.y)')} * step(ownNormal.z, -.9)); // where the color is taken off`;
// The fifth nano's camera, in a plate of polished steel set flush into the back, with its microphone above it.
const CAMERA = !IS_NANO_5 ? '' : `
    vec2 fromLens = own.xy - ${pair([CAMERA_PLATE.middle[0], 33.2])};
    float plate = ${within(boxed(CAMERA_PLATE), 'own.xy')};
    if (ownNormal.z < -.5 && plate < .06) {
      float lens = length(fromLens), hole = length(own.xy - ${pair([CAMERA_PLATE.middle[0], 26])});
      color = vec3(.90, .90, .89) * mix(.3, 1., smoothstep(.0, .09, abs(plate)));
      blasted = false;
      rough = .22;
      color = mix(vec3(.05), color, smoothstep(.27, .33, hole));
      if (lens < 1.65) {
        color = mix(vec3(.012, .013, .02), vec3(.075), smoothstep(.68, .74, lens)) * mix(.35, 1., smoothstep(.02, .1, abs(lens - 1.55)));
        metal = 0.;
        rough = .05;
      }
    }`;
// The first nano's plate is set into the front as well as into the steel.
const AROUND_PLATE = !IS_NANO || IS_NANO_2 ? '' : `
    if (own.y > ${float(BODY.height / 2 - 1.3)} && ${within(boxed(PLATE_NANO), 'own.xz')} < -.02) discard;`;
// The third nano's openings below, and the strip around them: aluminium, blasted like the front, with a thin gap around it.
const PORTS_BELOW = !IS_NANO_3 ? '' : `
float fromPortsBelow(vec2 p) { return min(min(${within(boxed(DOCK), 'p')}, ${within(SLOT, 'p')}), length(p - ${pair([JACK_X, LINE])}) - ${float(JACK.radius)}); }`;
const STRIP_BELOW = !IS_NANO_3 ? '' : `
    float strip = ${within(boxed(STRIP), 'own.xz')};
    if (own.y > ${float(BODY.height / 2 - 1.3)} && !inner && ownNormal.z < .5) {
      if (strip < 0.) {
        color = vec3(.95, .955, .96) * (1. + .1 * (grain(own.xz * 11.) - .5));
        rough = .82;
        blasted = true;
      }
      open = mix(.35, 1., smoothstep(.03, .1, abs(strip)));
    }`;
const PANEL = HAS_CLICK_WHEEL ? `${ALUMINIUM}${ETCHED}${CAMERA}${AROUND_PLATE}
    // The sides of the well that the wheel lies in, and the soft shade of its edge.
    float beside = length(fromWheel) - ${float(LAYOUT.wheel.ring)};
    if (own.z > 0. && beside < .2 && ownNormal.z < .5) open = mix(.45, .85, smoothstep(-.5, 0., own.z - ${FRONT_Z}));
    else if (ownNormal.z > ${IS_CURVED ? '.95' : '.99'}) open = 1. - .08 * near(beside, .05, .7);` : HAS_DOCK ? `if (ownNormal.z > .99) {
      vec2 p = own.xy;
      const vec2 STEP = vec2(.06, 0.);
      vec2 slope = vec2(hollow(p + STEP.xy) - hollow(p - STEP.xy), hollow(p + STEP.yx) - hollow(p - STEP.yx)) / (2. * STEP.x);
      n = normalize(turn * vec3(-slope, 1.));
      // The white lies under clear plastic, so each edge shows twice: on the surface, and as a faint line below, which shifts with
      // the view. The edges facing the light throw a soft shadow.
      vec2 below = p - (toEye * turn).xy * .9;
      open = 1. - .07 * near(abs(fromHollows(below - vec2(0., .25))), .02, .3);
      open *= 1. - .12 * clamp((hollow(p + shadeWay() * .7) - hollow(p)) / ${float(HOLLOW_MM)}, 0., 1.);
      float ink = ${inked('buttons', 'p')};
      color = mix(color, vec3(.47, .47, .48), ink);
      glow = ink * light;
    }` : `rough = .25;
    // Beside the ring: the shade of its edge, its shadow, and the dark of the gap around it.
    float beside = length(fromWheel) - ${float(LAYOUT.wheel.ring)};
    if (beside < 4.6 && own.z > ${float(LAYOUT.front - 0.01)} && ownNormal.z > .9) {
      open = 1. - .07 * smoothstep(0., .5, .5 - ringSunk(fromWheel) * smoothstep(0., 1., fromCuts(fromWheel))) * near(beside, 0., .9);
      open *= sunlight(fromWheel, own.z, 0.);
    } else if (beside < .2) open = mix(OUTER_GAP, 1., smoothstep(-.2, 0., own.z - ${float(LAYOUT.front)}));
    if (ownNormal.y < -.9) color *= (1. - .4 * printShadow()) * besidePlugs(own.xz);`;
const WHEEL = HAS_CLICK_WHEEL ? `  } else if (kind == 5) {
    // Flat plastic with a dull surface: its color with white print, or on the silver ones white with gray print.
    color = mix(${WHEEL_FACE}, ${WHEEL_PRINT}, ${inked('ring', 'own.xy')});
    rough = .55;
${HAS_METAL_FRONT || IS_NANO_2 ? `  } else if (kind == 4) {${ALUMINIUM}${IS_CURVED ? '' : `
    n = normalize(n - turn * vec3(fromWheel, 0.) * .022); // slightly hollow: in Apple's pictures its shade runs the other way`}
` : ''}` : HAS_DOCK ? '' : `  } else if (kind == 4) {
    color = mix(color, vec3(.56, .56, .565), ${inked('ring', 'own.xy')});
  } else if (kind == 5) {
    float c = cos(turned), s = sin(turned);
    vec2 p = mat2(c, -s, s, c) * fromWheel;
    float speck = grain(p * 5.) + grain(p * 2.3 + 40.) - 1.;
    color = vec3(.945, .945, .938) * (1. + .012 * speck);
    n = normalize(n + turn * vec3(speck, grain(p * 5. + 9.) - .5, 0.) * .03);
    rough = .5;
`;
const SHADES = HAS_CLICK_WHEEL ? `  if (kind == 4 || kind == 5) {
    float r = length(fromWheel);
    open = mix(.45, 1., smoothstep(-.4, -.08, own.z - ${FRONT_Z}));
    // A pressed part lies in the shadow of the edge that stands above it, and sees less sky beside it.
    float edge = kind == 4 ? ${float(LAYOUT.wheel.select)} - r : ${float(LAYOUT.wheel.ring)} - r;
    float toSun = kind == 4 ? ${float(LAYOUT.wheel.select)} - length(fromWheel + shadeWay() * low) : ${float(LAYOUT.wheel.ring)} - length(fromWheel + shadeWay() * low);
    float down = clamp(low / .25, 0., 1.);
    open *= 1. - down * (.24 * near(toSun, -.15, .25) + .16 * near(edge, 0., .8));
    // Select stands above the wheel around it when that goes down, and throws a shadow on it.
    if (kind == 5) open *= 1. - down * (.2 * near(length(fromWheel + shadeWay() * low), ${float(LAYOUT.wheel.select - 0.1)}, ${float(LAYOUT.wheel.select + 0.35)}) + .1 * near(r - ${float(LAYOUT.wheel.select)}, 0., .6));
  }
` : HAS_DOCK ? '' : `  if (kind == 4 || kind == 5) {
    float out_ = length(fromWheel), across = acrossRing(out_), z = own.z - low;
    bool ringButton = kind == 4 && across > -.1;
    // Light fades inside the gaps, from their lower edge down and over about twice their width. Looking across a gap you see
    // only the top of its far side, which is still light.
    float neighbor = across > .01 ? ringSunk(sign(fromWheel) * abs(fromWheel.yx)) : low;
    float brim = ringButton ? (across > .995 ? ${float(LAYOUT.front)} : pressable(across) - max(low, neighbor)) : across < -.1 ? min(${float(DISH.low - 0.25)}, ${float(DOME.top - DOME.drop - 0.25)} - selectSunk.x) : ${float(RING.edge)} - max(ringSunk(fromWheel), 0.);
    open = mix(ringButton && across > .5 ? OUTER_GAP : .15, 1., smoothstep(ringButton && across > .01 ? -.32 : -.45, -.01, z - brim));
    // Each spot lies in the shadow of what stands higher, and sees less sky beside it.
    if (kind == 4 || ownNormal.z > .2) {
      // Skipped where nothing within reach stands higher, to save drawing time.
      if (kind == 4 ? low > 0. : out_ > 15.9 || out_ < 11.8) open *= sunlight(fromWheel, z, low);
      float walls = ringButton
        ? hides(rise(vec2(0.), fromWheel, z, low), out_ - ${float(LAYOUT.wheel.inner)}) + hides(low - neighbor, fromCuts(fromWheel))
        : kind == 4 ? hides(${float(DISH.low)} - z, ${float(DISH.from)} - out_) : 0.;
      open *= 1. - .3 * min(walls, 1.);
    }
  }
`;

// The backlit glass from left to right, beside its lamps, and how much of that light dark pixels let through. With a dock connector it is bluer.
const LIT = HAS_DOCK ? ['vec3(.60, .66, .93)', 'vec3(.67, .74, .99)', 'vec3(.82, .87, 1.)', 'vec3(.44, .42, .60)']
  : ['vec3(.72, .77, .90)', 'vec3(.82, .87, .99)', 'vec3(.97, .98, 1.)', 'vec3(.66, .575, .60)'];
// What a pixel shows. "picture" is its color, "idle" that of the bare rim and of the whole screen without power.
const PIXEL = HAS_COLOR ? `
  // By daylight the mirror behind the crystal gives back less than half, and little of the color. Lit, white is slightly blue.
  vec3 shown = texture2D(lcd, soft / ${LCD_PIXELS}).rgb;
  vec3 dull = mix(vec3(dot(shown, vec3(.3, .59, .11))), shown, .75);
  shown = mix(shown, vec3(dot(shown, vec3(.3, .59, .11))), min(.6 * dot(slant, slant), .4)); // colors fade from the side
  vec3 picture = mix((.035 + .5 * dull) * vec3(1., .985, .93) * daylight, (.03 + .97 * shown) * mix(vec3(.87, .915, 1.), vec3(.93, .96, 1.), across01) * mix(vec3(1.), hue, .5), light);
  idle = vec3(.075, .075, .085) * (.6 + .4 * daylight);
  glare *= .35;` : `
  // Without the backlight, dark pixels cast a faint shadow on the mirror behind them.
  float shadow = texture2D(lcd, (pixel - vec2(.35, .55)) / ${LCD_PIXELS}).a;
  float ink = texture2D(lcd, soft / ${LCD_PIXELS}).a;
  vec3 picture = mix(clear * (1. - .13 * shadow * (1. - light)), dark, ink);
  // Dark pixels lose contrast from the side.
  picture = mix(picture, clear, ink * min(.6 * dot(slant, slant), .4));`;
const VERTEX = `
precision highp float;
attribute vec3 corner, normal;
attribute vec4 tint;
uniform mat3 turn, stands; // how the light meets the body, and how the body is shown: the same but for Fill Screen
uniform vec2 stage;
uniform vec2 beyond; // how much further up and down than the stage the picture goes
uniform vec3 shift, sunk;
uniform vec2 swing; // how far the cover of the FireWire port is open
uniform float movesFrom; // only what lies further forward than this moves forward or back
uniform vec2 wider; // how much wider and taller the body is, to each side
varying vec3 at, facing, own, ownNormal;
varying vec4 dyed;
varying float low;
const vec2 HALF = vec2(${float(BODY.width / 2)}, ${float(BODY.height / 2)});
// Moves the edges outwards, with their profile as it is. The window and the wheel lie further in and stay.
vec2 stretched(vec2 p) {
  const float EDGE = ${IS_CURVED ? '1.5' : IS_TUBE ? float(TUBE.corner * 0.975) : '3.5'};
  vec2 q = abs(p), arc = q - HALF + ${float(CORNER)};
  bool atCorner = arc.x > 0. && arc.y > 0.;
  vec2 moves = atCorner ? vec2(step(${float(CORNER)} - EDGE, length(arc))) : step(HALF - ${IS_TUBE && !IS_CURVED ? 'vec2(EDGE, 3.5)' : 'EDGE'}, q);
  return p + sign(p) * moves * wider;
}
void main() {
  vec3 place = vec3(stretched(corner.xy), corner.z);
  vec3 straight = normal;
  if (swing.y > 0.) {
    mat2 opens = mat2(swing.x, -swing.y, swing.y, swing.x);
    place.xy = ${pair(COVER.hinge)} + opens * (place.xy - ${pair(COVER.hinge)});
    straight.xy = opens * straight.xy;
  }
  own = place;
  ownNormal = straight;
  low = dot(sunk, vec3(1., place.xy - vec2(0., ${float(LAYOUT.wheel.y)})));
  place += vec3(shift.xy, shift.z * step(movesFrom, place.z) - low);
  at = turn * place - vec3(0., 0., ${float(BODY.front)});
  vec3 shown = stands * place - vec3(0., 0., ${float(BODY.front)});
  facing = turn * (straight + vec3(sunk.yz * normal.z, 0.));
  dyed = tint;
  float w = 1. - shown.z / ${float(EYE)};
  gl_Position = vec4(shown.x * 2. / stage.x, -(shown.y * 2. + (beyond.x - beyond.y) * w) / (stage.y + beyond.x + beyond.y), -shown.z / 200. * w, w);
}`;

const FRAGMENT = `
precision highp float;
uniform sampler2D marks, lcd;
uniform samplerCube room;
uniform mat3 turn;
uniform int kind;
uniform float light, awake, turned, square;
uniform vec3 selectSunk, shift;
uniform vec2 wider;
uniform float holdAt; // how far the Hold switch has slid to the right
uniform vec2 plugsOut; // how far out the FireWire cable and the earphones are, in millimetres
uniform vec4 held; // Menu, Next, Play and Previous
varying float low;
varying vec3 at, facing, own, ownNormal;
varying vec4 dyed;
const float GAP = .16; // between two pixels of the LCD, as a part of their spacing
const vec3 SUN = vec3(-.35, -.62, .70);
const float OUTER_GAP = .45;
const float HALF_DEPTH = ${float(BODY.front)};
const vec2 HALF = ${pair([BODY.width / 2, BODY.height / 2])};

// 1 up to the inner distance, fading to 0 at the outer one.
float near(float gap, float inner, float outer) { return 1. - smoothstep(inner, outer, gap); }
float grain(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }

float inked(vec2 p, vec2 low, vec2 high, vec2 corner) {
  vec2 inside = step(low, p) * step(p, high);
  return texture2D(marks, (corner + (p - low) * ${float(MARKS_SCALE)}) / ${pair(MARKS_SIZE)}).a * inside.x * inside.y;
}

// A soft window, for the highlight on glossy plastic.
float windowPane(vec3 r, vec3 middle, vec2 size, float blur) {
  vec3 z = normalize(middle);
  vec3 x = normalize(cross(vec3(0., 1., 0.), z));
  vec3 y = cross(z, x);
  float ahead = dot(r, z);
  if (ahead <= 0.) return 0.;
  vec2 p = abs(vec2(dot(r, x), dot(r, y)) / ahead);
  return near(p.x, size.x - blur, size.x + blur) * near(p.y, size.y - blur, size.y + blur);
}
${SPREAD}// Limits the brightness without changing the hue.
float brightest(vec3 color) { return max(max(color.r, color.g), max(color.b, .001)); }
vec3 upTo(float most, vec3 color) { return color * min(1., most / brightest(color)); }
// A big lamp beside the viewer, with a slanted edge: the gloss across the front in Apple's pictures of the fifth and the first nano.
vec3 slantedLamp(vec3 r) {
  vec2 p = r.xy / max(r.z, .05) * ${float(EYE)};
  float inside = dot(p, ${IS_NANO ? 'vec2(.912, -.410)' : 'vec2(.884, -.468)'}) - ${float(BODY.width * (IS_NANO ? 0.18 : 0.104))};
  return vec3(.94, .98, 1.) * smoothstep(0., .3, inside) * near(length(p) / ${float(EYE)}, .12, .5) * clamp(.28 - .75 * p.y / ${float(BODY.height)}, 0., .7);
}
// What a ray leaving this point meets on the sides of the room. Level blurs it: 0 is a mirror, 9 one even color.
vec3 seen(vec3 r, float level) {
  vec3 from = at + vec3(0., 0., ${float(BODY.front)});
  vec3 way = 2. * step(0., r) - 1.;
  vec3 steps = (way * ${float(ROOM_MM)} - from) / (way * max(abs(r), 1e-5));
  vec3 hit = from + r * min(steps.x, min(steps.y, steps.z));
  hit.y = -hit.y;
  // Worked out here because graphics chips get it wrong where the level changes suddenly, as at the etching.
  float natural = log2(max(length(fwidth(hit)) * ${float(1024 / (2 * ROOM_MM))}, 1.));
#ifdef GL_EXT_shader_texture_lod
  vec3 light = textureCubeLodEXT(room, hit, max(level, natural)).rgb;
#else
  vec3 light = textureCube(room, hit, level).rgb;
#endif
  light = mix(vec3(dot(light, vec3(.3, .59, .11))), light, .6);
  return pow(light, vec3(1.5)) * (1. + light * light * light * light); // lamps and windows are far brighter than white paint
}

// The same for the front, where a sharp picture straight ahead would hide the menus. There the viewer is in the way.
vec3 gleam(vec3 r, float level) {
  return seen(r, r.z > 0. ? mix(8., level, smoothstep(.06, .3, length(r.xy))) : level);
}

float box(vec2 p, vec2 half_, float corner) {
  vec2 q = abs(p) - half_ + corner;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - corner;
}

// How far, in the body's own directions, light from the sun moves sideways for each millimeter it comes down.
vec2 shadeWay() {
  vec3 sun = normalize(SUN) * turn;
  return sun.xy / max(sun.z, .35);
}

// The color of a liquid crystal layer drifts with the angle it is seen at, given sideways and up or down: olive from
// low down, blue and pink towards the sides. Seen straight on, this is 1.
vec3 drift(vec2 slant) {
  float phase = 5.5 * slant.x * slant.x + 2.6 * slant.y * slant.y - 1.1 * slant.y + .7 * slant.x;
  vec3 from = vec3(-1., -.9, 1.3);
  return 1. + .1 * (cos(phase + from) - cos(from));
}

vec3 screen(vec2 p, vec3 toEye, vec3 r) {
  vec2 size = vec2(${float(LCD_MM[0] * LCD_SCALE)}, ${float(LCD_MM[1] * LCD_SCALE)});
  vec2 at01 = p / size + .5;
  float across01 = clamp((at01.x + at01.y) / 2., 0., 1.);
  vec2 slant = (toEye * turn).xy;
  vec3 hue = drift(slant + p * .01);

  // Without the backlight, a dull mirror behind the crystal returns the light the glass faces.
  float mirrored = min(.4 * dot(gleam(r, 5.5), vec3(.3, .59, .11)) + 1.2 * windowPane(r, SUN, vec2(.42, .3), .2), 1.8);
  vec3 daylight = hue * (.55 + .5 * min(mirrored, 1.15)) * mix(.94, 1.06, across01);
  float glare = .95 * max(mirrored - 1.15, 0.) * (1. - light); // a bright window turns the glass white
  // Lamps at both sides leak a little.
  float lamps = 0.;
  for (int i = 0; i < 3; i++) lamps += near(length((at01 - vec2(-.02, .17 + .33 * float(i))) / vec2(.2, .28)), 0., 1.);
  for (int i = 0; i < 2; i++) lamps += .8 * near(length((at01 - vec2(1.02, .22 + .56 * float(i))) / vec2(.11, .38)), 0., 1.);
  lamps = clamp(lamps, 0., 1.) * .8;
  vec3 lit = mix(mix(${LIT[0]}, ${LIT[1]}, across01), ${LIT[2]}, lamps) * hue;

  // Colors measured in photos. Crystal without power is pale by daylight, but blocks most of the backlight. That is the bare
  // rim, the gaps between pixels, and the whole glass when the iPod is off.
  vec3 idle = mix(vec3(.64, .665, .565) * daylight, vec3(.46, .39, .42) * hue * (1. + .35 * lamps), light);
  vec3 clear = mix(vec3(.57, .59, .475) * daylight, lit, light);
  vec3 dark = mix(vec3(.335, .29, .185) * daylight, lit * ${LIT[3]}, light);

  vec2 pixel = at01 * ${LCD_PIXELS};
  vec2 soft = floor(pixel) + .5;
  vec2 width = max(fwidth(pixel), 1e-4);
  if (square < .5) {
    // Tilted: soften only the pixel edges.
    vec2 edge = floor(pixel + .5);
    soft = edge + clamp((pixel - edge) / width, -.5, .5);
  }
  float inside = step(0., at01.x) * step(at01.x, 1.) * step(0., at01.y) * step(at01.y, 1.);${PIXEL}
  // How much of this spot the gaps between pixels cover: measured, not sampled, so that small sizes show an even grid.
  // It fades out where screen pixels are too few to draw it.
  vec2 low = pixel - width / 2., high = pixel + width / 2.;
  vec2 gaps = (floor(high) - floor(low)) * GAP + max(fract(high) - 1. + GAP, 0.) - max(fract(low) - 1. + GAP, 0.);
  gaps = clamp(gaps / width, 0., 1.);
  float gap = (1. - (1. - gaps.x) * (1. - gaps.y)) * near(max(width.x, width.y), .4, .6);
  vec3 color = mix(idle, picture, inside * awake * (1. - ${HAS_COLOR ? '.15' : '.4'} * gap));${HAS_CLICK_WHEEL && !HAS_COLOR ? `
  color = mix(color, lit * .95, light * (1. - inside)); // in photos of lit units the bare rim glows too` : ''}

  float edge = -box(p, vec2(${float(LAYOUT.window.width / 2)}, ${float(LAYOUT.window.height / 2)}), ${float(LAYOUT.window.corner)});
  float fromBorder = edge - ${float(LAYOUT.screenBorder)};
  // The shell's opening throws a soft shadow on the glass below it, on the sides facing the light, so it moves as the iPod
  // turns. A little shade lies along every side. The backlight fills both in.
  vec2 above = p + shadeWay() * ${float(LAYOUT.front - LAYOUT.screenZ)};
  float reached = -box(above, vec2(${float(LAYOUT.window.width / 2)}, ${float(LAYOUT.window.height / 2)}), ${float(LAYOUT.window.corner)});
  float shade = mix(.42, 1., smoothstep(-1.4, 2., reached)) * (1. - .2 * near(fromBorder, 0., 1.8));
  // From a steep angle the unlit glass loses its color.
  color = mix(color, vec3(dot(color, vec3(.3, .59, .11))), .8 * smoothstep(.3, .7, dot(slant, slant)) * (1. - light));
  color = mix(color, vec3(.97, .96, .94), glare) * mix(shade, 1., .7 * light);
  return mix(vec3(.05), color, clamp(fromBorder / max(fwidth(edge), 1e-4) + .5, 0., 1.));
}

${FRONT}${FRONT_AT}
${TOP_EDGE}${BESIDE_CABLE}${PORTS_BELOW}
// Little light reaches the place where a plug meets the top edge.
float besidePlugs(vec2 p) {${HAS_JACK_BELOW ? `
  return 1.; // they are at the other end` : `
  float earphones = max(length(p - ${pair([JACK_X, LINE])}) - ${float(EARPHONES.wide)}, 0.) + plugsOut.y;
  return besideCable(p) * (1. - .4 * exp(-earphones / 1.2));`}
}
// How high the top edge stands there, as in ports.js: a rounded rim beside each opening, and the Hold switch in its slot.
float portHeight(vec2 p) {
  float away = fromPorts(p);
  if (isRim(away)) return rimHeight(away);
  if (p.x ${ASIDE < 0 ? '>' : '<'} ${float(ASIDE / 2)}) return besideJack(p);
  vec2 knob = p - vec2(holdAt, 0.);
  return ${HAS_DOCK ? '' : `${within(RIDGE, 'knob')} < 0. ? .4 : `}${within(KNOB, 'knob')} < 0. ? ${IS_CURVED ? float(KNOB_UP) : '.12'} : -1.2;
}
// How much light reaches a place on the top edge: the sun, seen across the real heights, and the sky beside the rims.
float portLight(vec2 p, float z) {
  vec3 sun = normalize(SUN) * turn;
  vec2 way = sun.xz / max(-sun.y, .35);
  float slope = max(length(way), .01), horizon = 0., far = .1;
  for (int i = 0; i < 28; i++) {
    horizon = max(horizon, (portHeight(p + way / slope * far) - z) / far);
    far *= 1.13;
  }
  float beside = fromPorts(p) - .7;
  return (1. - .24 * smoothstep(.35, 1.4, horizon * slope)) * (1. - ${IS_TUBE ? '0.' : '.09'} * step(0., beside) * near(beside, 0., 1.1));
}

${PRINT_SHADOW}
void main() {
  vec3 toEye = normalize(vec3(0., 0., ${float(EYE)}) - at);
  vec3 n = normalize(facing);
  bool inner = dot(n, toEye) < 0.; // the inside of a shell part
  if (inner && kind != 1) n = -n;
  float grazing = pow(1. - max(dot(n, toEye), 0.), 5.);
  vec2 fromWheel = own.xy - vec2(0., ${float(LAYOUT.wheel.y)});

  if (kind == 1) {
    if (dot(facing, toEye) < 0.) discard;
    float mark = ${inked('top', 'own.xz')} * step(ownNormal.y, -.9); // never with a dock connector, where the clear part is flat
    // Seen from the front, only the rim outside the white layer looks milky.
    float rim = smoothstep(-1.9, -1.4, box(own.xy, HALF + wider, ${float(CORNER)})) * step(.5, ownNormal.z);
    float milky = max(mark, max(.3 * rim, .16 * (1. - smoothstep(.3, .9, ownNormal.z))));${IS_CURVED ? `
    float sideways = max(step(ownNormal.z, .5), smoothstep(.96, .995, abs(turn[0].z))); // the edge of the glass is black, and so is all of it from the side` : ''}
    // Over the window there is a gap of air behind the clear front, so light bounces off three surfaces instead of one.
    float glass = 1. - smoothstep(-.1, .1, box(own.xy - vec2(0., ${float(LAYOUT.window.y)}), ${pair([LAYOUT.window.width / 2, LAYOUT.window.height / 2])}, ${float(LAYOUT.window.corner)}));
    float shine = mix(.055, .11, glass) + .75 * grazing;
    vec3 reflected = gleam(reflect(-toEye, n), 2.5) * shine;
    gl_FragColor = vec4(mix(vec3(.93, .945, .96), vec3(.5), mark) * milky + reflected, milky + shine * (1. - milky) * .6);
${IS_CURVED ? '    gl_FragColor = mix(gl_FragColor, vec4(vec3(.02) + .3 * reflected, 1.), sideways);\n' : ''}    return;
  }
  if (kind == 7) {
    gl_FragColor = vec4(screen(own.xy - vec2(0., ${float(LAYOUT.window.y)}), toEye, reflect(-toEye, n)), 1.);
    return;
  }
  // Light enters the gap around the ring through the clear front, so it is gray where the others are nearly black.
  if (kind == 6) { gl_FragColor = vec4(vec3(length(fromWheel) > 25. ? OUTER_GAP : ${GAP_SHADE}), 1.); return; }

  vec3 color = ${HAS_ALUMINIUM ? 'vec3(.955, .957, .955)' : FACE};
  float metal = 0., rough = .05, open = 1., glow = 0.;
${HAS_ALUMINIUM ? '  bool blasted = false;\n' : ''}  if (kind == 0) {
    color = dyed.rgb;${IS_TUBE ? `
    color = mix(color, vec3(${IS_BLACK ? '.72' : '.52, .53, .55'}), ${inked('top', 'own.xz')} * step(ownNormal.y, -.9)); // printed on the cap` : ''}
    metal = dyed.a;
    rough = .22;
    // Less light reaches the bottom of the ports.
    float z = abs(own.y) - ${float(TOP)};
    open = mix(.8, 1., smoothstep(-7., 0., z));
    if (own.y < -40.) open *= mix(1., portLight(own.xz + vec2(shift.x, 0.), z), smoothstep(-3., -1.5, z)) * besidePlugs(own.xz); // deeper down, the colors already hold the shade
  } else if (kind == 2) {
    if (own.y < ${float(1.3 - BODY.height / 2)} && isCut(own.xz)${HAS_DOCK ? ` || own.y > ${float(BODY.height / 2 - 1.3)} && ${IS_NANO_3 ? 'fromPortsBelow(own.xz)' : within(boxed(IS_NANO ? PLATE_NANO : DOCK), 'own.xz')} < ${IS_NANO ? '-.02' : '.1'}` : ''}) discard; // the ports are set into it
    metal = 1.;
    float etched = inner ? 0. : ${inked('back', 'vec2(-own.x, own.y)')} * step(ownNormal.z, -.9)${HAS_DOCK ? ` + ${inked('top', 'own.xz')} * step(ownNormal.y, -.9)` : ''};
    rough = inner ? .4 : ownNormal.z > .5 ? 1. : etched; // the lip facing the front is a cut edge, not polished
    color = mix(${BACK}, vec3(${HAS_DOCK ? `ownNormal.y < -.9 ? ${IS_NANO ? '1.4' : '1.12'} : 1.75` : '1.75'}), etched) * mix(1., TOP_STEEL, smoothstep(.6, 1., -ownNormal.y));
    // Pressed steel is never quite flat; a slight bulge lets reflections sweep across it.
    n = normalize(n + turn * vec3(own.xy * .0012, 0.) * smoothstep(.96, 1., abs(ownNormal.z)));${STRIP_BELOW}
  } else if (kind == 3) {
    ${PANEL}
${WHEEL}  } else if (kind == 8) {
    color = dyed.rgb;
    metal = dyed.a;
    rough = mix(.35, .12, metal);
  }

${SHADES}  vec3 r = reflect(-toEye, n);
  float lit = max(dot(n, normalize(SUN)), 0.);
  float sky = .5 - .5 * n.y;
  // How strongly the light models each part, fitted to photos: least on the front, most on Select and the wheel, whose curves are shallow.
  float modeled = kind == 5 || kind == 4 && length(fromWheel) < 8. ? .5 : kind == 4 ? .33 : .15;
  // It counts only a curve's own slope. Turning the iPod changes the light on all of its white parts alike.
  float level = max(dot(turn * vec3(0., 0., 1.), normalize(SUN)), 0.);
  vec3 plastic = color * (.93 + .15 * (level - .7) + modeled * (lit - level) + .05 * sky);
  plastic += gleam(r, min(1.5 + 22. * rough, 9.)) * (${IS_BLACK && !HAS_ALUMINIUM ? '.008' : '.035'} + .4 * grazing) * (1. - rough);
${!HAS_CLICK_WHEEL ? `  if (kind == 3) plastic *= 1. - .07 * pow(clamp(.5 - .5 * own.x / HALF.x, 0., 1.), 4.); // Apple's pictures shade the left side
` : ''}${IS_FLAT && !HAS_ALUMINIUM ? `  if (kind == 3) {
${IS_NANO || IS_BLACK ? '' : `    vec2 share = .5 + .5 * own.xy / HALF;
    plastic *= 1. - .1 * share.y * (1. - .75 * share.x); // the white fifth is grayer towards its lower left corner
`}    plastic += slantedLamp(r);
  }
` : ''}  plastic += .1 * windowPane(r, SUN, vec2(.42, .3), .05 + rough) * (1. - 1.6 * rough);
  // Bright white levels off instead of burning out, so that shapes stay visible from the side.
  plastic = mix(plastic, 1. - .08 * exp(-(plastic - .92) / .08), step(.92, plastic));
  vec3 steel = color * (seen(r, 9. * rough) + .06 * smoothstep(0., .3, rough));
${HAS_ALUMINIUM ? `  // The blasted metal shows little of the room. Mostly it has a wide, soft sheen from the lamp, and its bright places level off.
  if (blasted) {
    // Apple's studio is lit evenly all round: a front turned aside stays as light. So only the slope up or down counts, not the turn.
    vec3 upright = vec3(0., n.y, sqrt(1. - n.y * n.y));
    vec3 lamp = normalize(SUN) * 130.;
${IS_CURVED && !IS_NANO_5 ? '    lamp.y += 1.5 * at.y; // in Apple\'s pictures of these two the light is even from top to bottom\n' : IS_NANO_3 ? '    lamp.y += at.y;\n' : ''}    lamp.x = at.x;
    // Tilted, the face meets the light that the table gives back. One shift for the whole body keeps the fade down its front.
    vec3 face = turn[2] * sign(turn[2].z + 1e-4);
    lamp.y += smoothstep(.1, .5, abs(face.y)) * clamp(2. * face.y * face.z / max(2. * face.z * face.z - 1., .05) * lamp.z, -300., 300.);
    float sheen = pow(max(dot(upright, normalize(normalize(lamp - at) + vec3(0., toEye.y, length(toEye.xz)))), 0.), 7.);
    steel = mix(steel, color * (.39 + .1 * sky + .16 * max(dot(upright, normalize(normalize(SUN) * 130. - at)), 0.) + .52 * sheen), .9);
    steel = mix(steel, 1. - .25 * exp(-(steel - .75) / .25), step(.75, steel));${IS_NANO_5 ? `
    steel += gleam(r, 1.5) * (.07 + .6 * grazing) + .16 * windowPane(r, SUN, vec2(.42, .3), .06);` : ''}
    // The spread across is that of a view from straight ahead. It gives way to that of a turned view.
    float facing01 = abs(turn[2].z), place = .5 + .5 * own.x * sign(turn[2].z) / HALF.x;
    float straight = across(place);${IS_NANO_5 ? `
    // A tall lamp with a sharp right edge draws a stripe down the front. Fitted to Apple's picture of the silver one.
    float side = .54 * (place - .5);
    straight *= mix(mix(.9, 1.32, smoothstep(-.15, .1, side)), mix(1., .75, smoothstep(.15, .9, side)), smoothstep(.135, .15, side));` : ''}${IS_CURVED ? `
    float aside = turn[0].z * sign(turn[2].z);
    straight = mix(straight, turnedLight(aside < 0. ? place : 1. - place), smoothstep(0., .5, abs(aside)));
    steel *= mix(straight, sideLight(.5 + .5 * own.z / HALF_DEPTH)${IS_NANO_5 && IS_BLACK ? ' * 2.' : ''}, smoothstep(.75, 1., abs(aside)));` : IS_TUBE ? `
    // Turned, two lamps draw light bands down the rounded sides: what counts is where the metal faces.
    float edge = smoothstep(.15, .7, abs(ownNormal.x));
    float faces = atan(n.x, n.z) / 3.1416;
    steel *= mix(around(.5 + mix(abs(faces), faces, edge)), // the flat front is as light turned either way
      straight * (1. - .3 * edge), smoothstep(.45, .95, facing01));` : `
    steel *= mix(1., straight, smoothstep(.5, .95, facing01));`}
    steel *= down(.5 + .5 * own.y / HALF.y);
${HAS_METAL_FRONT && IS_BLACK ? '    steel *= mix(.62, 1., smoothstep(.5, .95, facing01)); // Apple\'s black front darkens as it turns; the silver one hardly does\n' : ''}    steel = upTo(max(${IS_TUBE && !IS_CURVED ? '.92 + .08 * edge' : '.92'}, brightest(color) * .9), steel); // so that the etching still shows
  }
` : ''}  gl_FragColor = vec4(mix(mix(plastic, steel, metal) * open, vec3(1., .3, .24), glow), 1.);
}`;

const ATTRIBUTES = [['corner', 3], ['normal', 3], ['tint', 4]];
const UNIFORMS = ['turn', 'stands', 'stage', 'beyond', 'plugsOut', 'shift', 'movesFrom', 'kind', 'light', 'awake', 'turned', 'square', 'held', 'selectSunk', 'sunk', 'holdAt', 'wider', 'swing'];
// Resolves to { draw, setScreen }. Rejects when WebGL is unavailable.
// draw takes the view, the stage size in millimetres and the pose: hold, light, awake (the LCD has power) and each button from 0 to 1, turned in degrees,
// how far in the plugs are, from 0 to 1, loose: where a hand has carried them, as in cords.js, and lean: where on Select the finger is, from -1 to 1 across and down. "fitted" says that LCD pixels are whole on the page.
// "wider" moves the edges of the body outwards, in millimetres to each side. "lit" is a view of its own for the light, for a body that keeps still.
// "above" and "below" say how many millimetres the canvas goes on above and below the stage. "cords" holds the skin of each cord that shows.
export async function createBody(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true });
  if (!gl) throw new Error('WebGL is not available');
  const model = buildParts();
  const marks = paintMarks();
  const sides = paintRoom();
  let uniforms, slots, parts, latest, pixels, skin, corners;

  function setUp() {
    gl.getExtension('OES_standard_derivatives');
    gl.getExtension('EXT_shader_texture_lod');
    const sharper = gl.getExtension('EXT_texture_filter_anisotropic'); // keeps small print readable at a slant
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, `#extension GL_OES_standard_derivatives : enable\n#extension GL_EXT_shader_texture_lod : enable\n${FRAGMENT}`]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`Body shader: ${gl.getProgramInfoLog(program)} ${gl.getAttachedShaders(program).map((s) => gl.getShaderInfoLog(s))}`);
    }
    gl.useProgram(program);
    uniforms = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));
    slots = ATTRIBUTES.map(([name, size]) => ({ slot: gl.getAttribLocation(program, name), size }));
    slots.forEach(({ slot }) => gl.enableVertexAttribArray(slot));
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.ALPHA, gl.ALPHA, gl.UNSIGNED_BYTE, marks);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (sharper) gl.texParameteri(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.uniform1i(gl.getUniformLocation(program, 'marks'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, gl.createTexture());
    sides.forEach((picture, i) => gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture));
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.uniform1i(gl.getUniformLocation(program, 'room'), 1);
    // The LCD keeps the last texture unit active, so setScreen can upload straight to it.
    const lcd = 2;
    gl.activeTexture(gl.TEXTURE0 + lcd);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, 'lcd'), lcd);

    parts = model.map(({ name, kind, vertices }) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
      return { name, kind, buffer, count: vertices.length / FLOATS_PER_VERTEX };
    });
    [skin, corners] = [gl.createBuffer(), gl.createBuffer()];
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, corners);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, SKIN_INDICES, gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  function setScreen(image) {
    pixels = image;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  }

  function drawCord(vertices) {
    gl.uniform3f(uniforms.shift, 0, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, skin);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
    const [corner, normal, tint] = slots.map(({ slot }) => slot);
    gl.vertexAttribPointer(corner, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(normal, 3, gl.FLOAT, false, 24, 12);
    gl.disableVertexAttribArray(tint);
    gl.vertexAttrib4fv(tint, CORD);
    gl.drawElements(gl.TRIANGLES, SKIN_INDICES.length, gl.UNSIGNED_SHORT, 0);
    gl.enableVertexAttribArray(tint);
  }

  function draw(...request) {
    latest = request;
    const [view, width, height, pose, { fitted = true, wider = [0, 0], lit = view, above = 0, below = 0, cords = {} } = {}] = request;
    gl.uniform2fv(uniforms.wider, wider);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix3fv(uniforms.turn, false, axes(lit).flat());
    gl.uniformMatrix3fv(uniforms.stands, false, axes(view).flat());
    gl.uniform2f(uniforms.stage, width, height);
    gl.uniform2f(uniforms.beyond, above, below);
    gl.uniform2fv(uniforms.plugsOut, PLUGS.map((name) => outOf(pose[name])));
    gl.uniform1f(uniforms.light, pose.light);
    gl.uniform1f(uniforms.awake, pose.awake);
    gl.uniform1f(uniforms.turned, (pose.turned * Math.PI) / 180);
    gl.uniform4fv(uniforms.held, Object.keys(RING_BUTTONS).map((name) => pose[name]));
    gl.uniform3fv(uniforms.selectSunk, sunkPlane('select', pose));
    gl.uniform1f(uniforms.holdAt, (1 - pose.hold) * HOLD_TRAVEL_MM);
    gl.uniform1f(uniforms.square, fitted && !view.yaw && !view.pitch ? 1 : 0);
    for (const { name, kind, buffer, count } of parts) {
      const isPlug = PLUGS.includes(name);
      if (isPlug && (!pose[name] || wider[0])) continue; // gone, or beyond the edges of the screen
      const moved = isPlug ? shiftOf(view, name, outOf(pose[name]), pose.loose[name]) : [name === 'hold' ? (1 - pose.hold) * HOLD_TRAVEL_MM : 0, 0, name === 'panel' || name === 'surround' ? -DEEPER_MM * (1 - Math.abs(axes(view)[2][2])) : 0];
      gl.uniform3fv(uniforms.shift, moved);
      gl.uniform2fv(uniforms.swing, swingOf(name, pose));
      gl.uniform1f(uniforms.movesFrom, isPlug ? -1000 : 8); // the edges of the window stay where they meet the body
      gl.uniform3fv(uniforms.sunk, sunkPlane(name, pose));
      gl.uniform1i(uniforms.kind, KINDS.indexOf(kind));
      gl[kind === 'clear' ? 'enable' : 'disable'](gl.BLEND);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      let offset = 0;
      for (const { slot, size } of slots) {
        gl.vertexAttribPointer(slot, size, gl.FLOAT, false, FLOATS_PER_VERTEX * 4, offset * 4);
        offset += size;
      }
      gl.drawArrays(gl.TRIANGLES, 0, count);
      if (cords[name]) drawCord(cords[name]);
    }
  }

  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    setUp();
    if (pixels) setScreen(pixels);
    if (latest) draw(...latest);
  });
  setUp();
  return { draw, setScreen };
}
