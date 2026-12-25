// Shared by all five proposals: sample data, stand-in pictures, the fake game that drives the
// screens, and the page around them. Each proposal only supplies its own screens and styles.
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SPRING = CSS.supports('transition-timing-function', 'linear(0, 1)')
  ? 'linear(0, 0.009, 0.035 2.1%, 0.141, 0.281 6.7%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1)'
  : 'cubic-bezier(0.3, 1.6, 0.5, 1)';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const SONGS = [
  { id: 1, title: 'Running Up That Hill', artist: 'Kate Bush', score: 94 },
  { id: 2, title: 'Everybody Wants to Rule the World', artist: 'Tears for Fears', score: 94 },
  { id: 3, title: 'Money For Nothing', artist: 'Dire Straits', score: 78 },
  { id: 4, title: 'Burning Heart', artist: 'Survivor', score: 67 },
  { id: 5, title: 'We Are the World', artist: 'USA for Africa', score: 66 },
  { id: 6, title: 'Broken Wings', artist: 'Mr. Mister', score: 65 },
  { id: 7, title: "Don't You (Forget About Me)", artist: 'Simple Minds', score: 63 },
  { id: 8, title: 'Holding Back the Years', artist: 'Simply Red', score: 59 },
  { id: 9, title: 'Walk of Life', artist: 'Dire Straits', score: 54 },
  { id: 10, title: 'How Will I Know', artist: 'Whitney Houston', score: 54 },
];
const PLAY_ORDER = [4, 2, 5, 1, 3, 7, 10, 6, 9, 8];

const REACTIONS = [
  { k: 'fire', e: '🔥', name: 'Fire' },
  { k: 'love', e: '❤️', name: 'Love' },
  { k: 'laugh', e: '😂', name: 'Funny' },
  { k: 'cringe', e: '😬', name: 'Cringe' },
  { k: 'nope', e: '👎', name: 'Nope' },
];
const STEPS = [
  { kind: 'favourite', title: 'Your favourite', hint: 'The one you liked best' },
  { kind: 'room', title: 'What will the room pick?', hint: 'Points if you call the room favourite' },
  { kind: 'number1', title: 'Which was number one?', hint: 'The biggest song of the year' },
];
const SCORES = { crowd: 'Crowd', maverick: 'Maverick', mind: 'Mind reader', chart: 'Chart nerd' };
const COLOURS = ['#e8604c', '#f2a93b', '#e9d45c', '#7cc66a', '#3fb8a3', '#4aa3df', '#7b7fe0', '#e86fa4'];
const AVATARS = ['🦊', '🐸', '🐼', '🐙', '🦉', '🐢', '🦄', '🐝', '🐧', '🦁', '🐨', '🐳', '🦖', '🐌', '🦩', '🐶'];

const PLAYERS = [
  { id: 'you', name: 'Aoife', colour: '#e8604c', avatar: '🦊', selfie: true, face: 0 },
  { id: 'raj', name: 'Raj', colour: '#4aa3df', avatar: '🦉', selfie: true, face: 1, votes: { favourite: 2, number1: 1 } },
  { id: 'marta', name: 'Marta', colour: '#e86fa4', avatar: '🦩', votes: { favourite: 2, number1: 2 } },
  { id: 'dev', name: 'Dev', colour: '#7cc66a', avatar: '🐙', votes: { favourite: 5, number1: 3 } },
  { id: 'sinead', name: 'Sinead', colour: '#f2a93b', avatar: '🐝', selfie: true, face: 2, votes: { favourite: 1, number1: 1 } },
  { id: 'tom', name: 'Tom', colour: '#3fb8a3', avatar: '🦖', votes: { favourite: 4, number1: 2 } },
];
const ME = PLAYERS[0];

// ---- pictures -------------------------------------------------------------------------------

