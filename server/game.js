// The whole game, without any networking. The server calls tick() 60 times a
// second and sends snapshot() to the browsers whenever something changed.
//
// The flow of the game is written as generators: `yield` means "wait for the
// next step", so a turn reads from top to bottom like the rules do.

import {
  BLOCK_BOWSER_COINS, BLOCK_COINS, BLOCK_ICONS, BOWSER_COINS, CHARACTERS, COINS_PER_STAR, DIE_SIDES,
  MAX_PLAYERS, MINIGAME_REWARDS, ROUNDS, STAR_COST, TILE_COINS,
} from '../shared/rules.js';
import { SPACE, START, isArrow, isPipe, nextTiles, sameTile, spaceAt, tilesWith } from '../shared/board.js';
import { ARENAS, STAGE } from '../shared/layout.js';
import { AVATAR, NO_INPUT, STEP, canMove, createAvatar, pressJump, stepAvatar } from '../shared/physics.js';
import { Bot } from './bot.js';
import { MINIGAMES } from './minigames.js';

// How long the game waits for a player before it moves on without them.
const PATIENCE = { roll: 45, star: 25, blocks: 30, ready: 60, lastPage: 120 };
const PATIENCE_GONE = 3; // the same, for a player who lost connection
const FASTEST_MASH = 0.04; // seconds between presses; stops key repeat and scripts

export class Game {
  constructor({ random = Math.random, rounds = ROUNDS } = {}) {
    this.random = random;
    this.rounds = rounds;
    this.step = STEP;
    this.time = 0;
    this.players = [];
    this.nextId = 1;
    this.effects = [];
    this.isDirty = true;
    this.reset();
  }

  // ---- What players can do ----

  /** Whether a person can join. Computer players make room for people. */
  get isOpen() {
    return this.phase === 'lobby' && (this.players.length < MAX_PLAYERS || this.players.some((player) => player.bot));
  }

  /** Whether anybody is there to play, apart from the computer. */
  get hasPeople() {
    return this.players.some((player) => player.connected && !player.bot);
  }

  /** Adds a person to the lobby. Returns their id, or null if there is no room. */
  join() {
    if (!this.isOpen) return null;
    if (this.players.length === MAX_PLAYERS) this.players.splice(this.players.findLastIndex((player) => player.bot), 1);
    const [character] = this.freeCharacters();
    return this.addPlayer(character).id;
  }

  /** Anybody in the lobby can add and remove computer players. */
  addBot(id) {
    if (this.phase !== 'lobby' || !this.find(id) || this.players.length >= MAX_PLAYERS) return;
    this.addPlayer(this.pickFrom(this.freeCharacters()), true);
  }

  removeBot(id, botId) {
    if (this.phase !== 'lobby' || !this.find(id) || !this.find(botId)?.bot) return;
    this.players = this.players.filter((player) => player.id !== botId);
    this.changed();
  }

  freeCharacters() {
    const taken = this.players.map((player) => player.character);
    return CHARACTERS.map((_, index) => index).filter((index) => !taken.includes(index));
  }

  addPlayer(character, isBot = false) {
    const player = {
      id: this.nextId++,
      bot: null,
      character,
      ready: false,
      connected: true,
      input: NO_INPUT,
      presses: 0,
      lastPress: 0,
    };
    if (isBot) player.bot = new Bot(this, player.id);
    this.players.push(player);
    this.clearProgress(player);
    this.players.forEach((each) => this.placeInRoom(each));
    this.changed();
    return player;
  }

  /** In the lobby a player who leaves is gone. In a game their seat is kept. */
  disconnect(id) {
    const player = this.find(id);
    if (!player) return;
    player.connected = false;
    player.input = NO_INPUT;
    if (this.phase === 'lobby') this.removeTheGone();
    this.changed();
  }

  /** Players without a connection go, and the computer doesn't stay on its own. */
  removeTheGone() {
    this.players = this.hasPeople ? this.players.filter((player) => player.connected) : [];
  }

  reconnect(id) {
    const player = this.find(id);
    if (!player) return false;
    player.connected = true;
    this.changed();
    return true;
  }

  pick(id, character) {
    const player = this.find(id);
    if (!player || this.phase !== 'lobby' || player.ready) return;
    if (!Number.isInteger(character) || !CHARACTERS[character]) return;
    const owner = this.players.find((other) => other.character === character);
    if (owner && !owner.bot) return;
    if (owner) owner.character = player.character; // the computer doesn't mind swapping
    player.character = character;
    this.changed();
  }

  /** The Ready button, in the lobby and on the minigame rules. */
  ready(id) {
    const player = this.find(id);
    const rules = this.phase === 'minigame' && this.scene.stage === 'rules';
    if (!player || player.ready || !(this.phase === 'lobby' || rules)) return;
    player.ready = true;
    this.changed();
  }

