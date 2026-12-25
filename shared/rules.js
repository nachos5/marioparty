// The numbers that define the game. Used by both the server and the browser.

export const MAX_PLAYERS = 4;
export const ROUNDS = 5;
export const DIE_SIDES = 10;

export const TILE_COINS = 3; // blue spaces give this, red spaces take it
export const BOWSER_COINS = 6; // everybody loses this on a Bowser space
export const STAR_COST = 20;
export const COINS_PER_STAR = 100; // a full purse turns into a star

export const BLOCK_ICONS = ['coin', 'star', 'bowser'];
export const BLOCK_COINS = 5; // three coins in the block room
export const BLOCK_BOWSER_COINS = 10; // three Bowsers in the block room

export const MINIGAME_REWARDS = [20, 15, 10, 5]; // by finishing position

// The order is the order on the character screen: bottom row, then top row.
export const CHARACTERS = [
  'Mario', 'PinkPeach', 'Yoshi', 'Wario', 'PaleToad',
  'Luigi', 'YellowPeach', 'Waluigi', 'PinkToad', 'Bowserjr', 'Boo',
];
