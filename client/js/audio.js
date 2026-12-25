// Sound effects through Web Audio, music through streaming audio elements.

const EFFECTS = [
  'coin', 'diceroll', 'jump', 'movement', 'pipe', 'star', 'arrow', 'tele1', 'tele2', 'random', 'anotherturn',
  'bowser', 'burn',
];
const LOUDNESS = { movement: 0.5, arrow: 0.5, coin: 0.6, tele1: 0.6, tele2: 0.6, random: 0.6, anotherturn: 0.6, bowser: 0.6, burn: 0.75, star: 0.8 };
const ECHO = new Set(['coin', 'star', 'random', 'anotherturn', 'bowser', 'tele1', 'tele2']);

const numbered = (name, count) => Array.from({ length: count }, (_, n) => `${name}${n + 1}`);
const MUSIC = {
  lobby: ['opening'],
  board: numbered('mapmusic', 4),
  rules: ['minigamerules'],
  play: numbered('mgamemusic', 7),
  results: ['mgamewinner'],
  victory: ['winner'],
};
const EFFECT_VOLUME = 0.12;
const MUSIC_VOLUME = 0.08;
const FADE_SECONDS = 0.5;

const context = new AudioContext();
const output = context.createGain();
const buffers = {};
let echo;
let muted = false;
let unlocked = false;
let wanted = null;
let song = null;

/** A short echo that bounces between left and right. */
function createEcho() {
  const input = context.createGain();
  const left = context.createDelay();
  const right = context.createDelay();
  const feedback = context.createGain();
  const both = context.createChannelMerger(2);
  left.delayTime.value = 0.25;
  right.delayTime.value = 0.25;
  feedback.gain.value = 0.3;
  input.connect(left).connect(right).connect(feedback).connect(left);
  left.connect(both, 0, 0);
  right.connect(both, 0, 1);
  both.connect(output);
  input.gain.value = 0.3;
  return input;
}

export async function loadSounds() {
  output.gain.value = EFFECT_VOLUME;
  output.connect(context.destination);
  echo = createEcho();
  await Promise.all(EFFECTS.map(async (name) => {
    const response = await fetch(`sounds/${name}.wav`);
    buffers[name] = await context.decodeAudioData(await response.arrayBuffer());
  }));
}

export function playSound(name) {
  if (!unlocked || muted || !buffers[name]) return;
  const source = context.createBufferSource();
  const volume = context.createGain();
  source.buffer = buffers[name];
  volume.gain.value = LOUDNESS[name] ?? 1;
  source.connect(volume).connect(output);
  if (ECHO.has(name)) volume.connect(echo);
  source.start();
}

function fadeOut(audio) {
  const start = audio.volume;
  const began = performance.now();
  const timer = setInterval(() => {
    const left = 1 - (performance.now() - began) / 1000 / FADE_SECONDS;
    audio.volume = Math.max(0, start * left);
    if (left > 0) return;
    clearInterval(timer);
    audio.pause();
  }, 30);
}

/** Switches to a random song for this part of the game. */
export function playMusic(part) {
  if (part === wanted) return;
  wanted = part;
  if (!unlocked) return;
  if (song) fadeOut(song);
  const choices = MUSIC[part];
  song = new Audio(`sounds/songs/${choices[Math.floor(Math.random() * choices.length)]}.mp3`);
  song.loop = part !== 'victory';
  song.muted = muted;
  song.volume = MUSIC_VOLUME;
  song.play().catch(() => {}); // the next part of the game tries again
}

/** Browsers keep pages silent until the first key press or click. */
export function unlockAudio() {
  if (unlocked) return;
  unlocked = true;
  context.resume();
  const part = wanted;
  wanted = null;
  if (part) playMusic(part);
}

export function toggleMute() {
  muted = !muted;
  if (song) song.muted = muted;
}