  move(id, input) {
    const player = this.find(id);
    if (!player) return;
    player.input = { left: !!input?.left, right: !!input?.right, up: !!input?.up, down: !!input?.down };
  }

  jump(id) {
    const player = this.find(id);
    if (!player) return;
    pressJump(player.avatar);
    if (this.time - player.lastPress < FASTEST_MASH) return;
    player.lastPress = this.time;
    player.presses++;
  }

  answerStar(id, yes) {
    if (this.phase === 'star' && this.current?.id === id && this.scene.canAfford) this.scene.answer = !!yes;
  }

  playAgain(id) {
    if (this.phase === 'victory' && this.scene.last && this.find(id)) this.scene.again = true;
  }

  /** Drops the running game and goes back to an empty lobby. */
  reset() {
    this.removeTheGone();
    this.flow = this.main();
    this.openLobby();
  }

  // ---- Running ----

  tick() {
    this.time += this.step;
    for (const player of this.players) player.bot?.act();
    for (const player of this.players) this.moveAvatar(player);
    this.flow.next();
    for (const player of this.players) player.bumped = -1;
  }

  moveAvatar(player) {
    if (!canMove(player.arena, this.scene)) return;
    player.bumped = stepAvatar(player.avatar, player.input, ARENAS[player.arena]);
    if (player.avatar.jumped) this.sound('jump');
  }

  /** Everything the browsers need to draw the game. */
  snapshot() {
    return {
      time: this.time,
      phase: this.phase,
      roundsLeft: this.roundsLeft,
      current: this.current?.id ?? null,
      star: this.star,
      scene: this.scene,
      players: this.players.map(({ id, bot, character, ready, connected, coins, stars, wins, tile, inPipe }) =>
        ({ id, bot: !!bot, character, ready, connected, coins, stars, wins, tile, inPipe })),
    };
  }

  /** The fast-changing part, sent many times a second. */
  frame() {
    return {
      time: this.time,
      die: this.die,
      icons: this.icons?.map(({ icon }) => icon) ?? null,
      avatars: this.players.map(({ id, arena, avatar }) =>
        [id, arena, Math.round(avatar.x * 10) / 10, Math.round(avatar.y * 10) / 10]),
    };
  }

  /** One-off effects (sounds, flying coins) since the last call. */
  takeEffects() {
    return this.effects.splice(0);
  }

  takeDirty() {
    const dirty = this.isDirty;
    this.isDirty = false;
    return dirty;
  }

  // ---- The flow of the game ----

  * main() {
    while (true) {
      while (!this.hasPeople || !this.players.every((player) => player.ready)) yield;
      yield* this.sleep(0.4);
      yield* this.playGame();
      yield* this.victory();
      this.removeTheGone();
      this.openLobby();
    }
  }

  openLobby() {
    this.phase = 'lobby';
    this.scene = {};
    this.current = null;
    this.star = null;
    this.die = 0;
    this.icons = null;
    this.roundsLeft = this.rounds;
    this.unplayed = [];
    this.players.forEach((player) => this.clearProgress(player));
    this.players.forEach((player) => this.placeInRoom(player));
    this.changed();
  }

  * playGame() {
    this.players.forEach((player) => { player.ready = false; });
    this.moveStar();
    while (this.roundsLeft > 0) {
      for (const player of [...this.players]) {
        this.current = player;
        yield* this.turn(player);
      }
      yield* this.minigame();
      this.roundsLeft--;
      this.changed();
    }
  }

  * turn(player) {
    let another = true;
    while (another) {
      yield* this.walk(player, yield* this.roll(player));
      another = yield* this.land(player, spaceAt(player.tile));
      this.die = 0;
      yield* this.sleep(0.6);
    }
  }

  /** The die keeps changing until the player jumps into it. */
  * roll(player) {
    this.setPhase('roll');
    const waited = this.stopwatch();
    let nextFace = 0;
    while (player.bumped !== 0 || player.arena !== 'dice') {
      if (waited() > this.patience(player, PATIENCE.roll)) break;
      if (this.time >= nextFace) {
        this.die = this.pickFrom(Array.from({ length: DIE_SIDES }, (_, i) => i + 1).filter((n) => n !== this.die));
        nextFace = this.time + 0.1;
      }
      yield;
    }
    this.sound('diceroll');
    this.setPhase('move');
    const steps = this.die;
    yield* this.sleep(0.6);
    return steps;
  }

