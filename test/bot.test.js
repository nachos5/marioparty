import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { newGame, runUntil } from './helpers.js';

const bots = (game) => game.players.filter((player) => player.bot);

function withBots(people, count, options) {
  const { game, ids } = newGame(people, options);
  for (let i = 0; i < count; i++) game.addBot(ids[0]);
  return { game, ids };
}

describe('computer players in the lobby', () => {
  test('are ready, have their own characters, and fill at most four seats', () => {
    const { game } = withBots(1, 9);
    assert.equal(game.players.length, 4);
    assert.ok(bots(game).every((bot) => bot.ready));
    assert.equal(new Set(game.players.map(({ character }) => character)).size, 4);
  });

  test('can be removed, but people cannot', () => {
    const { game, ids: [a, b] } = withBots(2, 1);
    game.removeBot(a, b);
    game.removeBot(a, bots(game)[0].id);
    assert.deepEqual(game.players.map(({ id }) => id), [a, b]);
  });

  test('can only be added and removed by players, before the game', () => {
    const { game, ids: [a] } = withBots(1, 1);
    game.addBot(99);
    game.removeBot(99, bots(game)[0].id);
    assert.equal(game.players.length, 2);
    game.ready(a);
    runUntil(game, () => game.phase === 'roll');
    game.addBot(a);
    game.removeBot(a, bots(game)[0].id);
    assert.equal(game.players.length, 2);
  });

  test('make room for people', () => {
    const { game } = withBots(1, 3);
    assert.notEqual(game.join(), null);
    assert.deepEqual([game.players.length, bots(game).length], [4, 2]);
    game.join();
    game.join();
    assert.equal(game.join(), null, 'four people is still the limit');
  });

  test('give up their character', () => {
    const { game, ids: [a] } = withBots(1, 1);
    const [bot] = bots(game);
    const [mine, theirs] = [game.find(a).character, bot.character];
    game.pick(a, theirs);
    assert.deepEqual([game.find(a).character, bot.character], [theirs, mine]);
  });

  test('never play without a person', () => {
    const { game, ids: [a] } = withBots(1, 3);
    game.disconnect(a);
    assert.equal(game.players.length, 0);
  });
});

describe('computer players in the game', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    test(`play on their own, seed ${seed}`, () => {
      const { game, ids: [a] } = withBots(1, 3, { seed });
      game.ready(a);
      let since = 0;
      let turn = null;
      const longest = { roll: 0, star: 0, blocks: 0 };
      runUntil(game, () => game.phase === 'victory', {
        limit: 4000,
        each: () => {
          const now = game.current?.bot ? `${game.phase} ${game.current.id}` : null;
          if (now !== turn) { since = game.time; turn = now; }
          if (now && game.phase in longest) longest[game.phase] = Math.max(longest[game.phase], game.time - since);
        },
      });
      // Long before the game would lose patience and play for them.
      assert.ok(longest.roll < 5, `rolling took ${longest.roll}`);
      assert.ok(longest.star < 4, `the star took ${longest.star}`);
      assert.ok(longest.blocks < 15, `the blocks took ${longest.blocks}`);
      assert.ok(bots(game).some((bot) => bot.wins > 0));
      assert.equal(game.find(a).wins, 0, 'somebody who does nothing does not win');
    });
  }

  test('stay for the next game', () => {
    const { game, ids: [a] } = withBots(1, 2, { rounds: 1 });
    game.ready(a);
    runUntil(game, () => game.scene.last, { limit: 1000 });
    game.playAgain(a);
    runUntil(game, () => game.phase === 'lobby');
    assert.equal(bots(game).length, 2);
    assert.ok(bots(game).every((bot) => bot.ready));
    assert.equal(game.find(a).ready, false);
  });

  /** Seconds each of many lone bots needs or lasts, shortest first. */
  const durations = (kind) => Array.from({ length: 60 }, (_, seed) => {
    const { game } = withBots(1, 1, { seed });
    game.players.shift();
    game.unplayed = [kind];
    game.flow = game.minigame();
    runUntil(game, () => game.scene.stage === 'play');
    const start = game.time;
    runUntil(game, () => game.scene.stage === 'results');
    return game.time - start;
  }).sort((a, b) => a - b);

  test('are decent at every minigame, but not perfect', () => {
    const mash = durations('mash');
    assert.ok(mash[0] > 6, `mashes like a machine: ${mash[0]}`);
    assert.ok(mash.at(-1) < 25, `barely mashes: ${mash.at(-1)}`);
    for (const kind of ['lava', 'storm']) {
      const times = durations(kind);
      assert.ok(times[30] > 20, `${kind}: usually dies after ${times[30]}`);
      assert.ok(times[10] < 45, `${kind}: hardly ever dies early, ${times[10]}`);
    }
  });
});
