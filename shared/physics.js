// Avatar movement. The server runs this for everybody. The browser runs the
// same code for its own avatar, so controls respond without waiting.

export const STEP = 1 / 60; // seconds per simulation step

export const AVATAR = { halfW: 13, halfH: 20 };
const SPEED = 230;
const ACCELERATION = 1700;
const GRAVITY = 960;
const JUMP_SPEED = 380;
const JUMP_BUFFER = 0.12; // a jump pressed just before landing still counts

export const NO_INPUT = Object.freeze({ left: false, right: false, up: false, down: false });

export function createAvatar(x, y) {
  return { x, y, vx: 0, vy: 0, grounded: false, jumpBuffer: 0 };
}

export const pressJump = (avatar) => { avatar.jumpBuffer = JUMP_BUFFER; };

/** Side rooms are always open. Minigames only while they are being played. */
export function canMove(arena, scene) {
  if (arena === 'dice' || arena === 'blocks') return true;
  return arena !== 'mash' && scene.stage === 'play';
}

const approach = (value, target, amount) =>
  (value < target ? Math.min(value + amount, target) : Math.max(value - amount, target));

const overlaps = (a, box) =>
  a.x + AVATAR.halfW > box.left && a.x - AVATAR.halfW < box.right &&
  a.y + AVATAR.halfH > box.top && a.y - AVATAR.halfH < box.bottom;

/**
 * Moves an avatar one step.
 * Returns the index of the solid it bumped into, or -1. `jumped` is set on the
 * avatar for the step in which it leaves the ground.
 */
export function stepAvatar(avatar, input, arena) {
  const topdown = arena.mode === 'topdown';
  let hit = -1;
  avatar.jumped = false;

  avatar.vx = approach(avatar.vx, (input.right - input.left) * SPEED, ACCELERATION * STEP);
  if (topdown) {
    avatar.vy = approach(avatar.vy, (input.down - input.up) * SPEED, ACCELERATION * STEP);
    avatar.jumpBuffer = 0;
  } else {
    if (avatar.grounded && avatar.jumpBuffer > 0) {
      avatar.vy = -JUMP_SPEED;
      avatar.jumpBuffer = 0;
      avatar.jumped = true;
    }
    avatar.vy += GRAVITY * STEP;
    avatar.jumpBuffer = Math.max(0, avatar.jumpBuffer - STEP);
  }
  avatar.grounded = false;

  avatar.x += avatar.vx * STEP;
  if (avatar.x < arena.left + AVATAR.halfW) { avatar.x = arena.left + AVATAR.halfW; avatar.vx = 0; }
  if (avatar.x > arena.right - AVATAR.halfW) { avatar.x = arena.right - AVATAR.halfW; avatar.vx = 0; }
  arena.solids.forEach((box, index) => {
    if (!overlaps(avatar, box)) return;
    avatar.x = avatar.x < (box.left + box.right) / 2 ? box.left - AVATAR.halfW : box.right + AVATAR.halfW;
    avatar.vx = 0;
    hit = index;
  });

  avatar.y += avatar.vy * STEP;
  if (avatar.y < arena.top + AVATAR.halfH) { avatar.y = arena.top + AVATAR.halfH; avatar.vy = 0; }
  if (avatar.y > arena.bottom - AVATAR.halfH) {
    avatar.y = arena.bottom - AVATAR.halfH;
    avatar.vy = 0;
    avatar.grounded = true;
  }
  arena.solids.forEach((box, index) => {
    if (!overlaps(avatar, box)) return;
    const above = avatar.y < (box.top + box.bottom) / 2;
    avatar.y = above ? box.top - AVATAR.halfH : box.bottom + AVATAR.halfH;
    avatar.vy = 0;
    avatar.grounded = above;
    hit = index;
  });
  return hit;
}
