// The connection to the server, and the latest it told us.

export const net = {
  state: null, // the last snapshot
  frame: null, // the last fast update
  playerId: null, // null while watching
  online: false,
  replaced: false, // the game was opened in another tab
};

export const me = () => net.state?.players.find((player) => player.id === net.playerId) ?? null;
export const playerById = (id) => net.state.players.find((player) => player.id === id);

// The server's clock, guessed from the updates that arrived fastest.
let clockOffset = null;
function syncClock(serverTime) {
  const sample = serverTime - performance.now() / 1000;
  const wayOff = clockOffset === null || Math.abs(sample - clockOffset) > 0.5;
  clockOffset = wayOff ? sample : Math.max(sample, clockOffset - 0.0005);
}
export const serverTime = () => performance.now() / 1000 + (clockOffset ?? 0);

const KEY = 'marioparty';
let socket;

export function connect({ onFrame, onEffects }) {
  return new Promise((resolve) => {
    socket = window.io();
    socket.on('connect', async () => {
      // This tab's own token survives a reload. The one in localStorage lets a
      // closed tab come back.
      const reply = await socket.emitWithAck('hello', {
        token: sessionStorage.getItem(KEY),
        spare: localStorage.getItem(KEY),
      });
      sessionStorage.setItem(KEY, reply.token);
      localStorage.setItem(KEY, reply.token);
      net.playerId = reply.playerId;
      net.state = reply.state;
      net.online = true;
      resolve();
    });
    socket.on('disconnect', () => { net.online = false; });
    socket.on('replaced', () => { net.replaced = true; });
    socket.on('you', (id) => { net.playerId = id; });
    socket.on('state', (state) => { net.state = state; });
    socket.on('frame', (frame) => {
      net.frame = frame;
      syncClock(frame.time);
      onFrame(frame);
    });
    socket.on('effects', (effects) => effects.forEach(onEffects));
  });
}

export const send = (...message) => { if (net.online) socket.emit(...message); };
