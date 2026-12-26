// The board: spaces, the star, the players' tokens and flying coins.

import { BOARD, SPACE } from '/shared/board.js';
import { MAP, TILE } from '/shared/layout.js';
import { images, spaces, tokens } from './assets.js';
import { playSound } from './audio.js';
import { coinFrame, createLayer, sprite } from './draw.js';
import { net, playerById } from './net.js';

const WALK_SPEED = 190; // pixels per second
const FADE_SPEED = 1.8; // per second, going into and out of pipes
const TOKEN_SIZE = TILE * 0.85;

const centre = ({ row, col }) => ({ x: MAP.left + (col + 0.5) * TILE, y: MAP.top + (row + 0.5) * TILE });

let layer = null;
export function drawBoard(ctx) {
  layer ??= createLayer(MAP.right - MAP.left, MAP.bottom - MAP.top, (map) => {
    map.drawImage(images.map, 0, 0, MAP.right - MAP.left, MAP.bottom - MAP.top);
    BOARD.forEach((cells, row) => cells.forEach((space, col) => {
      if (space === SPACE.NONE) return;
      const x = (col + 0.5) * TILE;
      const y = (row + 0.5) * TILE;
      sprite(map, spaces[space], x, y, TILE + 0.6, TILE + 0.6, { turn: spaces[space].turn });
      if (space === SPACE.PIPE_GREEN) sprite(map, 'warpGreen', x, y, TILE * 0.75, TILE * 0.95);
      if (space === SPACE.PIPE_RED) sprite(map, 'warpRed', x, y, TILE * 0.75, TILE * 0.95);
    }));
  });
  layer.draw(ctx, MAP.left, MAP.top);
}

// ---- Tokens ----

const shown = new Map(); // player id -> { x, y, alpha }

/** Tokens on the same tile stand side by side. */
function targetOf(player) {
  const { x, y } = centre(player.tile);
  const here = net.state.players.filter(({ tile }) => tile.row === player.tile.row && tile.col === player.tile.col);
  if (here.length < 2) return { x, y };
  const angle = (here.indexOf(player) / here.length) * Math.PI * 2;
  return { x: x - Math.cos(angle) * 11, y: y - Math.sin(angle) * 9 };
}

export function updateTokens(seconds) {
  for (const player of net.state.players) {
    const target = targetOf(player);
    const token = shown.get(player.id) ?? { ...target, alpha: 1 };
    shown.set(player.id, token);

    const fade = FADE_SPEED * seconds;
    token.alpha = player.inPipe ? Math.max(0, token.alpha - fade) : Math.min(1, token.alpha + fade);

    const [dx, dy] = [target.x - token.x, target.y - token.y];
    const distance = Math.hypot(dx, dy);
    const reach = WALK_SPEED * seconds;
    if (distance <= reach || distance > TILE * 2) Object.assign(token, target);
    else {
      token.x += (dx / distance) * reach;
      token.y += (dy / distance) * reach;
    }
  }
}

export function drawTokens(ctx) {
  for (const { id, character, connected } of net.state.players) {
    const token = shown.get(id);
    if (!token) continue;
    sprite(ctx, tokens[character], token.x, token.y, TOKEN_SIZE, TOKEN_SIZE, { alpha: token.alpha * (connected ? 1 : 0.5) });
  }
}

/** Lets the podium put tokens somewhere else than on the board. */
export const placeToken = (id, x, y) => shown.set(id, { x, y, alpha: 1 });

export function drawStar(ctx, time) {
  if (!net.state.star) return;
  const { x, y } = centre(net.state.star);
  const size = TILE * 0.8;
  sprite(ctx, 'star', x, y - 1, size, size, { turn: (time * 0.24) % 1 });
}

// ---- Things that fly around for a moment ----

const flying = [];
const LENGTH = { coin: 0.45, star: 1.1, die: 1, starTaken: 2 };

const launch = (kind, details, delay = 0, sound = null) => flying.push({ kind, age: -delay, sound, ...details });

export function onBoardEffect(effect) {
  if (effect.type === 'coins') {
    for (let i = 0; i < Math.abs(effect.amount); i++) {
      launch('coin', { player: effect.player, up: effect.amount < 0 }, i * 0.12, 'coin');
    }
  }
  if (effect.type === 'star') launch('star', { player: effect.player }, 0, 'star');
  if (effect.type === 'starTaken') launch('starTaken', centre(effect.tile));
  if (effect.type === 'anotherTurn') launch('die', { player: effect.player });
}

export function updateFlying(seconds) {
  for (const item of flying) {
    item.age += seconds;
    if (item.age >= 0 && item.sound) {
      playSound(item.sound);
      item.sound = null;
    }
  }
  const alive = flying.filter((item) => item.age < LENGTH[item.kind]);
  flying.splice(0, flying.length, ...alive);
}

export function drawFlying(ctx, time) {
  for (const item of flying) {
    if (item.age < 0) continue;
    const done = item.age / LENGTH[item.kind];
    if (item.kind === 'starTaken') {
      const size = TILE * (0.8 + done * 3);
      sprite(ctx, 'star', item.x, item.y, size, size, { turn: done * done * 4, alpha: Math.min(1, (1 - done) * 3) });
      continue;
    }
    const token = shown.get(item.player);
    if (!token || !playerById(item.player)) continue;
    const way = item.up ? -done : done - 1;
    const y = token.y - TOKEN_SIZE * 0.7 + way * 22;
    const size = TOKEN_SIZE * 0.75;
    const alpha = 1 - done * 0.7;
    if (item.kind === 'coin') sprite(ctx, coinFrame(time), token.x, y, size, size, { alpha });
    if (item.kind === 'star') sprite(ctx, 'star', token.x, y, size, size, { alpha });
    if (item.kind === 'die') sprite(ctx, `die${1 + (Math.floor(item.age * 12) % 10)}`, token.x, y - 8, size, size, { alpha });
  }
}
