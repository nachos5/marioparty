import { Bot } from '../server/bot.js';
import { Game } from '../server/game.js';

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

const hands = new WeakMap(); // game -> player id -> Bot

/** Plays one step for a person, using only the public controls. */
export function playLikeAPerson(game, id) {
  if (!game.find(id)?.connected) return;
  if (game.phase === 'lobby') game.ready(id);
  if (game.phase === 'victory') game.playAgain(id);
  if (!hands.has(game)) hands.set(game, new Map());
  const bots = hands.get(game);
  if (!bots.has(id)) bots.set(id, new Bot(game, id));
  bots.get(id).act();
}
