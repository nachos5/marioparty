import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { io } from 'socket.io-client';
import { createServer } from '../server/server.js';

const until = async (condition, what) => {
  for (let i = 0; i < 200; i++) {
    if (condition()) return;
    await new Promise((resolve) => { setTimeout(resolve, 20); });
  }
  throw new Error(`Timed out: ${what}`);
};

describe('server', () => {
  let app;
  let url;
  const sockets = [];

  before(async () => {
    app = createServer({ abandonedSeconds: { empty: 60, waiting: 0.3 } });
    await new Promise((resolve) => { app.server.listen(0, '127.0.0.1', resolve); });
    url = `http://127.0.0.1:${app.server.address().port}`;
  });
  after(async () => {
    sockets.forEach((socket) => socket.disconnect());
    await app.close();
  });

  async function connect(request = {}) {
    const socket = io(url, { transports: ['websocket'], forceNew: true });
    sockets.push(socket);
    const client = { socket };
    socket.on('state', (state) => { client.state = state; });
    socket.on('frame', (frame) => { client.frame = frame; });
    socket.on('you', (id) => { client.playerId = id; });
    socket.on('replaced', () => { client.replaced = true; });
    Object.assign(client, await socket.emitWithAck('hello', request));
    return client;
  }

  test('serves the page, the shared code and the assets', async () => {
    for (const path of ['/', '/js/main.js', '/shared/rules.js', '/assets/logo.webp', '/sounds/coin.wav']) {
      assert.equal((await fetch(url + path)).status, 200, path);
    }
    for (const path of ['/server/game.js', '/package.json', '/..%2fpackage.json']) {
      assert.notEqual((await fetch(url + path)).status, 200, path);
    }
  });

  test('players join, play, drop out and come back', async () => {
    const [a, b] = [await connect(), await connect()];
    assert.notEqual(a.playerId, b.playerId);
    await until(() => a.state?.players.length === 2, 'both in the lobby');

    // Nonsense from a browser must not hurt the game.
    b.socket.emit('pick', { nope: true });
    b.socket.emit('move', null);
    b.socket.emit('hello');
    b.socket.emit('star', 'x');
    b.socket.emit('removeBot', a.playerId);
    b.socket.emit('removeBot', { nope: true });

    a.socket.emit('ready');
    b.socket.emit('ready');
    await until(() => a.state.phase === 'roll', 'the game to start');
    await until(() => a.frame?.avatars.length === 2, 'frames');

    const late = await connect();
    assert.equal(late.playerId, null, 'nobody joins a running game');
    assert.equal(late.state.phase, 'roll', 'but they can watch');

    b.socket.disconnect();
    await until(() => a.state.players.some((player) => !player.connected), 'the drop-out to show');
    const back = await connect({ spare: b.token });
    assert.equal(back.playerId, b.playerId);
    await until(() => a.state.players.every((player) => player.connected), 'the return to show');
  });

  test('a second tab gets its own player, a copied tab takes over', async () => {
    const [first] = [...app.game.players];
    const mine = await connect();
    const other = await connect({ spare: mine.token });
    assert.notEqual(other.token, mine.token);
    const copy = await connect({ token: mine.token });
    assert.equal(copy.token, mine.token);
    await until(() => mine.replaced, 'the old tab to be told');
    assert.ok(app.game.find(first.id));
  });

  test('when all players leave, whoever is watching gets to play', async () => {
    const watcher = await connect();
    assert.equal(watcher.playerId, null);
    sockets.filter((socket) => socket !== watcher.socket).forEach((socket) => socket.disconnect());
    await until(() => watcher.playerId !== null, 'a seat');
    await until(() => watcher.state?.phase === 'lobby' && watcher.state.players.length === 1, 'the lobby');

    watcher.socket.emit('addBot');
    await until(() => watcher.state.players.length === 2, 'a computer player');
    assert.equal(watcher.state.players[1].bot, true);
    watcher.socket.emit('ready');
    await until(() => watcher.state.phase === 'roll', 'the game to start');
    watcher.socket.disconnect();
    const next = await connect();
    await until(() => next.playerId !== null, 'the computer not to keep the game to itself');
  });
});
