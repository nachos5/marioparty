// A computer player. It uses the same controls as a person and only looks at
// what the browsers are shown. It is meant to be beatable: it reacts late,
// misjudges distances and sometimes panics.

import { LAVA_GRID, bulletY, lavaLevel, slabUnder, slabsBeside } from '../shared/hazards.js';
import { BLOCKS, DIE, STAGE } from '../shared/layout.js';
import { AVATAR, NO_INPUT } from '../shared/physics.js';

const SKILL = {
  mashPace: [4.8, 7.2], // presses per second, drawn anew for every race
  lavaReaction: [0.3, 1.3], // seconds before it leaves a slab that warns
  lavaPanic: { chance: 0.4, reaction: [2.4, 3.6] }, // now and then it freezes
  stormGlance: [0.14, 0.3], // seconds between looks at the bullets
  stormForesight: 0.8, // how many seconds ahead it sees danger
  stormBlur: 26, // how far off it can be about where a bullet is, in pixels
};
const RUN = 230; // roughly how fast it can move, in pixels per second
const COMFORT = 46; // distance to a bullet that feels safe

const middle = (box) => (box.left + box.right) / 2;

export class Bot {
  constructor(game, id) {
    this.game = game;
    this.id = id;
    this.situation = null;
    this.plan = null;
  }

  get player() {
    return this.game.find(this.id);
  }

  /** Called every step. A new situation starts a new plan. */
  act() {
    const situation = this.look();
    if (situation !== this.situation) {
      this.situation = situation;
      this.plan = situation && this[situation]();
      this.steer(NO_INPUT);
    }
    this.plan?.next();
  }

  /** What there is to do now: the name of one of the plans below, or null. */
  look() {
    const { phase, scene, current } = this.game;
    const { player } = this;
    if (scene.stage === 'rules') return 'getReady';
    if (scene.stage === 'play' && player.arena === scene.kind) return scene.kind;
    if (current !== player) return null;
    if (phase === 'roll') return 'rollDie';
    if (phase === 'star' && scene.canAfford) return 'buyStar';
    if (phase === 'blocks' && player.arena === 'blocks') return 'hitBlocks';
    return null;
  }

  // ---- Plans ----

  * getReady() {
    yield* this.pause(0.5, 1.8);
    this.game.ready(this.id);
  }

  * buyStar() {
    yield* this.pause(1, 2);
    this.game.answerStar(this.id, true);
  }

  * rollDie() {
    yield* this.pause(0.3, 0.9);
    yield* this.walkTo(middle(DIE));
    yield* this.keepJumping();
  }

  * hitBlocks() {
    for (let next = 0; next < BLOCKS.length; next++) {
      yield* this.walkTo(middle(BLOCKS[next]));
      yield* this.pause(0.1, 0.6);
      while (!this.game.icons[next].locked) {
        this.game.jump(this.id);
        yield;
      }
    }
  }

  * mash() {
    const pace = this.between(...SKILL.mashPace);
    while (true) {
      this.game.jump(this.id);
      yield* this.pause(0.75 / pace, 1.25 / pace);
    }
  }

  * lava() {
    const { scene } = this.game;
    const elapsed = () => this.game.time - scene.startedAt;
    const calm = (slab) => lavaLevel(scene.slabs, slab, elapsed()) === 0;
    while (true) {
      yield;
      const here = slabUnder(this.player.avatar);
      if (calm(here)) continue;
      const panics = this.game.random() < SKILL.lavaPanic.chance;
      yield* this.pause(...(panics ? SKILL.lavaPanic.reaction : SKILL.lavaReaction));
      const exits = slabsBeside(here).filter(calm);
      if (exits.length) yield* this.runTo(this.game.pickFrom(exits));
    }
  }

  * storm() {
    const { scene } = this.game;
    const blur = new Map(); // each bullet is misjudged by its own amount
    while (true) {
      for (const bullet of scene.bullets) {
        if (!blur.has(bullet)) blur.set(bullet, this.between(-SKILL.stormBlur, SKILL.stormBlur));
      }
      const { avatar } = this.player;
      const choices = [0, -1, 1].map((way) => {
        const room = Math.min(COMFORT, this.clearance(way, blur));
        const x = avatar.x + way * RUN * 0.3;
        return { way, score: room - Math.abs(x - middle(STAGE)) / 200 }; // rather not end up in a corner
      });
      const { way } = choices.reduce((best, choice) => (choice.score > best.score + 0.5 ? choice : best));
      this.steer({ left: way < 0, right: way > 0 });
      yield* this.pause(...SKILL.stormGlance);
    }
  }

  /** How close bullets seem to come if it keeps going one way. */
  clearance(way, blur) {
    const { game, player: { avatar } } = this;
    let closest = Infinity;
    for (let ahead = 0; ahead <= SKILL.stormForesight; ahead += 0.08) {
      const wanted = avatar.x + way * RUN * ahead;
      const x = Math.min(STAGE.right - AVATAR.halfW, Math.max(STAGE.left + AVATAR.halfW, wanted));
      for (const bullet of game.scene.bullets) {
        const away = Math.hypot(bullet.x + blur.get(bullet) - x, bulletY(bullet, game.time + ahead) - avatar.y);
        closest = Math.min(closest, away);
      }
    }
    return closest;
  }

  // ---- Hands and feet ----

  between(low, high) {
    return low + this.game.random() * (high - low);
  }

  * pause(low, high) {
    yield* this.game.sleep(this.between(low, high));
  }

  steer(input) {
    this.game.move(this.id, input);
  }

  * walkTo(x) {
    for (let away = Infinity; Math.abs(away) > 9; yield) {
      away = x - this.player.avatar.x;
      this.steer({ left: away < -9, right: away > 9 });
    }
    this.steer(NO_INPUT);
  }

  * keepJumping() {
    while (true) {
      this.game.jump(this.id);
      yield* this.pause(0.9, 1.1);
    }
  }

  /** Runs to a slab of the lava floor, just far enough to stand on it safely. */
  * runTo(slab) {
    const size = (STAGE.right - STAGE.left) / LAVA_GRID;
    const inset = this.between(30, 80);
    const left = STAGE.left + (slab % LAVA_GRID) * size;
    const top = STAGE.top + Math.floor(slab / LAVA_GRID) * size;
    const clamp = (value, low) => Math.min(low + size - inset, Math.max(low + inset, value));
    const { avatar } = this.player;
    const [x, y] = [clamp(avatar.x, left), clamp(avatar.y, top)];
    while (Math.abs(x - avatar.x) > 9 || Math.abs(y - avatar.y) > 9) {
      this.steer({ left: avatar.x > x + 9, right: avatar.x < x - 9, up: avatar.y > y + 9, down: avatar.y < y - 9 });
      yield;
    }
    this.steer(NO_INPUT);
  }
}
