// Connects browsers to the game: static files, player sessions and updates.

import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { Game } from './game.js';

const folder = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
const FRAME_EVERY = 2; // send positions every second step: 30 times a second
// How long a game waits when all its players are gone: with nobody there, and
// with somebody waiting to play.
const ABANDONED_SECONDS = { empty: 60, waiting: 10 };

export function createServer({ gameOptions, abandonedSeconds = ABANDONED_SECONDS } = {}) {
  const game = new Game(gameOptions);
  const sessions = new Map(); // secret token -> { playerId, socket }

  const app = express();
  app.disable('x-powered-by');
  app.use(express.static(folder('client')));
  app.use('/shared', express.static(folder('shared')));
  const server = http.createServer(app);
  const io = new Server(server);

  /** Gives everybody who is waiting a seat, in the order they arrived. */
  function seatPlayers() {
    for (const session of sessions.values()) {
      if (!session.socket || game.find(session.playerId) || !game.isOpen) continue;
      session.playerId = game.join();
      session.socket.emit('you', session.playerId);
    }
  }

  io.on('connection', (socket) => {
    let session = null;

    // `token` comes from this tab, `spare` from an earlier tab in the same
    // browser. The spare is only used if nobody else is playing with it.
    socket.on('hello', (request, reply) => {
      if (session || typeof reply !== 'function') return;
      const { token, spare } = request ?? {};
      let key = sessions.has(token) ? token : null;
      if (!key && sessions.has(spare) && !sessions.get(spare).socket) key = spare;
      key ??= randomUUID();

      session = sessions.get(key) ?? { playerId: null, socket: null };
      sessions.set(key, session);
      const older = session.socket;
      session.socket = socket;
      if (older) {
        older.emit('replaced');
        older.disconnect();
      }
      if (!game.reconnect(session.playerId)) session.playerId = null;
      seatPlayers();
      reply({ token: key, playerId: session.playerId, state: game.snapshot() });
    });

    const action = (name, handler) => socket.on(name, (value) => {
      if (session?.socket === socket && session.playerId !== null) handler(session.playerId, value);
    });
    action('pick', (id, character) => game.pick(id, character));
    action('addBot', (id) => game.addBot(id));
    action('removeBot', (id, botId) => game.removeBot(id, botId));
    action('ready', (id) => game.ready(id));
    action('move', (id, input) => game.move(id, input));
    action('jump', (id) => game.jump(id));
    action('star', (id, yes) => game.answerStar(id, yes));
    action('again', (id) => game.playAgain(id));

    socket.on('disconnect', () => {
      if (session?.socket !== socket) return; // another tab took over
      session.socket = null;
      game.disconnect(session.playerId);
      seatPlayers();
    });
  });

  let last = performance.now();
  let owed = 0;
  let steps = 0;
  let abandonedAt = null;

  function run() {
    const now = performance.now();
    owed = Math.min(owed + (now - last) / 1000, 0.25); // don't race after a pause
    last = now;
    while (owed >= game.step) {
      owed -= game.step;
      steps++;
      game.tick();
      if (steps % FRAME_EVERY === 0) io.volatile.emit('frame', game.frame());
    }
    if (game.phase === 'lobby') seatPlayers();
    if (game.takeDirty()) io.emit('state', game.snapshot());
    const effects = game.takeEffects();
    if (effects.length) io.emit('effects', effects);
    forgetTheGone(now);
  }

  /** Ends games all players have left, and forgets sessions without a seat. */
  function forgetTheGone(now) {
    if (game.phase === 'lobby' || game.hasPeople) {
      abandonedAt = null;
    } else {
      abandonedAt ??= now;
      const { empty, waiting } = abandonedSeconds;
      if (now - abandonedAt > (io.engine.clientsCount ? waiting : empty) * 1000) game.reset();
    }
    for (const [token, session] of sessions) {
      if (!session.socket && !game.find(session.playerId)) sessions.delete(token);
    }
  }

  const timer = setInterval(run, 1000 / 120);

  return {
    game,
    server,
    close: () => {
      clearInterval(timer);
      return io.close();
    },
  };
}
