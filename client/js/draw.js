// Drawing helpers: sprites, the bitmap font, and panels with a pipe frame.

import { FRAME } from '/shared/layout.js';
import { coinFrames, glyphs, images, tokens } from './assets.js';

const SHARPNESS = 2; // pre-drawn layers are kept at twice the game resolution

/** Draws something once onto its own canvas, so it is cheap to show again. */
export function createLayer(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * SHARPNESS);
  canvas.height = Math.ceil(height * SHARPNESS);
  const ctx = canvas.getContext('2d');
  ctx.scale(SHARPNESS, SHARPNESS);
  paint(ctx);
  return { draw: (target, x = 0, y = 0) => target.drawImage(canvas, x, y, width, height) };
}

/** Draws a picture (a name or a cut-out) around its centre. `turn` is in full turns. */
export function sprite(ctx, picture, x, y, w, h, { turn = 0, flip = false, alpha = 1 } = {}) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  if (turn) ctx.rotate(turn * Math.PI * 2);
  if (flip) ctx.scale(-1, 1);
  if (typeof picture === 'string') ctx.drawImage(images[picture], -w / 2, -h / 2, w, h);
  else ctx.drawImage(images[picture.sheet], picture.x, picture.y, picture.w, picture.h, -w / 2, -h / 2, w, h);
  ctx.restore();
}

export const coinFrame = (time) => coinFrames[Math.floor(time * 10) % coinFrames.length];

// ---- Text ----

const LETTER_WIDTH = 0.66; // of the text height
const DIGIT_WIDTH = 0.8;
const icon = (paint, width = 1) => ({ paint, width });

/** Pictures that can be mixed into a line of text. */
export const icons = {
  coin: icon((ctx, x, y, size, time) => sprite(ctx, coinFrame(time), x, y, size, size)),
  star: icon((ctx, x, y, size) => sprite(ctx, 'star', x, y, size, size)),
  token: (character) => icon((ctx, x, y, size) => sprite(ctx, tokens[character], x, y, size * 1.15, size * 1.15)),
  picture: (name, width = 1, turn = 0, flip = false) =>
    icon((ctx, x, y, size) => (turn
      ? sprite(ctx, name, x, y, size, size * width, { turn, flip })
      : sprite(ctx, name, x, y, size * width, size, { flip })), width),
};

const partsOf = (line) => (Array.isArray(line) ? line : [line]).flatMap((part) =>
  (typeof part === 'object' ? [part] : [...String(part).toUpperCase()]));
const widthOf = (part) => {
  if (typeof part === 'object') return part.width * 1.1;
  return part >= '0' && part <= '9' ? DIGIT_WIDTH : LETTER_WIDTH;
};

/**
 * Draws one line of text and icons: 'HELLO' or ['HELLO ', icons.star].
 * Shrinks to fit `maxWidth`.
 */
export function text(ctx, line, x, y, size, { align = 'center', maxWidth = Infinity, time = 0 } = {}) {
  const parts = partsOf(line);
  const units = parts.reduce((sum, part) => sum + widthOf(part), 0);
  const height = Math.min(size, maxWidth / units);
  let left = align === 'center' ? x - (units * height) / 2 : x;
  for (const part of parts) {
    const width = widthOf(part) * height;
    const middle = left + width / 2;
    if (typeof part === 'object') part.paint(ctx, middle, y, height, time);
    else if (glyphs[part]) sprite(ctx, glyphs[part], middle, y, width * 0.98, height);
    left += width;
  }
}

// ---- Panels ----

function paintFrame(ctx, w, h) {
  const size = FRAME;
  const half = size / 2;
  const across = { turn: -0.25 };
  const pipe = (name, x, y, options) => sprite(ctx, name, x, y, size + 0.5, size + 0.5, options);
  for (const y of [half, h - half]) {
    for (let x = half + size; x < w - half; x += size) pipe('frameMid', Math.min(x, w - half - size), y, across);
    pipe('frameEnd', half, y, across);
    pipe('frameEnd', w - half, y, { turn: 0.25, flip: true });
  }
  for (const x of [half, w - half]) {
    for (let y = half + size * 2; y < h - half - size; y += size) pipe('frameMid', x, Math.min(y, h - half - size * 2));
    pipe('frameEnd', x, half + size);
    pipe('frameEnd', x, h - half - size, { turn: 0.5, flip: true });
  }
}

const panels = new Map();

/** A framed panel. `box` is { left, top, right, bottom }. */
export function panel(ctx, box, background = 'sky') {
  const w = Math.round(box.right - box.left);
  const h = Math.round(box.bottom - box.top);
  const key = `${background} ${w} ${h}`;
  if (!panels.has(key)) {
    panels.set(key, createLayer(w, h, (layer) => {
      layer.drawImage(images[background], FRAME / 2, FRAME / 2, w - FRAME, h - FRAME);
      paintFrame(layer, w, h);
    }));
  }
  panels.get(key).draw(ctx, box.left, box.top);
}

/** A panel with centred lines of text. Leaves `space` free at the bottom. */
export function message(ctx, box, lines, { size = 40, space = 0, time = 0 } = {}) {
  panel(ctx, box);
  const top = box.top + FRAME;
  const height = box.bottom - FRAME - space - top;
  const gap = height / lines.length;
  lines.forEach((line, index) => {
    text(ctx, line, (box.left + box.right) / 2, top + gap * (index + 0.5), Math.min(size, gap * 0.8), {
      maxWidth: box.right - box.left - FRAME * 3, time,
    });
  });
}
