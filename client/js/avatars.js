// The little figures that run and jump. Other players are shown slightly in the
// past, gliding between updates. Our own figure reacts at once: the browser runs
// the same physics as the server and leans towards the server's position.

import { ARENAS } from '/shared/layout.js';
import { NO_INPUT, STEP, canMove, createAvatar, pressJump, stepAvatar } from '/shared/physics.js';
import { tokens } from './assets.js';
import { sprite } from './draw.js';
import { held } from './input.js';
import { net, playerById, serverTime } from './net.js';

const DELAY = 0.07; // how far in the past the others are shown, in seconds
const SNAP_DISTANCE = 90; // further off than this, jump to the server's position
const LEAN = 0.12; // share of the difference to correct with each update

const history = new Map(); // player id -> [{ time, arena, x, y }]
const own = { arena: null, avatar: createAvatar(0, 0) };
let owed = 0;

export function onFrame(frame) {
  for (const [id, arena, x, y] of frame.avatars) {
    const past = history.get(id) ?? [];
    if (past.length && past.at(-1).time > frame.time) past.length = 0; // the server restarted
    past.push({ time: frame.time, arena, x, y });
    while (past.length > 12) past.shift();
    history.set(id, past);
    if (id === net.playerId) correctOwn(arena, x, y);
  }
  for (const id of history.keys()) {
    if (!frame.avatars.some(([other]) => other === id)) history.delete(id);
  }
}

function correctOwn(arena, x, y) {
  const { avatar } = own;
  const far = Math.hypot(x - avatar.x, y - avatar.y) > SNAP_DISTANCE;
  if (arena !== own.arena || far || !canMove(arena, net.state.scene)) {
    own.arena = arena;
    Object.assign(avatar, { x, y, vx: 0, vy: 0 });
    return;
  }
  avatar.x += (x - avatar.x) * LEAN;
  // In a jump both follow the same curve, a moment apart. Don't flatten it.
  if (ARENAS[arena].mode === 'topdown') avatar.y += (y - avatar.y) * LEAN;
}

export function updateAvatars(seconds) {
  owed = Math.min(owed + seconds, 0.25);
  for (; owed >= STEP; owed -= STEP) {
    if (own.arena && canMove(own.arena, net.state.scene)) {
      stepAvatar(own.avatar, net.online ? held : NO_INPUT, ARENAS[own.arena]);
    }
  }
}

export const jumpOwn = () => pressJump(own.avatar);

/** Where to draw a player's figure now: { arena, x, y }, or null. */
function whereIs(id) {
  if (id === net.playerId && own.arena && ARENAS[own.arena].mode !== 'mash') {
    return { arena: own.arena, x: own.avatar.x, y: own.avatar.y };
  }
  const past = history.get(id);
  if (!past) return null;
  const time = serverTime() - DELAY;
  const after = past.findIndex((moment) => moment.time > time);
  if (after <= 0) return after === 0 ? past[0] : past.at(-1);
  const [a, b] = [past[after - 1], past[after]];
  if (a.arena !== b.arena) return a;
  const share = (time - a.time) / (b.time - a.time);
  return { arena: b.arena, x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share };
}

/** Draws the figures in the given places, ours on top with a marker. */
export function drawAvatars(ctx, arenas, { mark = false } = {}) {
  const ids = net.state.players.map(({ id }) => id).sort((a, b) => (a === net.playerId) - (b === net.playerId));
  for (const id of ids) {
    const place = whereIs(id);
    if (!place || !arenas.includes(place.arena)) continue;
    const { character, connected } = playerById(id);
    const alpha = connected ? 1 : 0.4;
    sprite(ctx, tokens[character], place.x, place.y, 40, 46, { alpha });
    if (mark && id === net.playerId) {
      const bounce = Math.abs(Math.sin(performance.now() / 200)) * 6;
      ctx.fillStyle = '#ffd400';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(place.x - 9, place.y - 46 - bounce);
      ctx.lineTo(place.x + 9, place.y - 46 - bounce);
      ctx.lineTo(place.x, place.y - 33 - bounce);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }
}
