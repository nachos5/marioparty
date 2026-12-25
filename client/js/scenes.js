// Everything that appears on top of the board: character screen, questions,
// minigames, the podium and the help.

import { bulletY, BULLET_SIZE, LAVA_GRID, lavaLevel } from '/shared/hazards.js';
import { DIE, FINISH_Y, FRAME, MAP, STAGE, WIDTH, HEIGHT } from '/shared/layout.js';
import { CHARACTERS, MAX_PLAYERS, STAR_COST } from '/shared/rules.js';
import { drawAvatars } from './avatars.js';
import { placeToken } from './board.js';
import { icons, message, panel, sprite, text } from './draw.js';
import { pointer } from './input.js';
import { me, net, playerById, send, serverTime } from './net.js';
import { ranking } from './rooms.js';

const centreX = (MAP.left + MAP.right) / 2;
const box = (top, bottom, side = 15) => ({ left: MAP.left + side, top, right: MAP.right - side, bottom });

// ---- Buttons: drawn each frame, clicked where they were last drawn ----

let buttons = [];
export const clearButtons = () => { buttons = []; };
const inside = (button, x, y) => Math.abs(x - button.x) < button.w / 2 && Math.abs(y - button.y) < button.h / 2;
const buttonAt = (x, y) => buttons.findLast((button) => inside(button, x, y));

export const clickAt = (x, y) => buttonAt(x, y)?.action();
export const pressMain = () => buttons.find((button) => button.main)?.action();
export const isOverButton = () => !!buttonAt(pointer.x, pointer.y);

/** Registers a clickable area. Returns how much to enlarge it while hovered. */
function button(area, action, main = false) {
  buttons.push({ ...area, action, main });
  return inside(area, pointer.x, pointer.y) ? 1.06 : 1;
}

function pictureButton(ctx, picture, x, y, w, action, main) {
  const h = w * 0.787;
  const scale = action ? button({ x, y, w, h }, action, main) : 1;
  sprite(ctx, picture, x, y, w * scale, h * scale);
}

const readyButton = (ctx, x, y, w) =>
  (me()?.ready ? pictureButton(ctx, 'readyOn', x, y, w) : pictureButton(ctx, 'ready', x, y, w, () => send('ready'), true));

// ---- Character screen ----

const PICK = { w: 74, h: 106, gap: 18 };

export function drawLobby(ctx) {
  const { players } = net.state;
  const mine = me();
  const area = box(140, 610);
  panel(ctx, area);
  sprite(ctx, 'logo', centreX, area.top + 90, 540, 85);

  CHARACTERS.forEach((name, index) => {
    const upper = index >= 5;
    const x = area.left + FRAME + PICK.gap + PICK.w / 2 + (upper ? index - 5 : index) * (PICK.w + PICK.gap);
    const y = area.bottom - FRAME - PICK.gap - PICK.h / 2 - (upper ? PICK.h + PICK.gap : 0);
    const owner = players.find((player) => player.character === index);
    const free = !owner && mine && !mine.ready;
    const scale = free ? button({ x, y, w: PICK.w, h: PICK.h }, () => send('pick', index)) : 1;
    sprite(ctx, `pick${name}`, x, y, PICK.w * scale, PICK.h * scale, { alpha: owner && owner !== mine ? 0.3 : 1 });
    if (owner && owner === mine) {
      ctx.strokeStyle = '#ffd400';
      ctx.lineWidth = 6;
      ctx.strokeRect(x - PICK.w / 2 - 2, y - PICK.h / 2 - 2, PICK.w + 4, PICK.h + 4);
    }
  });
  if (mine) readyButton(ctx, area.right - FRAME - 90, area.bottom - FRAME - 75, 145);

  const waiting = players.filter((player) => !player.ready).length;
  const status = !mine ? `THE GAME IS FULL. ${MAX_PLAYERS} CAN PLAY`
    : !mine.ready ? 'PICK A CHARACTER AND PRESS READY'
      : waiting ? `WAITING FOR ${waiting} MORE` : 'HERE WE GO';
  message(ctx, box(628, 748, 60), [status, 'ESC SHOWS THE CONTROLS'], { size: 30 });
}

// ---- During a turn ----