/** Drawn faces standing in for selfies. */
function faceSvg(i) {
  const f = [
    { bg: '#ffd166', skin: '#f3c6a5', hair: '#a8411f', shirt: '#1f6f78' },
    { bg: '#9ad1f5', skin: '#9c6240', hair: '#1d1512', shirt: '#f25f4c' },
    { bg: '#ffb3c7', skin: '#ffdcc2', hair: '#2b2b3a', shirt: '#f5c518' },
  ][i];
  const back = [
    `<path d="M24 50C18 14 82 14 76 50L82 84H18Z" fill="${f.hair}"/>`,
    '',
    `<circle cx="50" cy="16" r="12" fill="${f.hair}"/><path d="M27 56C22 16 78 16 73 56Z" fill="${f.hair}"/>`,
  ][i];
  const front = [
    `<path d="M29 44C32 24 60 22 71 44C58 42 50 36 46 31C42 38 36 42 29 44Z" fill="${f.hair}"/><g fill="#c97a55"><circle cx="37" cy="57" r="1.3"/><circle cx="41" cy="59" r="1.3"/><circle cx="60" cy="59" r="1.3"/><circle cx="64" cy="57" r="1.3"/></g>`,
    `<path d="M28 45C24 18 76 18 72 45C70 34 62 31 50 31C38 31 30 34 28 45Z" fill="${f.hair}"/><path d="M30 56C32 80 68 80 70 56C66 66 60 63 50 63C40 63 34 66 30 56Z" fill="${f.hair}"/>`,
    `<path d="M28 46C30 24 70 24 72 46C66 36 34 36 28 46Z" fill="${f.hair}"/><g fill="none" stroke="#d9273f" stroke-width="2.6"><circle cx="41" cy="49" r="7.5"/><circle cx="60" cy="49" r="7.5"/><path d="M48.500 48h4"/></g>`,
  ][i];
  const mouth = ['<path d="M40 62Q50 75 60 62Z" fill="#7d1f2c"/><path d="M42 62.500H58L57 65H43Z" fill="#fff"/>', '<path d="M42 66Q50 73 58 66" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>', '<circle cx="50" cy="66" r="4.500" fill="#a3293d"/>'][i];
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="100" height="100" fill="${f.bg}"/>${back}<path d="M12 104C14 80 86 80 88 104Z" fill="${f.shirt}"/><path d="M42 68H58V84Q50 92 42 84Z" fill="${f.skin}"/><path d="M29 44C29 26 71 26 71 44C71 66 62 77 50 77C38 77 29 66 29 44Z" fill="${f.skin}"/><circle cx="41" cy="50" r="3" fill="#20151a"/><circle cx="60" cy="50" r="3" fill="#20151a"/>${front}${mouth}</svg>`;
}

/** A player's picture: their selfie if they took one, otherwise their emoji. */
function pic(p, cls = '') {
  const inner = p.selfie ? (p.photo ? `<img src="${p.photo}" alt="">` : faceSvg(p.face)) : `<i>${p.avatar}</i>`;
  return `<span class="pic ${p.selfie ? 'selfie' : 'emoji'} ${cls}" style="--c:${p.colour}" title="${esc(p.name)}">${inner}</span>`;
}

/** One drawn picture per song, standing in for the still from its video. */
const ART = {
  1: '<path fill="#ff9b71" d="M0 0h160v90H0z"/><circle cx="112" cy="36" r="22" fill="#ffe08a"/><path d="M0 74Q40 60 70 62T160 44V90H0Z" fill="#c2436b"/><path d="M0 90Q70 84 104 40Q126 60 160 66V90Z" fill="#5c1f4a"/><path d="M52 90Q92 74 104 41Q104 70 84 90Z" fill="#ffd9b0"/><g stroke="#20101c" stroke-width="3.500" stroke-linecap="round" fill="none"><path d="M84 47l-5 11 6 5-3 9M79 58l-8 5-6-2M83 50l8 3M82 49l-9 1"/></g><circle cx="87" cy="41" r="4" fill="#20101c"/>',
  2: '<path fill="#1c64c9" d="M0 0h160v90H0z"/><circle cx="80" cy="58" r="30" fill="#6fd0f2"/><path d="M58 44q10-10 20-4t4 14-14 8-10-18Zm34 6q12-4 14 6t-8 18-10-8 4-16ZM66 74q10-4 16 4l-4 9q-10-3-12-13Z" fill="#2c9a62"/><path d="M58 30l-5-22 14 10L80 2l13 16 14-10-5 22Z" fill="#ffd23f"/><path d="M58 30h44v5H58Z" fill="#e59a12"/><circle cx="80" cy="21" r="3" fill="#d9273f"/>',
  3: '<path fill="#0f7a6c" d="M0 0h160v90H0z"/><path d="M0 0h60L0 60Z" fill="#14937f"/><circle cx="83" cy="49" r="31" fill="#b87a00"/><circle cx="79" cy="45" r="31" fill="#ffcf33"/><circle cx="79" cy="45" r="23" fill="none" stroke="#c98f0a" stroke-width="3"/><ellipse cx="79" cy="45" rx="8" ry="12" fill="none" stroke="#8a5b00" stroke-width="5"/><path d="M118 20q14-14 28-6-6 10-26 12ZM118 30q14-2 22 8-12 4-22-4Z" fill="#fff"/><path d="M42 20q-14-14-28-6 6 10 26 12Z" fill="#fff"/>',
  4: '<path fill="#3b0d1a" d="M0 0h160v90H0z"/><path d="M80 2q10 14 22 14 0 10 10 14 8 24-8 40H56Q40 54 48 30q8-2 10-14 12 0 22-14Z" fill="#ff7a1a"/><path d="M80 18q8 12 18 14 8 20-4 36H66Q54 50 62 32q10-2 18-14Z" fill="#ffc93c"/><path d="M80 82C44 58 52 36 66 36q9 0 14 9 5-9 14-9c14 0 22 22-14 46Z" fill="#e02440"/><path d="M62 48q2-7 8-7" stroke="#ffb0bb" stroke-width="3" fill="none" stroke-linecap="round"/>',
  5: '<path fill="#ffc42e" d="M0 0h160v90H0z"/><circle cx="80" cy="45" r="23" fill="#2f8fe0"/><path d="M66 38q8-10 16-4t0 12-10 6-6-14Zm20 12q8-4 10 2t-6 10-8-4 4-8Z" fill="#fff2cf"/><g><circle cx="80" cy="12" r="8" fill="#d9273f"/><circle cx="109" cy="24" r="8" fill="#13594f"/><circle cx="117" cy="50" r="8" fill="#e86f1a"/><circle cx="101" cy="74" r="8" fill="#6a2c70"/><circle cx="70" cy="78" r="8" fill="#0d6e8a"/><circle cx="45" cy="58" r="8" fill="#c02f6b"/><circle cx="49" cy="27" r="8" fill="#355f1d"/></g>',
  6: '<path fill="#bcd9e6" d="M0 0h160v90H0z"/><circle cx="34" cy="22" r="12" fill="#fff"/><path d="M50 56Q74 36 98 48L120 42 106 56Q92 74 66 68Z" fill="#26364d"/><path d="M78 50Q72 20 44 8 46 30 58 44Z" fill="#3f5878"/><path d="M88 46l8-20 8 6-4 14Z" fill="#3f5878"/><path d="M104 22l10-14 12 4-14 16Z" fill="#3f5878" transform="rotate(24 114 18)"/><circle cx="108" cy="49" r="1.800" fill="#fff"/>',
  7: '<path fill="#0b8f9c" d="M0 0h160v90H0z"/><path d="M66 90V26q0-14 13-14t13 14v64Z" fill="#f6c19c"/><path d="M71 26q0-9 8-9t8 9v4H71Z" fill="#fde5d4"/><path d="M62 48h34v7H62Z" fill="#e0243c"/><path d="M79 51Q56 28 46 42T79 51ZM79 51q23-23 33-9T79 51Z" fill="#ff4d5e"/><path d="M76 54l-12 22M83 54l10 20" stroke="#e0243c" stroke-width="5" stroke-linecap="round"/>',
  8: '<path fill="#d6452b" d="M0 0h160v90H0z"/><path d="M54 8h52v8H54ZM54 74h52v8H54Z" fill="#4a1409"/><path d="M60 16h40q0 20-15 29 15 9 15 29H60q0-20 15-29-15-9-15-29Z" fill="#ffe9d6"/><path d="M66 26h28q-3 10-14 17-11-7-14-17ZM64 74q2-12 16-16 14 4 16 16Z" fill="#f2a516"/><path d="M80 42v18" stroke="#f2a516" stroke-width="2.500"/>',
  9: '<path fill="#f2f2ee" d="M0 0h160v90H0z"/><path d="M0 58h26l-14 32H0ZM46 58h24L60 90H34ZM92 58h24l2 32H86ZM136 58h24v32h-14Z" fill="#23262e"/><path d="M44 22l24 2q8 14 24 16 18 2 22 14v8H44Z" fill="#e8372c"/><path d="M42 60h74v8q-37 4-74 0Z" fill="#fff" stroke="#23262e" stroke-width="2.500"/><path d="M68 32l8-5M74 38l8-5M82 42l7-6" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M44 40q14 8 34 12" stroke="#fff" stroke-width="4" fill="none"/>',
  10: '<path fill="#ff8fb6" d="M0 0h160v90H0z"/><path d="M80 44v46" stroke="#1f6b3a" stroke-width="5"/><g fill="#fff"><ellipse cx="80" cy="18" rx="8" ry="15"/><ellipse cx="80" cy="18" rx="8" ry="15" transform="rotate(51 80 42)"/><ellipse cx="80" cy="18" rx="8" ry="15" transform="rotate(102 80 42)"/><ellipse cx="80" cy="18" rx="8" ry="15" transform="rotate(205 80 42)"/><ellipse cx="80" cy="18" rx="8" ry="15" transform="rotate(308 80 42)"/><ellipse cx="128" cy="62" rx="7" ry="13" transform="rotate(60 128 62)"/><ellipse cx="34" cy="72" rx="7" ry="13" transform="rotate(-40 34 72)"/></g><circle cx="80" cy="42" r="11" fill="#ffc62e"/>',
};
const art = (s, cls = '') => `<svg class="art ${cls}" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ART[s.id]}</svg>`;

// ---- sound and buzz -------------------------------------------------------------------------

let audio;
function snd(name) {
  if (!S.sound) return;
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
  const t = audio.currentTime;
  const tone = (type, from, to, len, vol = 0.2, at = 0) => {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t + at);
    o.frequency.exponentialRampToValueAtTime(to, t + at + len);
    g.gain.setValueAtTime(vol, t + at);
    g.gain.exponentialRampToValueAtTime(0.001, t + at + len);
    o.connect(g).connect(audio.destination);
    o.start(t + at);
    o.stop(t + at + len);
  };
  const noise = (len, freq, vol = 0.25) => {
    const b = audio.createBuffer(1, audio.sampleRate * len, audio.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const n = audio.createBufferSource();
    const f = audio.createBiquadFilter();
    const g = audio.createGain();
    n.buffer = b;
    f.type = 'bandpass';
    f.frequency.value = freq;
    g.gain.value = vol;
    n.connect(f).connect(g).connect(audio.destination);
    n.start();
  };
  ({
    click: () => { noise(0.03, 2500, 0.5); tone('square', 180, 90, 0.04, 0.08); },
    thud: () => { tone('sine', 160, 45, 0.16, 0.6); noise(0.05, 600, 0.4); },
    tear: () => noise(0.28, 3200, 0.7),
    flip: () => noise(0.09, 1200, 0.5),
    pop: () => tone('sine', 260, 900, 0.09, 0.3),
    gulp: () => { tone('sine', 420, 90, 0.2, 0.4); tone('sine', 120, 320, 0.12, 0.3, 0.18); },
    static: () => noise(0.18, 4200, 0.35),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.22, i * 0.08)),
    miss: () => tone('triangle', 260, 150, 0.3, 0.2),
  })[name]?.();
}
const buzz = (ms) => { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); } catch { /* not supported */ } };

/** Web animation that does nothing for people who asked for less motion. */
function anim(el, frames, opts = {}) {
  if (REDUCED || !el) return { finished: Promise.resolve(), cancel() {} };
  return el.animate(frames, { duration: 400, easing: SPRING, ...opts });
}

// ---- the pretend game -----------------------------------------------------------------------

const S = { screen: 'join', count: 5, host: true, sound: false, idx: 0, t: 0, shown: false, paused: false, picks: {}, step: 0, counts: {} };
const songList = () => PLAY_ORDER.slice(0, S.count).map((id, i) => ({ ...SONGS[id - 1], n: i + 1 }));
const songById = (id) => songList().find((s) => s.id === id);
const nowSong = () => songList()[S.idx];
const rnd = (a, b) => a + Math.random() * (b - a);

/** Everything both reveals need, worked out from the picks with the game's real scoring rules. */
function results() {
  const picks = { favourite: 2, room: 5, number1: 1, ...S.picks };
  for (const k in picks) if (!songById(picks[k])) picks[k] = 2;
  const songs = songList().map((s) => ({ ...s, rank: s.id, pickers: PLAYERS.filter((p) => (p === ME ? picks.favourite : p.votes.favourite) === s.id), guessers: PLAYERS.filter((p) => (p === ME ? picks.number1 : p.votes.number1) === s.id) }));
  const most = Math.max(...songs.map((s) => s.pickers.length));
  const favs = most >= 2 ? songs.filter((s) => s.pickers.length === most) : [];
  const byRank = [...songs].sort((a, b) => a.rank - b.rank);
  const mine = songs.find((s) => s.id === picks.favourite);
  const others = mine.pickers.length - 1;
  const isFav = favs.includes(mine);
  const roomOk = favs.some((s) => s.id === picks.room);
  const oneOk = picks.number1 === 1;
  const points = { crowd: others, maverick: others ? 0 : PLAYERS.length - 1, mind: roomOk ? 3 : 0, chart: oneOk ? 3 : 0 };
  const total = points.crowd + points.maverick + points.mind + points.chart;
  const cards = [
    { key: 'favourite', label: 'Your favourite', song: mine, good: isFav || !others, text: `${others ? `${others} ${others === 1 ? 'other' : 'others'} picked it too.` : 'Only you picked it. Maverick.'}${isFav ? ' The room favourite.' : ''}`, short: isFav ? 'Room favourite' : others ? 'In good company' : 'Maverick', plus: points.crowd + points.maverick },
    { key: 'room', label: 'You predicted', song: songById(picks.room), good: roomOk, text: roomOk ? 'You read the room.' : `The room went for ${favs.map((s) => s.title).join(' and ')}.`, short: roomOk ? 'Mind reader' : 'Not this time', plus: points.mind },
    { key: 'number1', label: 'You said number one was', song: songById(picks.number1), good: oneOk, text: oneOk ? 'Right. Chart nerd.' : `It was ${SONGS[0].title}.`, short: oneOk ? 'Chart nerd' : 'Not this time', plus: points.chart },
  ];
  return { songs, byRank, favs, cards, points, total, scored: Object.entries(SCORES).filter(([k]) => points[k]).map(([k, label]) => ({ label, n: points[k] })) };
}

let D; // the proposal being shown
let phone;
let timers = [];
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
/** Like setTimeout, but dropped when the phone moves to another screen. */
const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
/** Tap handler for buttons matching a selector, now and later, inside one screen. */
const on = (root, sel, fn) => root.addEventListener('click', (e) => { const b = e.target.closest(sel); if (b && root.contains(b)) fn(b, e); });

function drawTv(name) {
  const el = $(`.tv[data-tv="${name}"] .scr`);
  if (el) el.innerHTML = D.tv[name]() + (name === 'song' ? '<div class="floats"></div>' : '');
  if (el) D.after?.(el);
}
const refreshTv = () => { drawTv('vote'); drawTv('reveal'); };

function go(screen, keep) {
  timers.forEach(clearTimeout);
  timers = [];
  S.screen = screen;
  if (screen === 'song' && !keep) { S.idx = 0; }
  if (screen === 'song') startSong();
  if (screen === 'vote' && !keep) { S.picks = {}; S.step = 0; }
  if (screen === 'reveal') drawTv('reveal');
  phone.className = `phone s-${screen}`;
  phone.classList.toggle('shown', S.shown);
  phone.innerHTML = '<div class="root"></div>';
  const root = phone.firstChild;
  D[screen](root);
  D.after?.(root);
  bindSong(root);
  phone.scrollTop = 0;
  $$('.mock [data-go]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.go === screen));
}

function startSong() {
  S.t = 0;
  S.shown = false;
  S.paused = false;
  S.counts = Object.fromEntries(REACTIONS.map((r) => [r.k, Math.floor(rnd(0, 4))]));
  drawTv('song');
}
function nextSong() {
  if (S.idx + 1 >= S.count) return go('vote');
  S.idx++;
  go('song', true);
}

/** Host buttons on the song screen. Each proposal draws them its own way with data-host. */
function bindSong(root) {
  if (S.screen !== 'song') return;
  on(root, '[data-host]', (b) => {
    buzz(10);
    if (b.dataset.host === 'next') return nextSong();
    if (b.dataset.host === 'pause') {
      S.paused = !S.paused;
      phone.classList.toggle('paused', S.paused);
      $$('[data-pause-label]', root).forEach((l) => (l.textContent = S.paused ? 'Play' : 'Pause'));
    } else say('Skipped 15 seconds ahead');
  });
}
const hostButtons = (cls = '') => S.host
  ? `<div class="hostbar ${cls}" role="group" aria-label="Host controls"><button data-host="pause"><b class="ico pause"></b><span data-pause-label>Pause</span></button><button data-host="skip"><b class="ico skip"></b><span>Skip 15s</span></button><button data-host="next"><b class="ico next"></b><span>Next song</span></button></div>`
  : '';
/** The song title area: the title stays hidden for the first seconds, as in the game. */
const reveals = (hidden, shown) => `<span class="when-hidden">${hidden}</span><span class="when-shown">${shown}</span>`;

function react(k, big = 1) {
  S.counts[k] = (S.counts[k] ?? 0) + 1;
  $$(`[data-count="${k}"]`).forEach((el) => { el.textContent = S.counts[k]; });
  D.onCount?.(k);
  const floats = $('.tv .floats');
  if (!floats) return;
  const el = document.createElement('span');
  el.className = 'float';
  el.style.cssText = `left:${rnd(4, 90)}%;--s:${big};--r:${rnd(-25, 25)}deg`;
  el.innerHTML = D.float ? D.float(k) : REACTIONS.find((r) => r.k === k).e;
  floats.append(el);
  setTimeout(() => el.remove(), 2600);
}

let sayTimer;
function say(text) {
  const el = $('#say');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(sayTimer);
  sayTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

// ---- the page around the mockups ------------------------------------------------------------

function start(design) {
  D = design;
  phone = $('#phone');
  $('#tvs').innerHTML = [['song', 'TV while a song plays'], ['vote', 'TV while everyone votes'], ['reveal', D.revealCaption ?? 'TV at the reveal']]
    .filter(([k]) => D.tv[k])
    .map(([k, cap]) => `<figure><div class="tv" data-tv="${k}"><div class="scr tv-${k}"></div></div><figcaption>${cap}</figcaption></figure>`)
    .join('');
  const ro = new ResizeObserver((es) => es.forEach((e) => e.target.style.setProperty('--k', e.contentRect.width / 1280)));
  $$('.tv').forEach((t) => ro.observe(t));

  $('#mock').innerHTML = `
    <div class="jump" role="group" aria-label="Jump to a phone screen">${[['join', 'Join'], ['song', 'Song'], ['vote', 'Vote'], ['reveal', 'Results']].map(([k, l]) => `<button data-go="${k}">${l}</button>`).join('')}</div>
    <div class="opts">
      <label><input type="checkbox" id="opt-ten"> 10 songs in the year</label>
      <label><input type="checkbox" id="opt-host" checked> Show host controls</label>
      <label><input type="checkbox" id="opt-sound"> Tap sounds</label>
      <label class="file"><input type="file" id="opt-photo" accept="image/*"> <span>Try it with your own photo</span></label>
    </div>
    <p class="fine">The other players and their votes are made up. Your photo stays in this page.</p>`;
  on($('#mock'), '[data-go]', (b) => go(b.dataset.go));
  $('#opt-ten').addEventListener('change', (e) => { S.count = e.target.checked ? 10 : 5; S.idx = 0; S.picks = {}; S.step = 0; refreshTv(); go(S.screen); if (S.screen !== 'song') startSong(); });
  $('#opt-host').addEventListener('change', (e) => { S.host = e.target.checked; go(S.screen, true); });
  $('#opt-sound').addEventListener('change', (e) => { S.sound = e.target.checked; snd('pop'); });
  $('#opt-photo').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const img = await createImageBitmap(file);
      const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
      const side = Math.min(img.width, img.height);
      c.getContext('2d').drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 256, 256);
      ME.photo = c.toDataURL('image/jpeg', 0.85);
      ME.selfie = true;
      refreshTv();
      go('join');
    } catch { say("Couldn't read that picture"); }
  });

  S.idx = 0;
  startSong();
  refreshTv();
  const first = location.hash.slice(1);
  go(['join', 'song', 'vote', 'reveal'].includes(first) ? first : 'join');

  let last = performance.now();
  let nextOther = 0;
  const tick = (now) => {
    const dt = Math.min(200, now - last);
    last = now;
    if (!S.paused) {
      S.t += dt;
      // The game waits 5 seconds to name the song. The mockup waits 2.5 so reviewing is quicker.
      if (!S.shown && S.t > 2500) { S.shown = true; D.onNamed?.(); }
      if (S.t > 15000) { if (S.screen === 'song') nextSong(); else { S.idx = (S.idx + 1) % S.count; startSong(); } }
      nextOther -= dt;
      if (nextOther < 0) { nextOther = rnd(500, 1500); if (!REDUCED) react(REACTIONS[Math.floor(rnd(0, 5))].k); }
    }
    const left = 1 - S.t / 15000;
    for (const el of [phone, $('.tv[data-tv="song"]')]) { el?.style.setProperty('--left', Math.max(0, left)); el?.classList.toggle('shown', S.shown); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
