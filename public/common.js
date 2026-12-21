// Shared between the TV page and the phone page.

export const REACTION_EMOJI = { fire: '🔥', love: '❤️', laugh: '😂', cringe: '😬', nope: '👎' };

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
  { kind: 'number1', title: 'Which was number one?', hint: 'The biggest song of the year, by charts then and plays today' },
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

/** A player's avatar in their colour. */
export function avatar(p, size = '') {
  return `<span class="avatar ${size}" style="--player:${esc(p.colour)}">${esc(p.avatar)}</span>`;
}

/**
 * The clip progress bar: how much of the song is left to hear. Draw it with clipBar(), then call
 * runClipBars() once it's on the page to start it shrinking. Each update from the server redraws
 * it from the server's own count, so screens never drift apart.
 */
export function clipBar(clip) {
  if (!clip) return '<div class="clipbar waiting"><i></i></div>';
  const pct = (100 * clip.remainingMs) / clip.totalMs;
  return `<div class="clipbar" data-remaining="${clip.remainingMs}" data-running="${clip.running}"><i style="width: ${pct}%"></i></div>`;
}

export function runClipBars(root) {
  for (const bar of root.querySelectorAll('.clipbar[data-running="true"]')) {
    const fill = bar.firstElementChild;
    void fill.offsetWidth; // apply the starting width before the transition begins
    fill.style.transition = `width ${bar.dataset.remaining}ms linear`;
    fill.style.width = '0%';
  }
}

export function playerById(state, id) {
  return state.players.find((p) => p.id === id);
}
