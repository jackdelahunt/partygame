// Shared between the TV page and the phone page.

export const REACTION_EMOJI = { fire: '🔥', love: '❤️', laugh: '😂', cringe: '😬', nope: '👎' };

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

export function playerById(state, id) {
  return state.players.find((p) => p.id === id);
}
