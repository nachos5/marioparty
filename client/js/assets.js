// Loads the artwork and knows where each picture is on the sprite sheets.

import { SPACE } from '/shared/board.js';
import { CHARACTERS } from '/shared/rules.js';

const NAMES = [
  'sky', 'arena', 'map', 'tiles', 'tokens', 'font', 'numbers', 'coins', 'finish', 'floorBlue', 'floorRed',
  'bowser', 'warpGreen', 'warpRed', 'arrow', 'podium', 'keyA', 'keyD', 'keyEsc', 'keySpace', 'mouse', 'brick',
  'pipeBlue', 'pipeGreen', 'pipeRed', 'pipeYellow', 'frameEnd', 'frameMid', 'logo', 'star', 'block', 'bullet',
  'ready', 'readyOn', 'yes', 'no',
  ...Array.from({ length: 11 }, (_, n) => `die${n}`),
  ...CHARACTERS.map((name) => `pick${name}`),
];

/** Every picture by name. */
export const images = {};

export async function loadImages() {
  await Promise.all(NAMES.map(async (name) => {
    const image = new Image();
    image.src = `assets/${name}.webp`;
    await image.decode();
    images[name] = image;
  }));
}

/** A rectangle on a sprite sheet, given by its centre. */
const cut = (sheet, x, y, w, h = w) => ({ sheet, x: x - w / 2, y: y - h / 2, w, h });

const TOKENS = {
  Mario: [655, 55], Luigi: [655, 120], PinkPeach: [655, 185], Yoshi: [655, 255], Wario: [655, 320],
  YellowPeach: [655, 385], Waluigi: [720, 55], PaleToad: [720, 120], Boo: [720, 185], Bowserjr: [723, 250],
  PinkToad: [720, 320],
};
export const tokens = CHARACTERS.map((name) => cut('tokens', ...TOKENS[name], 60));

const space = (x, y, turn = 0) => ({ ...cut('tiles', x, y, 38), turn });
export const spaces = {
  [SPACE.BLUE]: space(60, 68),
  [SPACE.RED]: space(100, 68),
  [SPACE.QUESTION]: space(140, 68),
  [SPACE.BLOCKS]: space(180, 68),
  [SPACE.BOWSER]: space(100, 107),
  [SPACE.TELEPORT]: space(120, 198),
  [SPACE.TOAD]: space(304, 142),
  [SPACE.ARROW_UP]: space(343, 237),
  [SPACE.ARROW_RIGHT]: space(343, 237, 0.25),
  [SPACE.ARROW_DOWN]: space(343, 237, 0.5),
  [SPACE.ARROW_LEFT]: space(343, 237, 0.75),
  [SPACE.PIPE_GREEN]: space(33, 33),
  [SPACE.PIPE_RED]: space(33, 33),
};

export const coinFrames = Array.from({ length: 6 }, (_, n) => cut('coins', 55 + 120 * n, 100, 100));

const DIGIT_X = [50, 140, 225, 315, 405, 500, 595, 685, 780, 875];
const DIGIT_WIDTH = [100, 76, 90, 90, 90, 100, 90, 90, 90, 90];
export const glyphs = Object.fromEntries(DIGIT_X.map((x, n) => [n, cut('numbers', x, 195, DIGIT_WIDTH[n], 106)]));
const FONT_ROWS = { 37: 'ABCDEFGHI', 125: 'JKLMNOPQR?', 211: 'STUVWXYZ.' };
for (const [y, letters] of Object.entries(FONT_ROWS)) {
  [...letters].forEach((letter, n) => { glyphs[letter] = cut('font', 34 + 50.8 * n, Number(y), 50, 74); });
}
