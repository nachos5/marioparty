// The board and how players may move on it.

export const SPACE = {
  NONE: 0,
  BLUE: 1,
  RED: 2,
  QUESTION: 3,
  BLOCKS: 4,
  BOWSER: 7,
  TELEPORT: 13,
  TOAD: 31,
  ARROW_UP: 36,
  ARROW_RIGHT: 37,
  ARROW_DOWN: 38,
  ARROW_LEFT: 39,
  PIPE_GREEN: 60,
  PIPE_RED: 61,
};

export const BOARD = [
  [ 1,  1, 38, 60,  4, 39,  1,  0,  0,  0,  0,  0,  0, 60,  0,  0],
  [ 2,  0,  1,  0,  0,  0,  1,  0,  0,  0,  7,  4,  1,  1,  0,  0],
  [ 1, 39,  1,  0,  0,  0,  2,  0,  0,  0,  2,  0,  0,  0,  0,  0],
  [ 1,  0,  1,  0,  0,  0,  1,  0,  0,  0,  1,  0,  0,  0,  0,  0],
  [ 1, 37,  3,  2,  1,  3, 31, 39,  1,  0,  4,  1, 39,  1,  0,  0],
  [ 2,  0,  0,  0,  1,  0,  1,  0,  1,  0,  0,  1,  0, 36,  0,  0],
  [ 1,  0,  0,  7,  1,  0,  1, 61,  7,  1,  1,  1, 37,  1,  0,  0],
  [60,  1,  1,  4,  0,  0,  1,  0,  0,  0,  0,  0,  0,  3,  0, 61],
  [ 0,  0,  0, 36,  0,  0,  1,  0,  0,  0,  0,  0,  0, 38,  0,  1],
  [ 1, 39,  1,  1,  1,  1, 13, 37,  1,  2,  1,  1, 38,  1,  0,  2],
  [ 1,  0,  0,  0,  0,  0,  1,  0,  0,  0,  0,  0,  1,  0,  0, 38],
  [38,  0,  0,  0,  0,  0, 36,  0,  0,  0,  0,  0,  1,  1,  1, 31],
  [ 1,  2,  3, 37,  1,  0,  1,  2, 39,  1,  0,  0,  2,  0,  0,  1],
  [ 0,  0,  0,  0, 38,  0, 36,  0,  0,  1,  2,  1,  1,  1, 39,  1],
  [ 0,  0,  0,  0,  1, 60,  1,  0,  0,  0,  4,  0,  0,  0,  0,  7],
  [ 0, 61,  1,  1,  4,  0,  1, 39, 31,  1, 60,  0,  0,  0,  0, 61],
];

export const START = { row: 0, col: 0 };

const STEPS = {
  up: { row: -1, col: 0 },
  right: { row: 0, col: 1 },
  down: { row: 1, col: 0 },
  left: { row: 0, col: -1 },
};
const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
const ARROWS = {
  [SPACE.ARROW_UP]: 'up',
  [SPACE.ARROW_RIGHT]: 'right',
  [SPACE.ARROW_DOWN]: 'down',
  [SPACE.ARROW_LEFT]: 'left',
};

export const spaceAt = ({ row, col }) => BOARD[row]?.[col] ?? SPACE.NONE;
export const sameTile = (a, b) => !!a && !!b && a.row === b.row && a.col === b.col;
export const isArrow = (space) => space in ARROWS;
export const isPipe = (space) => space === SPACE.PIPE_GREEN || space === SPACE.PIPE_RED;

/** Every tile holding one of the given spaces. */
export function tilesWith(...spaces) {
  const found = [];
  BOARD.forEach((cells, row) => cells.forEach((space, col) => {
    if (spaces.includes(space)) found.push({ row, col });
  }));
  return found;
}

/**
 * The tiles a player standing on `tile` can step to. Arrows force a direction
 * and cannot be entered against it. Players only turn back at a dead end.
 */
export function nextTiles(tile, previous = null) {
  const forced = ARROWS[spaceAt(tile)];
  const options = [];
  for (const direction of forced ? [forced] : Object.keys(STEPS)) {
    const next = { row: tile.row + STEPS[direction].row, col: tile.col + STEPS[direction].col };
    const space = spaceAt(next);
    if (space === SPACE.NONE) continue;
    if (ARROWS[space] === OPPOSITE[direction]) continue;
    options.push(next);
  }
  if (options.length < 2) return options;
  return options.filter((next) => !sameTile(next, previous));
}
