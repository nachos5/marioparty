// Buttons on the canvas. They are registered again in every frame, and a click
// goes to whatever was drawn last at that spot.

import { sprite, text } from './draw.js';
import { pointer } from './input.js';

let buttons = [];

const inside = (button, x, y) => Math.abs(x - button.x) < button.w / 2 && Math.abs(y - button.y) < button.h / 2;
const buttonAt = (x, y) => buttons.findLast((button) => inside(button, x, y));

export const clearButtons = () => { buttons = []; };
export const clickAt = (x, y) => buttonAt(x, y)?.action();
export const pressMain = () => buttons.find((button) => button.main)?.action();
export const isOverButton = () => !!buttonAt(pointer.x, pointer.y);

/** Makes an area clickable. Returns how much to enlarge it while hovered. */
export function button(area, action, main = false) {
  buttons.push({ ...area, action, main });
  return inside(area, pointer.x, pointer.y) ? 1.06 : 1;
}

/** One of the round picture buttons. Without an action it is only a picture. */
export function pictureButton(ctx, picture, x, y, w, action, main) {
  const h = w * 0.787;
  const scale = action ? button({ x, y, w, h }, action, main) : 1;
  sprite(ctx, picture, x, y, w * scale, h * scale);
}

/** A small green button with a label. */
export function labelButton(ctx, label, x, y, w, h, size, action) {
  const scale = button({ x, y, w, h }, action);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 8);
  ctx.fillStyle = '#1f7a12';
  ctx.strokeStyle = '#0c3306';
  ctx.lineWidth = 3;
  ctx.fill();
  ctx.stroke();
  text(ctx, label, 0, 0, size, { maxWidth: w - 12 });
  ctx.restore();
}