export function drawTurn(ctx, time) {
  const { phase, scene, current } = net.state;
  const player = playerById(current);
  const mine = current === net.playerId;

  if (phase === 'roll' && mine) {
    message(ctx, box(8, 138, 60), ['YOUR TURN', 'JUMP INTO THE DIE TO ROLL'], { size: 36 });
    const nudge = Math.sin(time * 6) * 5;
    sprite(ctx, 'arrow', DIE.left - 36 + nudge, (DIE.top + DIE.bottom) / 2 + 10 - nudge, 44, 47, { turn: 0.02 });
  }
  if (phase === 'blocks' && mine) {
    message(ctx, box(8, 138, 60), ['HIT ALL THREE BLOCKS', 'THREE OF A KIND COUNTS'], { size: 36 });
  }
  if (phase === 'star') {
    const price = [`${STAR_COST} `, icons.coin];
    const area = box(190, 560);
    if (!scene.canAfford) {
      message(ctx, box(250, 480), [
        ['A STAR COSTS ', ...price],
        mine ? 'YOU NEED MORE COINS' : [icons.token(player.character), ' NEEDS MORE COINS'],
      ], { time });
    } else if (!mine) {
      message(ctx, box(250, 480), [[icons.token(player.character), ' FOUND THE STAR'], 'WILL THEY BUY IT?'], { time });
    } else {
      message(ctx, area, [['BUY THE STAR ', icons.star], ['FOR ', ...price, '?']], { time, space: 140 });
      pictureButton(ctx, 'no', area.left + 150, area.bottom - 95, 145, () => send('star', false));
      pictureButton(ctx, 'yes', area.right - 150, area.bottom - 95, 145, () => send('star', true), true);
    }
  }
}

// ---- Minigames ----

const RULES = {
  mash: ['MASH THE SPACEBAR', 'FIRST TO THE FINISH WINS', [icons.picture('keySpace', 5)]],
  storm: ['DODGE BULLET BILL', 'LAST ONE ALIVE WINS', [icons.picture('bullet', 1.6, -0.5, true)]],
  lava: ['THE FLOOR IS LAVA', 'MOVE WITH W A S D', [icons.picture('floorBlue'), ' SAFE   ', icons.picture('floorRed'), ' LAVA']],
};

function drawFloor(ctx, scene, elapsed) {
  const cells = LAVA_GRID * 4;
  const size = (STAGE.right - STAGE.left) / cells;
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const slab = Math.floor(row / 4) * LAVA_GRID + Math.floor(col / 4);
      const level = lavaLevel(scene.slabs ?? [], slab, elapsed);
      const x = STAGE.left + (col + 0.5) * size;
      const y = STAGE.top + (row + 0.5) * size;
      if (level > 0) sprite(ctx, 'floorRed', x, y, size, size);
      if (level < 1) sprite(ctx, 'floorBlue', x, y, size, size, { alpha: 1 - level * 0.85 });
    }
  }
}

function drawStage(ctx, scene, time) {
  const elapsed = scene.stage === 'play' ? time - scene.startedAt : 0;
  ctx.save();
  ctx.beginPath();
  ctx.rect(STAGE.left, STAGE.top, STAGE.right - STAGE.left, STAGE.bottom - STAGE.top);
  ctx.clip();
  if (scene.kind === 'lava' && scene.stage !== 'results') drawFloor(ctx, scene, elapsed);
  if (scene.kind === 'mash') sprite(ctx, 'finish', centreX, FINISH_Y, STAGE.right - STAGE.left, 44);
  if (scene.kind === 'storm' && scene.stage === 'play') {
    for (const bullet of scene.bullets ?? []) {
      sprite(ctx, 'bullet', bullet.x, bulletY(bullet, time), BULLET_SIZE, BULLET_SIZE, { turn: -0.25 });
    }
  }
  ctx.restore();
}

