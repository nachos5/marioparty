import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { SPACE } from '../shared/board.js';
import { STAR_COST } from '../shared/rules.js';
import { newGame, playLikeAPerson, runUntil } from './helpers.js';

/** Runs one of the game's generators on its own. */
function perform(game, flow) {
  let result;
  game.flow = (function* () {
    result = yield* flow;
    game.done = true;
    while (true) yield;
  }());
  game.done = false;
  runUntil(game, () => game.done);
  return result;
}

describe('whole games', () => {
  for (const players of [1, 2, 3, 4]) {
    for (const seed of [1, 2, 3, 4, 5]) {
      test(`${players} player(s), seed ${seed}`, () => {
        const { game, ids } = newGame(players, { seed });
        const seen = new Set();
        const each = () => {
          ids.forEach((id) => playLikeAPerson(game, id));
          seen.add(game.phase);
          if (game.scene.kind) seen.add(game.scene.kind);
          for (const player of game.players) {
            assert.ok(player.coins >= 0 && player.coins < 100, `coins: ${player.coins}`);
          }
        };
        runUntil(game, () => game.phase === 'victory', { each, limit: 4000 });
        assert.equal(game.roundsLeft, 0);
        ['roll', 'move', 'storm', 'lava', 'mash'].forEach((part) => assert.ok(seen.has(part), `never saw ${part}`));

        const starsBefore = game.players.reduce((sum, player) => sum + player.stars, 0);
        runUntil(game, () => game.scene.last, { each: () => {} });
        assert.equal(game.players.reduce((sum, player) => sum + player.stars, 0), starsBefore + 2);

        runUntil(game, () => game.phase === 'lobby', { each: () => ids.forEach((id) => game.playAgain(id)) });
        assert.ok(game.players.every((player) => player.coins === 0 && player.stars === 0 && !player.ready));
      });
    }
  }

  test('a game finishes even if nobody touches the controls', () => {
    const { game, ids } = newGame(3, { rounds: 2 });
    ids.forEach((id) => game.ready(id));
    runUntil(game, () => game.phase === 'victory', { limit: 4000 });
  });
});

describe('lobby', () => {
  test('a player can be ready before the first step', () => {
    const { game, ids } = newGame(1);
    game.ready(ids[0]);
    runUntil(game, () => game.phase === 'roll', { limit: 2 });
  });

  test('two players cannot have the same character', () => {
    const { game, ids: [a, b] } = newGame(2);
    assert.notEqual(game.find(a).character, game.find(b).character);
    game.pick(b, game.find(a).character);
    assert.notEqual(game.find(a).character, game.find(b).character);
    game.pick(b, 7);
    assert.equal(game.find(b).character, 7);
    for (const bad of [-1, 11, 1.5, '3', null]) game.pick(b, bad);
    assert.equal(game.find(b).character, 7);
  });

  test('four players fit, a fifth does not', () => {
    const { game } = newGame(4);
    assert.equal(game.join(), null);
  });

  test('leaving removes that player and nobody else', () => {
    const { game, ids: [a, b, c] } = newGame(3);
    game.disconnect(b);
    assert.deepEqual(game.players.map((player) => player.id), [a, c]);
    game.ready(a);
    game.ready(c);
    runUntil(game, () => game.phase === 'roll', { limit: 2 });
  });
});

describe('losing connection', () => {
  test('the game goes on, and the player gets their seat back', () => {
    const { game, ids: [a, b] } = newGame(2);
    [a, b].forEach((id) => game.ready(id));
    runUntil(game, () => game.phase === 'roll');
    game.disconnect(b);
    runUntil(game, () => game.current?.id === b && game.phase === 'move', { each: () => playLikeAPerson(game, a), limit: 60 });
    const { coins } = Object.assign(game.find(b), { coins: 12 });
    assert.equal(game.reconnect(b), true);
    assert.equal(game.find(b).coins, coins);
  });

  test('an empty game can be dropped', () => {
    const { game, ids: [a] } = newGame(1);
    game.ready(a);
    runUntil(game, () => game.phase === 'roll');
    game.disconnect(a);
    game.reset();
    assert.equal(game.phase, 'lobby');
    assert.equal(game.players.length, 0);
    assert.notEqual(game.join(), null);
  });
});

describe('spaces', () => {
  const land = (space, coins, options) => {
    const { game, ids: [a, b] } = newGame(2, options);
    game.players.forEach((player) => { player.coins = coins; });
    game.current = game.find(a);
    const another = perform(game, game.land(game.find(a), space));
    return { another, mine: game.find(a).coins, theirs: game.find(b).coins, game };
  };

  test('blue gives 3 coins', () => assert.equal(land(SPACE.BLUE, 10).mine, 13));
  test('red takes 3 coins', () => assert.equal(land(SPACE.RED, 10).mine, 7));
  test('coins never go below zero', () => assert.equal(land(SPACE.RED, 1).mine, 0));
  test('Bowser takes 6 coins from everybody', () => {
    const { mine, theirs } = land(SPACE.BOWSER, 10);
    assert.deepEqual([mine, theirs], [4, 4]);
  });
  test('Toad gives another turn', () => assert.equal(land(SPACE.TOAD, 0).another, true));
  test('the block room ends by itself', () => assert.equal(land(SPACE.BLOCKS, 20).game.icons, null));
  test('a question mark always ends', () => {
    for (let seed = 1; seed < 12; seed++) assert.equal(land(SPACE.QUESTION, 20, { seed }).another, false);
  });
  test('100 coins become a star', () => {
    const { game, ids: [a] } = newGame(1);
    game.find(a).coins = 95;
    game.addCoins(game.find(a), 20);
    assert.deepEqual([game.find(a).coins, game.find(a).stars], [15, 1]);
  });
});

describe('the star', () => {
  const offer = (coins, answer) => {
    const { game, ids: [a] } = newGame(1);
    const player = game.find(a);
    game.current = player;
    player.coins = coins;
    player.tile = game.star = { row: 0, col: 1 };
    const flow = game.offerStar(player);
    game.flow = flow;
    game.tick();
    game.answerStar(a, answer);
    perform(game, flow);
    return { coins: player.coins, stars: player.stars, moved: game.star.row !== 0 || game.star.col !== 1 };
  };

  test('costs what it says', () => assert.deepEqual(offer(STAR_COST + 2, true), { coins: 2, stars: 1, moved: true }));
  test('stays put when somebody says no', () => assert.deepEqual(offer(50, false), { coins: 50, stars: 0, moved: false }));
  test('cannot be bought without the coins', () =>
    assert.deepEqual(offer(STAR_COST - 1, true), { coins: STAR_COST - 1, stars: 0, moved: false }));
});

test('the die rolls every number from 1 to 10', () => {
  const { game, ids: [a] } = newGame(1);
  game.current = game.find(a);
  const rolled = new Set();
  game.flow = game.roll(game.find(a));
  for (let i = 0; i < 2400; i++) {
    game.tick();
    if (game.phase === 'roll') rolled.add(game.die);
  }
  assert.deepEqual([...rolled].sort((x, y) => x - y), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});
