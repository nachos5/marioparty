// Where things are on the 1366 x 768 game screen. The server needs this too,
// because it runs the platforming.

export const WIDTH = 1366;
export const HEIGHT = 768;
export const TILE = 48;

/** The board in the middle; the score room is left of it, the game room right. */
export const MAP = { left: 299, top: 0, right: 1067, bottom: 768 };

/** The side rooms are walls of 13 x 26 bricks. */
export const BRICK = { w: MAP.left / 13, h: HEIGHT / 26 };

const gameRoom = (left, top, right, bottom) => ({
  left: MAP.right + BRICK.w * left,
  top: BRICK.h * top,
  right: MAP.right + BRICK.w * right,
  bottom: BRICK.h * bottom,
});

export const DIE = gameRoom(5, 6, 8, 9);
export const BLOCKS = [gameRoom(2.5, 18, 4.5, 20), gameRoom(5.5, 18, 7.5, 20), gameRoom(8.5, 18, 10.5, 20)];

/** The minigame screen: the board area inside its pipe frame. */
export const FRAME = 28.8;
export const STAGE = {
  left: MAP.left + FRAME,
  top: MAP.top + FRAME,
  right: MAP.right - FRAME,
  bottom: MAP.bottom - FRAME,
};

/** The places an avatar can be, and how it moves there. */
export const ARENAS = {
  dice: { mode: 'platform', ...gameRoom(1, 3, 12, 12), solids: [DIE] },
  blocks: { mode: 'platform', ...gameRoom(1, 14, 12, 23), solids: BLOCKS },
  storm: { mode: 'platform', ...STAGE, solids: [] },
  lava: { mode: 'topdown', ...STAGE, solids: [] },
  mash: { mode: 'mash', ...STAGE, solids: [] },
};

export const FINISH_Y = STAGE.top + (STAGE.bottom - STAGE.top) / 8;
