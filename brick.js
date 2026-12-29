// The hidden game: a small Breakout. The wall is measured in a photo; the rules are this simulator's own.
import { IS_MINI, IS_CURVED, IS_NANO_5 } from './generation.js?v=2f20417cc6';

export const FIELD = IS_MINI ? { width: 138, height: 91 } : { width: 160, height: IS_NANO_5 ? 237 : IS_CURVED ? 200 : 111 };
export const COLUMNS = IS_MINI ? 10 : 12;
const ROWS = 2;
// One cell, including the gap beside it (2 px) and below it (3 px). Measured in a photo.
export const BRICK = { left: 2, width: 13, height: 7, top: 3 };
export const PADDLE = { width: 26, height: 3, y: FIELD.height - 7 };
export const BALL = 3;
const BALLS = 3;
const SPEED = 75;
const FASTER_PER_LEVEL = 1.12;
const PIXELS_PER_COUNT = 3;

const fullWall = () => Array(COLUMNS * ROWS).fill(true);
const clamp = (value, least, most) => Math.min(Math.max(value, least), most);

export function createGame() {
  const game = { bricks: fullWall(), paddle: (FIELD.width - PADDLE.width) / 2, balls: BALLS, score: 0, level: 1, moving: false, ball: null };
  rest(game);
  return game;
}

function rest(game) {
  game.moving = false;
  game.ball = { x: game.paddle + (PADDLE.width - BALL) / 2, y: PADDLE.y - BALL, dx: 0, dy: -1 };
}

export function serve(game) {
  if (game.moving) return;
  if (!game.balls) Object.assign(game, createGame());
  game.moving = true;
  aim(game, 0.4);
}

// slant runs from -1 (hard left) to 1 (hard right).
function aim({ ball }, slant) {
  ball.dx = slant * 0.85;
  ball.dy = -Math.sqrt(1 - ball.dx ** 2);
}

export function movePaddle(game, counts) {
  game.paddle = clamp(game.paddle + counts * PIXELS_PER_COUNT, 0, FIELD.width - PADDLE.width);
  if (!game.moving && game.balls) rest(game);
}

export function step(game, seconds) {
  let distance = SPEED * FASTER_PER_LEVEL ** (game.level - 1) * seconds;
  // Moves of 1 px or less keep the ball from passing through a brick.
  while (game.moving && distance > 0) {
    move(game, Math.min(distance, 1));
    distance -= 1;
  }
}

function move(game, distance) {
  const { ball } = game;
  ball.x += ball.dx * distance;
  if (ball.x < 0 || ball.x > FIELD.width - BALL) {
    ball.x = clamp(ball.x, 0, FIELD.width - BALL);
    ball.dx = -ball.dx;
  }
  if (hitBrick(game)) {
    ball.dx = -ball.dx;
    ball.x += ball.dx * distance;
  }

  ball.y += ball.dy * distance;
  if (ball.y < 0) {
    ball.y = 0;
    ball.dy = -ball.dy;
  }
  if (hitBrick(game)) {
    ball.dy = -ball.dy;
    ball.y += ball.dy * distance;
  }

  if (!game.bricks.includes(true)) {
    game.level += 1;
    game.bricks = fullWall();
    rest(game);
    return;
  }

  const overPaddle = ball.x + BALL > game.paddle && ball.x < game.paddle + PADDLE.width;
  if (ball.dy > 0 && overPaddle && ball.y + BALL >= PADDLE.y && ball.y < PADDLE.y + PADDLE.height) {
    ball.y = PADDLE.y - BALL;
    const center = game.paddle + PADDLE.width / 2;
    aim(game, clamp((ball.x + BALL / 2 - center) / (PADDLE.width / 2), -1, 1));
  } else if (ball.y > FIELD.height) {
    game.balls -= 1;
    rest(game);
  }
}

function hitBrick(game) {
  const { x, y } = game.ball;
  for (const [cornerX, cornerY] of [[x, y], [x + BALL - 1, y], [x, y + BALL - 1], [x + BALL - 1, y + BALL - 1]]) {
    const column = Math.floor((cornerX - BRICK.left) / BRICK.width);
    const row = Math.floor((cornerY - BRICK.top) / BRICK.height);
    const index = row * COLUMNS + column;
    if (row < 0 || row >= ROWS || column < 0 || column >= COLUMNS || !game.bricks[index]) continue;
    game.bricks[index] = false;
    game.score += ROWS - row;
    return true;
  }
  return false;
}
