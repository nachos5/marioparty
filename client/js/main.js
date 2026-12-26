// Starts the game in the browser and draws it, frame by frame.

import { HEIGHT, WIDTH } from '/shared/layout.js';
import { loadImages } from './assets.js';
import { loadSounds, playMusic, playSound, toggleMute, unlockAudio } from './audio.js';
import { drawAvatars, jumpOwn, onFrame, updateAvatars } from './avatars.js';
import { drawBoard, drawFlying, drawStar, drawTokens, onBoardEffect, updateFlying, updateTokens } from './board.js';
import { clearButtons, clickAt, isOverButton, pressMain } from './buttons.js';
import { listen } from './input.js';
import { connect, me, net, send } from './net.js';
import { drawGameRoom, drawScores, drawWalls, updateRooms } from './rooms.js';
import {
  drawHelp, drawLobby, drawMinigame, drawOffline, drawTurn, drawVictory, drawWatching,
} from './scenes.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');
let scale = 1;
let helpOpen = false;

function fitToWindow() {
  scale = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
  const sharpness = window.devicePixelRatio || 1;
  canvas.style.width = `${WIDTH * scale}px`;
  canvas.style.height = `${HEIGHT * scale}px`;
  canvas.width = Math.round(WIDTH * scale * sharpness);
  canvas.height = Math.round(HEIGHT * scale * sharpness);
}

function toGame(clientX, clientY) {
  const area = canvas.getBoundingClientRect();
  return { x: (clientX - area.left) / scale, y: (clientY - area.top) / scale };
}

function musicFor({ phase, scene }) {
  if (phase === 'lobby' || phase === 'victory') return phase;
  if (phase !== 'minigame') return 'board';
  return scene.stage === 'countdown' ? 'play' : scene.stage;
}

function draw(time) {
  const { phase } = net.state;
  ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
  clearButtons();

  if (phase === 'minigame') drawMinigame(ctx);
  else {
    drawBoard(ctx);
    drawStar(ctx, time);
    if (phase === 'victory') drawVictory(ctx, time);
    drawTokens(ctx);
    drawFlying(ctx, time);
  }

  drawWalls(ctx);
  drawScores(ctx, time);
  drawGameRoom(ctx, time);
  drawAvatars(ctx, ['dice', 'blocks']);

  if (phase === 'lobby') drawLobby(ctx);
  if (phase === 'roll' || phase === 'star' || phase === 'blocks') drawTurn(ctx, time);
  if (!me() && phase !== 'lobby' && phase !== 'victory') drawWatching(ctx);
  if (helpOpen) {
    clearButtons();
    drawHelp(ctx);
  }
  if (!net.online) {
    clearButtons();
    drawOffline(ctx);
  }
  canvas.style.cursor = isOverButton() ? 'pointer' : '';
}

let last = performance.now();
function loop(now) {
  const seconds = Math.min((now - last) / 1000, 0.25);
  last = now;
  updateAvatars(seconds);
  updateTokens(seconds);
  updateFlying(seconds);
  updateRooms(seconds);
  playMusic(musicFor(net.state));
  draw(now / 1000);
  requestAnimationFrame(loop);
}

async function start() {
  window.addEventListener('resize', fitToWindow);
  fitToWindow();
  await Promise.all([loadImages(), loadSounds()]);
  await connect({
    onFrame,
    onEffects: (effect) => (effect.type === 'sound' ? playSound(effect.name) : onBoardEffect(effect)),
  });
  listen(canvas, toGame, {
    move: (held) => send('move', held),
    jump: () => {
      jumpOwn();
      send('jump');
    },
    key: (code) => {
      if (code === 'Escape') helpOpen = !helpOpen;
      if (code === 'KeyM') toggleMute();
      if (code === 'Enter') pressMain();
    },
    press: clickAt,
    touched: unlockAudio,
  });
  status.textContent = '';
  requestAnimationFrame(loop);
}

start().catch((error) => {
  console.error(error);
  status.textContent = 'The game could not start. Reload the page to try again.';
});