  * walk(player, steps) {
    this.die = steps;
    while (this.die > 0) {
      const next = this.pickFrom(nextTiles(player.tile, player.previous));
      player.previous = player.tile;
      player.tile = next;
      const space = spaceAt(next);
      if (!isArrow(space) && !isPipe(space)) this.die--; // arrows and pipes are free
      this.sound(isArrow(space) ? 'arrow' : 'movement');
      this.changed();
      yield* this.sleep(0.33);

      if (isPipe(space)) {
        const exits = tilesWith(space).filter((tile) => !sameTile(tile, player.tile));
        yield* this.warp(player, this.pickFrom(exits), 'pipe', 'pipe');
      } else if (space === SPACE.TELEPORT) {
        const exits = tilesWith(SPACE.BLUE, SPACE.RED, SPACE.QUESTION, SPACE.BLOCKS, SPACE.BOWSER, SPACE.TOAD);
        yield* this.warp(player, this.pickFrom(exits), 'tele1', 'tele2');
      }
      if (sameTile(player.tile, this.star)) yield* this.offerStar(player);
    }
  }

  * warp(player, tile, soundIn, soundOut) {
    player.inPipe = true;
    this.sound(soundIn);
    this.changed();
    yield* this.sleep(0.8);
    player.tile = tile;
    player.previous = null;
    this.changed();
    yield* this.sleep(0.1);
    player.inPipe = false;
    this.sound(soundOut);
    this.changed();
    yield* this.sleep(0.8);
  }

  * offerStar(player) {
    const canAfford = player.coins >= STAR_COST;
    this.setPhase('star', { canAfford, answer: null });
    const waited = this.stopwatch();
    const limit = () => (canAfford ? this.patience(player, PATIENCE.star) : 2.5);
    while (this.scene.answer === null && waited() < limit()) yield;
    const bought = this.scene.answer === true;
    this.setPhase('move');
    if (!bought) return;

    this.addCoins(player, -STAR_COST);
    yield* this.sleep(0.8);
    this.addStars(player, 1);
    this.effect({ type: 'starTaken', tile: this.star });
    this.star = null;
    this.changed();
    yield* this.sleep(2);
    this.moveStar(player.tile);
    yield* this.sleep(0.6);
  }

  /** What happens on the space where the player stops. Returns true for another turn. */
  * land(player, space) {
    switch (space) {
      case SPACE.BLUE:
        yield* this.payOut([[player, TILE_COINS]]);
        return false;
      case SPACE.RED:
        yield* this.payOut([[player, -TILE_COINS]]);
        return false;
      case SPACE.BOWSER:
        this.sound('bowser');
        yield* this.payOut(this.players.map((each) => [each, -BOWSER_COINS]));
        return false;
      case SPACE.BLOCKS:
        yield* this.blockRoom(player);
        return false;
      case SPACE.QUESTION:
        this.sound('random');
        yield* this.sleep(0.8);
        return yield* this.land(player, this.pickFrom([SPACE.BLUE, SPACE.RED, SPACE.BLOCKS, SPACE.BOWSER]));
      case SPACE.TOAD:
        this.sound('anotherturn');
        this.effect({ type: 'anotherTurn', player: player.id });
        yield* this.sleep(1.2);
        return true;
      default:
        return false;
    }
  }

  /** Hit three blocks. Three of a kind wins coins or a star, or feeds Bowser. */
  * blockRoom(player) {
    this.icons = Array.from({ length: 3 }, () => ({ icon: 0, locked: false }));
    this.setPhase('blocks');
    yield* this.sleep(1.2); // the pipes slide open
    this.place(player, 'blocks', ARENAS.blocks.left + 24);

    const waited = this.stopwatch();
    let nextSpin = 0;
    while (this.icons.some(({ locked }) => !locked)) {
      if (waited() > this.patience(player, PATIENCE.blocks)) break;
      if (this.time >= nextSpin) {
        for (const block of this.icons) {
          if (!block.locked) block.icon = Math.floor(this.random() * BLOCK_ICONS.length);
        }
        nextSpin = this.time + 0.09;
      }
      const hit = player.arena === 'blocks' ? this.icons[player.bumped] : null;
      if (hit && !hit.locked) {
        hit.locked = true;
        this.sound('arrow');
      }
      yield;
    }
    yield* this.sleep(1);

    const [first, ...rest] = this.icons.map(({ icon }) => BLOCK_ICONS[icon]);
    if (rest.every((icon) => icon === first)) {
      if (first === 'coin') yield* this.payOut([[player, BLOCK_COINS]]);
      if (first === 'bowser') {
        this.sound('bowser');
        yield* this.payOut([[player, -BLOCK_BOWSER_COINS]]);
      }
      if (first === 'star') {
        this.addStars(player, 1);
        yield* this.sleep(1.5);
      }
    }
    this.placeInRoom(player);
    this.icons = null;
    this.setPhase('move');
    yield* this.sleep(0.6);
  }

