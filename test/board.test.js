import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPACE, START, isArrow, isPipe, nextTiles, spaceAt, tilesWith } from '../shared/board.js';

const key = (tile) => (tile ? `${tile.row},${tile.col}` : '-');

/** Every (tile, previous tile) a player can ever be in. */
function reachable() {
  const found = new Map();
  const queue = [{ tile: START, previous: null }];
  while (queue.length) {
    const spot = queue.pop();
    const name = `${key(spot.tile)} from ${key(spot.previous)}`;
    if (found.has(name)) continue;
    found.set(name, spot);
    const space = spaceAt(spot.tile);
    if (isPipe(space)) tilesWith(space).forEach((tile) => queue.push({ tile, previous: null }));
    nextTiles(spot.tile, spot.previous).forEach((tile) => queue.push({ tile, previous: spot.tile }));
  }
  return [...found.values()];
}

test('a player always has somewhere to go', () => {
  for (const { tile, previous } of reachable()) {
    assert.ok(nextTiles(tile, previous).length > 0, `stuck at ${key(tile)} from ${key(previous)}`);
  }
});

test('arrows are followed and never entered backwards', () => {
  assert.deepEqual(nextTiles({ row: 0, col: 2 }), [{ row: 1, col: 2 }]);
  const intoDownArrow = nextTiles({ row: 1, col: 2 }).some((tile) => tile.row === 0 && tile.col === 2);
  assert.equal(intoDownArrow, false);
});

test('players do not turn around when there is another way', () => {
  const previous = { row: 9, col: 3 };
  assert.ok(!nextTiles({ row: 9, col: 4 }, previous).some((tile) => key(tile) === key(previous)));
});

test('arrows never lead in a circle, so free moves always end', () => {
  for (const start of tilesWith(SPACE.ARROW_UP, SPACE.ARROW_RIGHT, SPACE.ARROW_DOWN, SPACE.ARROW_LEFT)) {
    let tile = start;
    for (let i = 0; isArrow(spaceAt(tile)); i++) {
      assert.ok(i < 20, `circle at ${key(start)}`);
      [tile] = nextTiles(tile);
    }
  }
});

test('every kind of pipe has another end', () => {
  assert.ok(tilesWith(SPACE.PIPE_GREEN).length > 1);
  assert.ok(tilesWith(SPACE.PIPE_RED).length > 1);
});
