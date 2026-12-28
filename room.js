// The room that the iPod's shiny parts reflect: an invented one, painted as the six inner sides of a box.
const SIZE = 1024;
// At the iPod's height, three walls fade from white to cool gray, so that its steel sides look as in Apple's product picture.
const FADED = ['#dadbdd', '#d8d8db', '#d1d2d6', '#c0c2c9', '#a9aeb8', '#959fab'];

function side(paint) {
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE });
  const c = canvas.getContext('2d');
  c.filter = 'blur(2px)'; // the room is slightly out of focus; Safari ignores this
  const rect = (color, x, y, width, height) => { c.fillStyle = color; c.fillRect(x, y, width, height); };
  const fade = (colors, x, y, width, height, sideways = false) => {
    const gradient = c.createLinearGradient(x, y, sideways ? x + width : x, sideways ? y : y + height);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    rect(gradient, x, y, width, height);
  };
  const glow = (color, x, y, radius) => {
    const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    rect(gradient, x - radius, y - radius, 2 * radius, 2 * radius);
  };
  // Daylight through a window with a frame.
  const window = (x, y, width, height, across, down) => {
    rect('#1d1c1b', x - 14, y - 14, width + 28, height + 28);
    fade(['#fff', '#fff', '#e3ebf2', '#b9c4c4'], x, y, width, height);
    for (let i = 1; i < across; i++) rect('#1d1c1b', x + (width * i) / across - 5, y, 10, height);
    for (let i = 1; i < down; i++) rect('#1d1c1b', x, y + (height * i) / down - 5, width, 10);
  };
  paint({ c, rect, fade, glow, window });
  return canvas;
}

const fadedWall = (rect, fade) => {
  rect(FADED[0], 0, 0, SIZE, SIZE);
  fade(FADED, 0, 345, SIZE, 335);
  rect(FADED.at(-1), 0, 680, SIZE, SIZE - 680);
};

// In the order WebGL numbers the sides: right, left, ceiling, table, behind the viewer, behind the iPod.
export const paintRoom = () => [
  side(({ rect, fade, glow }) => {
    fadedWall(rect, fade);
    glow('#ffe9c8cc', 300, 330, 300);
    rect('#f8ead0', 262, 270, 76, 100); // a lamp
    rect('#141312', 294, 370, 12, 330);
    rect('#191817', 560, 180, 330, 420); // a picture
    rect('#a7a39b', 582, 202, 286, 376);
    fade(['#4a4039', '#332c27'], 0, 760, SIZE, 264);
  }),
  side(({ rect, fade, window }) => {
    fadedWall(rect, fade);
    window(250, 90, 520, 640, 2, 3);
    fade(['#4a4039', '#332c27'], 0, 800, SIZE, 224);
  }),
  side(({ rect, fade, glow }) => {
    fade(['#e6e3de', '#d2cfca'], 0, 0, SIZE, SIZE);
    glow('#fff9', 512, 560, 480);
    rect('#fff', 300, 440, 424, 210); // a light panel
  }),
  side(({ rect, fade }) => {
    fade(['#77706a', '#8a837c', '#67615c'], 0, 0, SIZE, SIZE);
    for (let x = 0; x < SIZE; x += 128) rect('#4a4541', x, 0, 4, SIZE);
    rect('#f1efea', 610, 300, 230, 300); // a sheet of paper
  }),
  side(({ c, rect, fade, window }) => {
    fadedWall(rect, fade);
    window(130, 130, 330, 430, 2, 2);
    rect('#3b342e', 640, 250, 250, 520); // a cupboard
    c.fillStyle = '#2c2a29'; // the back of a chair
    c.beginPath();
    c.roundRect(60, 660, 420, 420, 70);
    c.fill();
    fade(['#4a4039', '#332c27'], 0, 800, SIZE, 224);
  }),
  side(({ rect, fade }) => {
    fade(['#d9d6d0', '#bcb8b1', '#908c86'], 0, 0, SIZE, SIZE);
    fade(['#fbf9f4', '#e2dfd8'], 90, 200, 210, 520);
    rect('#4b443d', 720, 160, 180, 640);
    fade(['#4a4039', '#332c27'], 0, 800, SIZE, 224);
  }),
];
