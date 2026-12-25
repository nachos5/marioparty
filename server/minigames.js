// The minigames. Each one is a generator that runs one step per `yield` and
// returns the finishing order as groups of player ids, best first. Players who
// tie share a group.

import { ARENAS, FINISH_Y, STAGE } from '../shared/layout.js';
import { AVATAR } from '../shared/physics.js';
import { LAVA_GRID, LAVA_SECONDS, bulletHits, bulletY, lavaLevel, slabUnder } from '../shared/hazards.js';

/** Plays until one player is left (or none, when somebody plays alone). */
function* lastOneStanding(game, players, { update, isDead }) {
  const survivors = new Set(players);
  const enough = players.length > 1 ? 1 : 0;
  const order = [];
  while (survivors.size > enough) {
    yield;
    update();
    const dead = [...survivors].filter(isDead);
    if (!dead.length) continue;
    order.unshift(dead.map((player) => player.id));
    for (const player of dead) {
      survivors.delete(player);
      game.sound('burn');
      game.placeInRoom(player); // back to the dice room to watch
    }
  }
  if (survivors.size) order.unshift([...survivors].map((player) => player.id));
  return order;
}

const storm = {
  arena: 'storm',
  * play(game, players) {
    const { scene } = game;
    scene.bullets = [];
    let nextWave = game.time;

    const addWave = () => {
      const elapsed = game.time - scene.startedAt;
      const amount = elapsed > 80 ? 20 : elapsed > 50 ? 10 : 5;
      scene.bullets = scene.bullets.filter((bullet) => bulletY(bullet, game.time) < STAGE.bottom + 50);
      for (let i = 0; i < amount; i++) {
        scene.bullets.push({
          x: Math.round(STAGE.left + 20 + game.random() * (STAGE.right - STAGE.left - 40)),
          y: Math.round(STAGE.top - 40 - game.random() * 500),
          pull: Math.round(60 + game.random() * 60),
          at: game.time,
        });
      }
      nextWave = game.time + Math.max(1, 5 - Math.floor(elapsed / 10));
      game.changed();
    };

    return yield* lastOneStanding(game, players, {
      update: () => { if (game.time >= nextWave) addWave(); },
      isDead: (player) => scene.bullets.some((bullet) => bulletHits(bullet, game.time, player.avatar)),
    });
  },
};

/** The order in which slabs burn. The floor that is left always stays in one piece. */
export function lavaOrder(random) {
  const left = new Set(Array.from({ length: LAVA_GRID ** 2 }, (_, slab) => slab));
  const neighbours = (slab) => [
    slab - LAVA_GRID,
    slab + LAVA_GRID,
    slab % LAVA_GRID ? slab - 1 : -1,
    slab % LAVA_GRID < LAVA_GRID - 1 ? slab + 1 : -1,
  ].filter((other) => left.has(other));
  const inOnePiece = () => {
    const [first] = left;
    const seen = new Set([first]);
    for (const slab of seen) neighbours(slab).forEach((other) => seen.add(other));
    return seen.size === left.size;
  };

  const order = [];
  while (left.size > 1) {
    const candidates = [...left].filter((slab) => {
      left.delete(slab);
      const fine = inOnePiece();
      left.add(slab);
      return fine;
    });
    const slab = candidates[Math.floor(random() * candidates.length)];
    left.delete(slab);
    order.push(slab);
  }
  return [...order, ...left];
}

const lava = {
  arena: 'lava',
  * play(game, players) {
    const { scene } = game;
    const order = lavaOrder(game.random);
    scene.slabs = [];
    const elapsed = () => game.time - scene.startedAt;

    return yield* lastOneStanding(game, players, {
      update: () => {
        // Browsers only learn about a slab when it starts to warn.
        const revealed = Math.min(order.length, Math.floor(elapsed() / LAVA_SECONDS) + 1);
        if (scene.slabs.length === revealed) return;
        scene.slabs = order.slice(0, revealed);
        game.changed();
      },
      isDead: (player) => lavaLevel(scene.slabs, slabUnder(player.avatar), elapsed()) >= 1,
    });
  },
};

const MASH = { base: 5, gain: 0.55, forget: 1.6, sink: 60, timeLimit: 60 };

const mash = {
  arena: 'mash',
  * play(game, players) {
    const { scene } = game;
    const runners = players.map((player) => ({ player, speed: MASH.base, last: game.time }));
    const floor = ARENAS.mash.bottom - AVATAR.halfH;
    players.forEach((player) => { player.presses = 0; });

    while (game.time - scene.startedAt < MASH.timeLimit) {
      yield;
      for (const runner of runners) {
        const { avatar } = runner.player;
        if (game.time - runner.last > MASH.forget) runner.speed = MASH.base;
        for (; runner.player.presses > 0; runner.player.presses--) {
          avatar.y -= runner.speed;
          runner.speed += MASH.gain;
          runner.last = game.time;
        }
        avatar.y = Math.min(floor, avatar.y + MASH.sink * game.step);
      }
      if (runners.some(({ player }) => player.avatar.y <= FINISH_Y)) break;
    }

    const groups = new Map();
    for (const { player } of runners) {
      const height = Math.round(player.avatar.y);
      groups.set(height, [...(groups.get(height) ?? []), player.id]);
    }
    return [...groups].sort(([a], [b]) => a - b).map(([, ids]) => ids);
  },
};

export const MINIGAMES = { storm, lava, mash };
