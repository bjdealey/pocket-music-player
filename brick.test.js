import test from 'node:test';
import assert from 'node:assert/strict';
import { BALL, FIELD, PADDLE, createGame, movePaddle, serve, step } from './brick.js?v=2e05d5177a';

// Aims at a different spot every few seconds; always using one spot can trap the ball in a loop.
const follow = (game, t) => {
  const offset = ((Math.floor(t / 90) * 7) % 21) - 10;
  movePaddle(game, (game.ball.x + BALL / 2 - PADDLE.width / 2 + offset - game.paddle) / 3);
};

test('the ball waits on the paddle until served', () => {
  const game = createGame();
  step(game, 1);
  movePaddle(game, -999);
  assert.equal(game.paddle, 0);
  assert.equal(game.ball.x, (PADDLE.width - BALL) / 2);
  serve(game);
  step(game, 0.1);
  assert.ok(game.ball.y < PADDLE.y - BALL);
});

test('missing three balls ends the game, and Select starts a new one', () => {
  const game = createGame();
  for (let i = 0; i < 3; i++) {
    serve(game);
    for (let t = 0; t < 2000 && game.moving; t++) {
      movePaddle(game, game.ball.x > FIELD.width / 2 ? -999 : 999);
      step(game, 0.03);
    }
  }
  assert.equal(game.balls, 0);
  serve(game);
  assert.equal(game.balls, 3);
  assert.equal(game.score, 0);
  assert.equal(game.moving, true);
});

test('a player who never misses clears the wall and reaches level 2', () => {
  const game = createGame();
  for (let t = 0; t < 40000 && game.level === 1; t++) {
    serve(game);
    follow(game, t);
    step(game, 0.03);
    assert.ok(game.ball.x >= 0 && game.ball.x <= FIELD.width - BALL);
  }
  assert.equal(game.level, 2);
  assert.equal(game.balls, 3);
  assert.equal(game.score, 36);
});
