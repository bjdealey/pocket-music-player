// The room that the iPod's shiny parts reflect: like the studio of Apple's product pictures, painted as the six inner sides of a box.
const SIZE = 1024;
// At the iPod's height, three walls fade so that its steel back and sides are as light as in Apple's pictures of the classic.
const FADED = ['#d6d7da', '#d2d3d6', '#cecfd2', '#cacbce', '#c4c5c8', '#c0c1c4', '#b8b9bc'];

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
  paint({ rect, fade, glow });
  return canvas;
}

// The band at each end gives the steel its dark lines along the edges.
const fadedWall = ({ fade }) => {
  fade([...Array(4).fill(FADED[0]), ...FADED, '#c0c1c4', '#c0c1c4', '#bcbdc0', '#b2b3b6'], 0, 0, SIZE, SIZE);
  fade(['#33363d', '#33363d00'], 0, 0, 110, SIZE, true);
  fade(['#33363d00', '#33363d'], SIZE - 110, 0, 110, SIZE, true);
};

// In the order WebGL numbers the sides: right, left, ceiling, table, behind the viewer, behind the iPod.
export const paintRoom = () => [
  side(fadedWall),
  side(fadedWall),
  side(({ rect, fade, glow }) => {
    fade(['#e6e3de', '#d2cfca'], 0, 0, SIZE, SIZE);
    glow('#fff9', 512, 560, 480);
    rect('#fff', 300, 440, 424, 210); // a light panel
  }),
  side(({ rect, fade }) => {
    fade(['#b3b0ac', '#bab7b2', '#a5a29d'], 0, 0, SIZE, SIZE); // light, as in the pictures of iPods that lie down
    for (let x = 0; x < SIZE; x += 128) rect('#8d8984', x, 0, 4, SIZE);
    rect('#f1efea', 610, 300, 230, 300); // a sheet of paper
  }),
  side(fadedWall),
  side(({ rect, fade }) => {
    fade(['#d9d6d0', '#bcb8b1', '#908c86'], 0, 0, SIZE, SIZE);
    fade(['#fbf9f4', '#e2dfd8'], 90, 200, 210, 520);
    rect('#4b443d', 720, 160, 180, 640);
    fade(['#4a4039', '#332c27'], 0, 800, SIZE, 224);
  }),
];
