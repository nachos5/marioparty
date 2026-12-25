import { Game } from '../server/game.js';
import { BLOCKS, DIE } from '../shared/layout.js';

/** A repeatable random number generator (mulberry32). */
export function seeded(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A game with players who have joined but are not ready. */
export function newGame(players, options = {}) {
  const game = new Game({ random: seeded(options.seed ?? 1), ...options });
  const ids = Array.from({ length: players }, () => game.join());
  return { game, ids };
}

/** Ticks until `done()` is true. Fails if that takes too long in game time. */
export function runUntil(game, done, { limit = 600, each = () => {} } = {}) {
  const end = game.time + limit;
  while (!done()) {
    if (game.time > end) throw new Error(`Stuck in ${game.phase} ${JSON.stringify(game.scene)}`);
    each();
    game.tick();
  }
}

const walkTo = (game, player, x) => {
  const away = x - player.avatar.x;
  game.move(player.id, { left: away < -4, right: away > 4 });
  return Math.abs(away) <= 4;
};

/** Plays one step the way a person would, using only the public controls. */
export function playLikeAPerson(game, id) {
  const player = game.find(id);
  if (!player?.connected) return;
  const middle = (box) => (box.left + box.right) / 2;
  if (game.phase === 'lobby' || game.scene.stage === 'rules') game.ready(id);
  if (game.phase === 'roll' && game.current === player && walkTo(game, player, middle(DIE))) game.jump(id);
  if (game.phase === 'star' && game.current === player) game.answerStar(id, true);
  if (player.arena === 'blocks' && game.icons) {
    const next = game.icons.findIndex(({ locked }) => !locked);
    if (next >= 0 && walkTo(game, player, middle(BLOCKS[next]))) game.jump(id);
  }
  if (game.scene.stage === 'play' && player.arena === 'mash') game.jump(id);
  if (game.phase === 'victory') game.playAgain(id);
}
