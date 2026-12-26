// The brick rooms on both sides: scores on the left, die and blocks on the right.

import { BLOCKS, BRICK, DIE, HEIGHT, MAP, WIDTH } from '/shared/layout.js';
import { BLOCK_ICONS, MAX_PLAYERS } from '/shared/rules.js';
import { tokens } from './assets.js';
import { labelButton } from './buttons.js';
import { coinFrame, createLayer, icons, sprite, text } from './draw.js';
import { me, net, playerById, send } from './net.js';

const COLUMNS = 13;
const ROWS = 26;

/** A horizontal pipe filling one row of bricks, made of two mirrored halves. */
function beam(ctx, name, left, row) {
  const length = BRICK.w * 5.75;
  const y = BRICK.h * (row + 0.5);
  sprite(ctx, name, left + BRICK.w + length / 2, y, BRICK.h, length, { turn: -0.25 });
  sprite(ctx, name, left + BRICK.w * 12 - length / 2, y, BRICK.h, length, { turn: 0.25, flip: true });
}

function paintWall(ctx, left, sides) {
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      sprite(ctx, 'brick', left + BRICK.w * (column + 0.5), BRICK.h * (row + 0.5), BRICK.w + 0.5, BRICK.h + 0.5);
    }
  }
  for (const column of [0, 12]) {
    const x = left + BRICK.w * (column + 0.5);
    sprite(ctx, sides, x, HEIGHT / 4, BRICK.w, HEIGHT / 2);
    sprite(ctx, sides, x, (HEIGHT * 3) / 4, BRICK.w, HEIGHT / 2, { turn: 0.5, flip: true });
  }
}

let walls = null;
export function drawWalls(ctx) {
  walls ??= createLayer(WIDTH, HEIGHT, (layer) => {
    paintWall(layer, 0, 'pipeGreen');
    [0, 2, 25].forEach((row) => beam(layer, 'pipeRed', 0, row));
    paintWall(layer, MAP.right, 'pipeBlue');
    [0, 2, 12].forEach((row) => beam(layer, 'pipeYellow', MAP.right, row));
  });
  walls.draw(ctx);
}

// ---- Scores ----

export const ranking = (players) => [...players].sort((a, b) => b.stars - a.stars || b.coins - a.coins);

export function drawScores(ctx, time) {
  const { phase, players, roundsLeft } = net.state;
  const lobby = phase === 'lobby';
  const write = (line, column, row, size, options) =>
    text(ctx, line, BRICK.w * column, BRICK.h * (row + 0.5), size, { align: 'left', time, ...options });

  if (lobby) write('PLAYERS', 2.4, 1, 28);
  else write(`ROUNDS ${roundsLeft}`, 1.7, 1, 28);

  (lobby ? players : ranking(players)).forEach((player, index) => {
    const row = 3.2 + index * 1.6;
    ctx.save();
    if (!player.connected) ctx.globalAlpha = 0.4;
    if (player.id === net.playerId) {
      ctx.fillStyle = 'rgb(255 230 120 / 35%)';
      ctx.fillRect(BRICK.w, BRICK.h * (row - 0.2), BRICK.w * 11, BRICK.h * 1.4);
    }
    write([index + 1], 1.2, row, 28);
    sprite(ctx, tokens[player.character], BRICK.w * 3.7, BRICK.h * (row + 0.5), 42, 42);
    if (lobby && player.bot) {
      write('COMPUTER', 5.1, row, 21);
      if (me()) {
        labelButton(ctx, 'X', BRICK.w * 11.2, BRICK.h * (row + 0.5), 28, 28, 20, () => send('removeBot', player.id));
      }
    } else if (lobby) write(player.ready ? 'READY' : '...', 5.1, row, 26);
    else {
      write([icons.star, player.stars], 5.1, row, 28);
      write([icons.coin, player.coins], 8.1, row, 28);
    }
    ctx.restore();
  });
  const end = 3.3 + players.length * 1.6;
  beam(ctx, 'pipeRed', 0, end);
  if (lobby && me() && players.length < MAX_PLAYERS) {
    labelButton(ctx, 'ADD COMPUTER', BRICK.w * 6.5, BRICK.h * (end + 2.4), BRICK.w * 10, 44, 26, () => send('addBot'));
  }
}

// ---- Die and blocks ----

let opened = 0; // how far the block room is open, 0 to 1

export function updateRooms(seconds) {
  const target = net.state.phase === 'blocks' ? 1 : 0;
  opened += Math.sign(target - opened) * Math.min(Math.abs(target - opened), seconds / 1.1);
}

const boxed = (ctx, picture, box, scale = 1) => sprite(
  ctx, picture, (box.left + box.right) / 2, (box.top + box.bottom) / 2,
  (box.right - box.left) * scale, (box.bottom - box.top) * scale,
);

export function drawGameRoom(ctx, time) {
  const { current } = net.state;
  const y = BRICK.h * 1.5;
  if (current !== null) {
    sprite(ctx, tokens[playerById(current).character], MAP.right + BRICK.w * 3, y, 42, 42);
    text(ctx, current === net.playerId ? 'YOUR TURN' : 'TURN', MAP.right + BRICK.w * 8, y, 28, { maxWidth: BRICK.w * 7.5 });
  }
  boxed(ctx, `die${net.frame?.die ?? 0}`, DIE);

  const faces = net.frame?.icons;
  if (faces) {
    BLOCKS.forEach((box, index) => {
      boxed(ctx, 'block', box);
      const name = BLOCK_ICONS[faces[index]];
      boxed(ctx, name === 'coin' ? coinFrame(time) : name, box, 0.65);
    });
  }
  beam(ctx, 'pipeYellow', MAP.right, 18 - opened * 5);
  beam(ctx, 'pipeYellow', MAP.right, 19 + opened * 5);
}