  * minigame() {
    if (!this.unplayed.length) this.unplayed = Object.keys(MINIGAMES);
    const kind = this.pickFrom(this.unplayed);
    this.unplayed = this.unplayed.filter((other) => other !== kind);
    const { arena, play } = MINIGAMES[kind];
    const players = [...this.players];

    players.forEach((player) => { player.ready = false; });
    this.current = null;
    this.setPhase('minigame', { kind, stage: 'rules', startedAt: 0 });
    const lane = (STAGE.right - STAGE.left) / players.length;
    players.forEach((player, index) => this.place(player, arena, STAGE.left + lane * (index + 0.5)));

    const waited = this.stopwatch();
    while (players.some((player) => !player.ready && player.connected) && waited() < PATIENCE.ready) yield;

    this.scene.stage = 'countdown';
    this.scene.startedAt = this.time + 3;
    this.changed();
    yield* this.sleep(3);

    this.scene.stage = 'play';
    this.scene.startedAt = this.time;
    this.changed();
    const order = yield* play(this, players);

    this.scene.results = [];
    for (const ids of order) {
      const rank = this.scene.results.length;
      for (const id of ids) this.scene.results.push({ id, rank, coins: MINIGAME_REWARDS[rank] });
    }
    this.scene.stage = 'results';
    this.changed();
    yield* this.sleep(1.5);
    for (const { id, rank, coins } of this.scene.results) {
      const player = this.find(id);
      if (rank === 0) player.wins++;
      this.addCoins(player, coins);
    }
    yield* this.sleep(4);
    players.forEach((player) => { player.ready = false; });
    players.forEach((player) => this.placeInRoom(player));
  }

  /** Two bonus stars, then the podium. */
  * victory() {
    const best = (key) => {
      const top = Math.max(...this.players.map((player) => player[key]));
      return this.pickFrom(this.players.filter((player) => player[key] === top));
    };
    const richest = best('coins');
    const sharpest = best('wins');

    this.current = null;
    this.star = null;
    this.setPhase('victory', { page: 'intro' });
    yield* this.sleep(4);
    for (const [page, player] of [['coins', richest], ['minigames', sharpest]]) {
      this.setPhase('victory', { page, player: player.id });
      yield* this.sleep(1.5);
      this.addStars(player, 1);
      yield* this.sleep(4);
    }
    this.setPhase('victory', { page: 'end', last: true, again: false });
    const waited = this.stopwatch();
    while (!this.scene.again && waited() < PATIENCE.lastPage) yield;
  }

  // ---- Helpers ----

  * sleep(seconds) {
    const end = this.time + seconds;
    while (this.time < end) yield;
  }

  stopwatch() {
    const start = this.time;
    return () => this.time - start;
  }

  patience(player, seconds) {
    return player.connected ? seconds : PATIENCE_GONE;
  }

  pickFrom(list) {
    return list[Math.floor(this.random() * list.length)];
  }

  find(id) {
    return this.players.find((player) => player.id === id);
  }

  setPhase(phase, scene = {}) {
    this.phase = phase;
    this.scene = scene;
    this.changed();
  }

  changed() {
    this.isDirty = true;
  }

  effect(effect) {
    this.effects.push(effect);
  }

  sound(name) {
    this.effect({ type: 'sound', name });
  }

  clearProgress(player) {
    Object.assign(player, {
      ready: !!player.bot, coins: 0, stars: 0, wins: 0, tile: START, previous: null, inPipe: false, bumped: -1,
    });
  }

  place(player, arena, x) {
    player.arena = arena;
    player.avatar = createAvatar(x, ARENAS[arena].bottom - AVATAR.halfH);
    player.avatar.grounded = true;
    this.changed();
  }

  /** Puts a player in the dice room, spread out so nobody hides behind another. */
  placeInRoom(player) {
    const { left, right } = ARENAS.dice;
    const index = this.players.indexOf(player);
    this.place(player, 'dice', left + ((right - left) * (index + 1)) / (this.players.length + 1));
  }

  * payOut(changes) {
    const largest = Math.max(...changes.map(([player, amount]) => Math.abs(this.addCoins(player, amount))));
    yield* this.sleep(0.5 + largest * 0.12);
  }

  /** Changes a player's coins, never below zero. Returns the real difference. */
  addCoins(player, amount) {
    const change = Math.max(amount, -player.coins);
    if (!change) return 0;
    player.coins += change;
    this.effect({ type: 'coins', player: player.id, amount: change });
    if (player.coins >= COINS_PER_STAR) {
      player.coins -= COINS_PER_STAR;
      this.addStars(player, 1);
    }
    this.changed();
    return change;
  }

  addStars(player, amount) {
    player.stars += amount;
    this.effect({ type: 'star', player: player.id });
    this.changed();
  }

  moveStar(avoid = null) {
    const free = tilesWith(SPACE.BLUE)
      .filter((tile) => !sameTile(tile, avoid) && !this.players.some((player) => sameTile(tile, player.tile)));
    this.star = this.pickFrom(free);
    this.changed();
  }
}
