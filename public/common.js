// Shared between the TV page and the phone page.

/** The reactions, with the colour of their key. */
export const REACTIONS = {
  love: { emoji: '❤️', name: 'Love', colour: '#ff86c0' },
  cry: { emoji: '😭', name: 'Tears', colour: '#3f63ff' },
  cringe: { emoji: '😬', name: 'Cringe', colour: '#ffd21c' },
  nope: { emoji: '👎', name: 'Nope', colour: '#ff5130' },
};

/** The four scores: a short label for points, and the award title for the end of the game. */
export const SCORE_NAMES = {
  crowd: { label: 'Crowd', award: 'Crowd pleaser', blurb: 'Liked what everyone else liked' },
  maverick: { label: 'Maverick', award: 'Maverick', blurb: 'Picked the songs nobody else would' },
  mind: { label: 'Mind reader', award: 'Mind reader', blurb: 'Called the room favourite' },
  chart: { label: 'Chart nerd', award: 'Chart nerd', blurb: 'Knew the biggest songs of each year' },
};

/** The three picks, in the order the phone asks for them. */
export const PICK_STEPS = [
  { kind: 'favourite', title: 'Your favourite', hint: 'The one you liked best' },
  { kind: 'room', title: 'What will the room pick?', hint: 'Points if you call the room favourite' },
  { kind: 'number1', title: 'Which was number one?', hint: 'The biggest song of the year' },
];

/** Escape text for use inside innerHTML. */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export async function post(path, body = {}) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export function playerById(state, id) {
  return state.players.find((p) => p.id === id);
}

// ---- parts of the toy, styled in toy.css ----------------------------------------------------

const KEY_COLOURS = ['#ffd21c', '#ff86c0', '#3f63ff', '#1fc79a', '#ff5130'];
/** A key colour by position. The second row of five is shifted so no key matches the one above. */
export const keyColour = (i) => KEY_COLOURS[(i + 2 * Math.floor(i / 5)) % 5];

/** Blue and dark keys need white writing. */
const DARK_KEYS = ['#3f63ff', '#5a4e48'];

/** A key: a thick wall with a cap on top that sinks. A div when it's only for show. */
export function key({ cls = '', colour, attrs = '', style = '', tag = 'button' }, inner) {
  const type = tag === 'button' && !/type=/.test(attrs) ? 'type="button"' : '';
  return `<${tag} class="key ${DARK_KEYS.includes(colour) ? 'light' : ''} ${cls}" style="--k:${colour};${style}" ${type} ${attrs}><span class="cap">${inner}</span></${tag}>`;
}

/** A player's picture as a round sticker: their selfie if they took one, or their emoji. */
export function sticker(p, cls = '') {
  return `<span class="sticker ${cls}" style="--c:${esc(p.colour)}">${p.photo ? `<img src="${esc(p.photo)}" alt="">` : `<i>${esc(p.avatar)}</i>`}</span>`;
}

/** A song's picture behind glass. Shows a music note when there isn't one. */
export function picture(song) {
  return `<span class="glass"><span class="note">♪</span>${song.thumb ? `<img src="${esc(song.thumb)}" alt="" onerror="this.remove()">` : ''}</span>`;
}

/** A mechanical counter. Change it later with setOdo() and the digits roll. */
export function odo(n, size = 2, attrs = '') {
  const digits = String(n).padStart(size, '0').split('');
  const reel = Array.from({ length: 10 }, (_, d) => `<b>${d}</b>`).join('');
  return `<span class="odo" role="img" aria-label="${n}" ${attrs}>${digits.map((d) => `<i style="--n:${d}"><span>${reel}</span></i>`).join('')}</span>`;
}

export function setOdo(el, n) {
  if (!el) return;
  const reels = el.children;
  el.setAttribute('aria-label', n);
  String(n).padStart(reels.length, '0').split('').forEach((d, i) => reels[i]?.style.setProperty('--n', d));
}

/**
 * The row of 15 bulbs: how much of the song is left to hear. Each update from the server redraws
 * it from the server's own count, so screens never drift apart.
 */
export function bulbs(clip) {
  const data = clip ? `data-remaining="${clip.remainingMs}" data-total="${clip.totalMs}" data-running="${clip.running}"` : '';
  return `<div class="bulbs" role="img" aria-label="Time left in the clip" ${data}></div>`;
}

const bulbEnds = new WeakMap();
setInterval(() => {
  for (const el of document.querySelectorAll('.bulbs[data-total]')) {
    const { remaining, total, running } = el.dataset;
    if (!bulbEnds.has(el)) bulbEnds.set(el, performance.now() + Number(remaining));
    const left = running === 'true' ? bulbEnds.get(el) - performance.now() : Number(remaining);
    el.style.setProperty('--lit', Math.max(0, Math.ceil((15 * left) / total)));
  }
}, 100);

/**
 * Draws a screen without disturbing what hasn't changed. When `key` is new the whole screen is
 * replaced. Otherwise only the [data-part] elements whose HTML differs are, so a key someone is
 * holding down stays under their thumb. Returns the names of the parts it replaced, or null when
 * it drew the whole screen.
 */
export function draw(root, screenKey, html) {
  const next = document.createElement('template');
  next.innerHTML = html;
  const parts = new Map([...next.content.querySelectorAll('[data-part]')].map((el) => [el.dataset.part, el]));
  const sources = new Map([...parts].map(([name, el]) => [name, el.outerHTML]));
  const old = root.drawn;
  root.drawn = { screenKey, sources };
  if (old?.screenKey !== screenKey) {
    root.replaceChildren(next.content);
    return null;
  }
  const changed = [];
  for (const [name, el] of parts) {
    if (old.sources.get(name) === sources.get(name)) continue;
    root.querySelector(`[data-part="${name}"]`)?.replaceWith(el);
    changed.push(name);
  }
  return changed;
}

export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const SPRING = CSS.supports('transition-timing-function', 'linear(0, 1)')
  ? 'linear(0, 0.009, 0.035 2.1%, 0.141, 0.281 6.7%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1)'
  : 'cubic-bezier(0.3, 1.6, 0.5, 1)';
document.documentElement.style.setProperty('--spring', SPRING);

/** Web animation that does nothing for people who asked for less motion. */
export function anim(el, frames, opts = {}) {
  if (!REDUCED && el) el.animate(frames, { duration: 400, easing: SPRING, ...opts });
}
