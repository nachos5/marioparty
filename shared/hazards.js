// Things that kill you in minigames. Their positions depend only on the clock,
// so every screen shows exactly what the server checks against.

import { STAGE } from './layout.js';

// Bullet storm: bullets fall from above the stage and speed up.
export const BULLET_SIZE = 44;
const BULLET_RADIUS = 14;
const AVATAR_RADIUS = 14;

export const bulletY = (bullet, time) => bullet.y + 0.5 * bullet.pull * Math.max(0, time - bullet.at) ** 2;

export const bulletHits = (bullet, time, avatar) =>
  Math.hypot(bullet.x - avatar.x, bulletY(bullet, time) - avatar.y) < BULLET_RADIUS + AVATAR_RADIUS;

// Floor is lava: the floor is 4 x 4 slabs that turn into lava one by one.
export const LAVA_GRID = 4;
export const LAVA_SECONDS = 3.3; // how long a slab warns before it burns
const SLAB = (STAGE.right - STAGE.left) / LAVA_GRID;

const clampSlab = (n) => Math.min(LAVA_GRID - 1, Math.max(0, Math.floor(n)));

export const slabUnder = ({ x, y }) =>
  clampSlab((y - STAGE.top) / SLAB) * LAVA_GRID + clampSlab((x - STAGE.left) / SLAB);

/** The slabs that share an edge with this one. */
export function slabsBeside(slab) {
  const column = slab % LAVA_GRID;
  return [
    slab - LAVA_GRID,
    slab + LAVA_GRID,
    column > 0 ? slab - 1 : -1,
    column < LAVA_GRID - 1 ? slab + 1 : -1,
  ].filter((other) => other >= 0 && other < LAVA_GRID ** 2);
}

/** 0 = solid, between 0 and 1 = about to go, 1 = lava. `order` lists slabs. */
export function lavaLevel(order, slab, elapsed) {
  const turn = order.indexOf(slab);
  if (turn < 0) return 0;
  return Math.min(1, Math.max(0, elapsed / LAVA_SECONDS - turn));
}
