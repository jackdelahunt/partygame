// The phone's tap sounds, made on the spot so there are no files to load. The player can turn them
// off in the lobby. iPhones can't buzz from a web page, so there the sounds do that job alone.
const STORE = 'partygame-sounds';
let on = localStorage.getItem(STORE) !== 'off';
let audio;

export const soundsOn = () => on;
export function toggleSounds() {
  on = !on;
  localStorage.setItem(STORE, on ? 'on' : 'off');
}

function tone(type, from, to, len, vol, at = 0) {
  const t = audio.currentTime + at;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + len);
}

function noise(len, freq, vol) {
  const buffer = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const n = audio.createBufferSource();
  const f = audio.createBiquadFilter();
  const g = audio.createGain();
  n.buffer = buffer;
  f.type = 'bandpass';
  f.frequency.value = freq;
  g.gain.value = vol;
  n.connect(f).connect(g).connect(audio.destination);
  n.start();
}

const SOUNDS = {
  click: () => { noise(0.03, 2500, 0.5); tone('square', 180, 90, 0.04, 0.08); },
  thud: () => { tone('sine', 160, 45, 0.16, 0.6); noise(0.05, 600, 0.4); },
  pop: () => tone('sine', 260, 900, 0.09, 0.3),
  flip: () => noise(0.09, 1200, 0.5),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.22, i * 0.08)),
  miss: () => tone('triangle', 260, 150, 0.3, 0.2),
};

export function play(name) {
  // Browsers only allow sound once the page has been tapped.
  if (!on || !(navigator.userActivation?.hasBeenActive ?? true)) return;
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
  SOUNDS[name]();
}

export function buzz(pattern) {
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern);
}
