// Keyboard and mouse. Keys are read by position, so any keyboard layout works.

import { NO_INPUT } from '/shared/physics.js';

const MOVES = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
};

export const pointer = { x: -1, y: -1 };
export let held = { ...NO_INPUT };

/**
 * `on` has: move(held), jump(), key(code), press(x, y) and touched(), which is
 * called on every key or click, because browsers only allow sound after one.
 */
export function listen(canvas, toGame, on) {
  const down = new Set();
  const update = () => {
    const next = { ...NO_INPUT };
    for (const code of down) next[MOVES[code]] = true;
    if (Object.keys(next).every((key) => next[key] === held[key])) return;
    held = next;
    on.move(held);
  };

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code in MOVES || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    on.touched();
    if (event.code in MOVES) down.add(event.code);
    if (event.code === 'Space') on.jump();
    on.key(event.code);
    update();
  });
  window.addEventListener('keyup', (event) => {
    down.delete(event.code);
    update();
  });
  // Without this a key held while switching windows would stay down.
  window.addEventListener('blur', () => {
    down.clear();
    update();
  });

  const track = (event) => Object.assign(pointer, toGame(event.clientX, event.clientY));
  canvas.addEventListener('pointermove', track);
  canvas.addEventListener('pointerdown', (event) => {
    track(event);
    on.touched();
    on.press(pointer.x, pointer.y);
  });
}
