import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { LAVA_GRID } from '../shared/hazards.js';
import { STAGE } from '../shared/layout.js';
import { lavaOrder } from '../server/minigames.js';
import { newGame, runUntil, seeded } from './helpers.js';

/** Starts one minigame and plays it until the results are in. */
function play(kind, players, { each = () => {}, seed = 1 } = {}) {
  const { game, ids } = newGame(players, { seed });
  game.unplayed = [kind];
  game.flow = game.minigame();
  game.tick();
  ids.forEach((id) => game.ready(id));
  runUntil(game, () => game.scene.stage === 'play', { limit: 5 });
  runUntil(game, () => game.scene.stage === 'results', { limit: 200, each: () => each(game, ids) });
  return { game, ids, results: game.scene.results };
}

describe('mash', () => {
  test('whoever presses fastest wins', () => {
    let step = 0;
    const { results, ids } = play('mash', 3, {
      each: (game, [slow, fast]) => {
        step++;
        if (step % 12 === 0) game.jump(slow);
        if (step % 6 === 0) game.jump(fast);
      },
    });
    assert.deepEqual(results.map(({ id, coins }) => [id, coins]), [[ids[1], 20], [ids[0], 15], [ids[2], 10]]);
  });

  test('impossibly fast pressing is ignored', () => {
    const presses = 500;
    const { game } = play('mash', 1, { each: (g, [a]) => { for (let i = 0; i < presses; i++) g.jump(a); } });
    assert.ok(game.time > 4, `finished after ${game.time}`);
  });

  test('ends in a tie when nobody presses', () => {
    const { results } = play('mash', 2);
    assert.deepEqual(results.map(({ rank, coins }) => [rank, coins]), [[0, 20], [0, 20]]);
  });
});

describe('floor is lava', () => {
  test('the floor that is left is always in one piece', () => {
    for (let seed = 0; seed < 50; seed++) {
      const order = lavaOrder(seeded(seed));
      assert.equal(new Set(order).size, LAVA_GRID ** 2);
      for (let burnt = 1; burnt < order.length; burnt++) {
        const left = new Set(order.slice(burnt));
        const seen = new Set([[...left][0]]);
        for (const slab of seen) {
          const row = Math.floor(slab / LAVA_GRID);
          for (const next of [slab - 4, slab + 4, slab - 1, slab + 1]) {
            const beside = Math.abs(next - slab) === 4 || Math.floor(next / LAVA_GRID) === row;
            if (left.has(next) && beside) seen.add(next);
          }
        }
        assert.equal(seen.size, left.size, `seed ${seed} splits after ${burnt}`);
      }
    }
  });

  test('always ends, with everybody ranked', () => {
    for (const seed of [1, 2, 3]) assert.equal(play('lava', 4, { seed }).results.length, 4);
  });
});

describe('bullet storm', () => {
  test('always ends, with everybody ranked', () => {
    for (const seed of [1, 2, 3]) assert.equal(play('storm', 4, { seed }).results.length, 4);
    assert.equal(play('storm', 1).results.length, 1);
  });

  test('bullets start above the stage', () => {
    play('storm', 1, {
      each: (game) => (game.scene.bullets ?? []).forEach((bullet) => assert.ok(bullet.y < STAGE.top)),
    });
  });
});