export function drawMinigame(ctx) {
  const { scene, players } = net.state;
  const time = serverTime();
  panel(ctx, { ...MAP }, 'arena');
  drawStage(ctx, scene, time);
  drawAvatars(ctx, [scene.kind], { mark: scene.stage === 'countdown' || scene.stage === 'play' });

  if (scene.stage === 'rules') {
    const area = box(170, 590, 50);
    message(ctx, area, RULES[scene.kind], { size: 42, space: 130 });
    if (me()) readyButton(ctx, area.right - 125, area.bottom - 88, 135);
    const done = players.filter((player) => player.ready).map((player) => icons.token(player.character));
    if (done.length) text(ctx, ['READY ', ...done], area.left + FRAME + 24, area.bottom - 88, 40, { align: 'left' });
  }
  if (scene.stage === 'countdown') {
    const left = Math.min(3, Math.max(1, Math.ceil(scene.startedAt - time)));
    text(ctx, [left], centreX, (STAGE.top + STAGE.bottom) / 2, 200);
  }
  if (scene.stage === 'results') {
    const lines = scene.results.map(({ id, rank, coins }) =>
      [`${rank + 1}  `, icons.token(playerById(id).character), ` GETS ${coins} `, icons.coin]);
    message(ctx, box(200, 330 + lines.length * 62, 50), ['REWARDS', ...lines], { size: 44, time });
  }
}

// ---- The end ----

const PODIUM = { top: 576, bottom: 768 };

export function drawVictory(ctx, time) {
  const { scene, players } = net.state;
  const column = (MAP.right - MAP.left) / 14;
  const step = (PODIUM.bottom - PODIUM.top) / 3;
  sprite(ctx, 'podium', centreX, (PODIUM.top + PODIUM.bottom) / 2, MAP.right - MAP.left, PODIUM.bottom - PODIUM.top);
  const places = [[6.5, 0], [4.5, 1], [8.5, 1], [0.5, 2]].map(([across, down]) => ({
    x: MAP.left + column * across, y: PODIUM.top + step * down,
  }));
  places.slice(0, 3).forEach(({ x, y }, index) => text(ctx, [index + 1], x, y + step / 2, 40));

  const order = ranking(players);
  order.forEach((player, index) => placeToken(player.id, places[index].x, places[index].y - 20));

  const area = box(60, 330);
  const token = () => icons.token(playerById(scene.player).character);
  const pages = {
    intro: () => ['GAME OVER', 'NOW FOR THE BONUS STARS'],
    coins: () => ['MOST COINS', [token(), ' GETS A STAR ', icons.star]],
    minigames: () => ['BEST IN MINIGAMES', [token(), ' GETS A STAR ', icons.star]],
    end: () => [
      [icons.token(order[0].character), ' WINS'],
      order[0].id === net.playerId ? 'CONGRATULATIONS' : 'THANK YOU FOR PLAYING',
      me() ? 'PLAY AGAIN?' : 'GET READY FOR THE NEXT ONE',
    ],
  };
  message(ctx, area, pages[scene.page](), { size: 46, time, space: scene.last && me() ? 95 : 0 });
  if (scene.last && me()) pictureButton(ctx, 'yes', centreX, area.bottom - 75, 118, () => send('again'), true);
}

// ---- Help and notices ----

export function drawHelp(ctx) {
  const area = box(110, 640, 40);
  panel(ctx, area);
  const rows = [
    ['MOVE', ['keyA', 48, 46], ['keyD', 48, 46]],
    ['JUMP AND MASH', ['keySpace', 230, 38]],
    ['PRESS BUTTONS', ['mouse', 38, 52]],
    ['CLOSE THIS', ['keyEsc', 56, 50]],
  ];
  text(ctx, 'CONTROLS', centreX, area.top + 75, 54);
  rows.forEach(([label, ...keys], index) => {
    const y = area.top + 160 + index * 72;
    text(ctx, label, area.left + 60, y, 38, { align: 'left' });
    keys.forEach(([name, w, h], n) => sprite(ctx, name, area.right - 175 + (n - (keys.length - 1) / 2) * 64, y, w, h));
  });
  text(ctx, 'M TURNS THE SOUND ON OR OFF', centreX, area.bottom - 70, 32);
}

export function drawWatching(ctx) {
  message(ctx, box(655, 760, 60), ['A GAME IS ON. YOU CAN PLAY THE NEXT ONE'], { size: 32 });
}

export function drawOffline(ctx) {
  ctx.fillStyle = 'rgb(0 0 0 / 60%)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  message(ctx, box(270, 500), net.replaced
    ? ['YOU OPENED THE GAME', 'IN ANOTHER TAB']
    : ['CONNECTION LOST', 'TRYING AGAIN...'], { size: 46 });
}
