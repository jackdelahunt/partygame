// A player's phone: join, react while songs play, vote, and run the game if you're the host.
import { REACTION_EMOJI, esc, post, avatar } from './common.js';

const app = document.getElementById('app');
const AVATARS = ['🦊', '🐸', '🐼', '🐙', '🦉', '🐢', '🦄', '🐝', '🐧', '🦁', '🐨', '🐳', '🦖', '🐌', '🦩', '🐶'];
const COLOURS = ['#e8604c', '#f2a93b', '#e9d45c', '#7cc66a', '#3fb8a3', '#4aa3df', '#7b7fe0', '#c173d6', '#e86fa4', '#b8a48c'];

// ?slot=2 gives a second player in the same browser, handy for testing with tabs.
const slot = new URLSearchParams(location.search).get('slot') ?? '1';
const STORE = `partygame-player-${slot}`;
let me = JSON.parse(localStorage.getItem(STORE) || 'null'); // { id, token }
let state = null;
let events = null;

// ---- helpers --------------------------------------------------------------------------------

let toastTimer;
function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
}

function act(action, body = {}) {
  return post(`/api/player/${action}`, { ...me, ...body }).catch((e) => toast(e.message));
}

// ---- joining --------------------------------------------------------------------------------

const draft = {
  name: '',
  avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)],
  colour: COLOURS[Math.floor(Math.random() * COLOURS.length)],
};

function renderJoin() {
  app.innerHTML = `
    <form class="join" id="join">
      <h1>Join the game</h1>
      <label class="field">
        <span class="label">Your name</span>
        <input id="name" maxlength="16" autocomplete="nickname" autocapitalize="words" value="${esc(draft.name)}" required>
      </label>
      <div class="field">
        <span class="label">Avatar</span>
        <div class="grid avatars">${AVATARS.map((a) => `<button type="button" class="pick ${a === draft.avatar ? 'on' : ''}" data-avatar="${a}">${a}</button>`).join('')}</div>
      </div>
      <div class="field">
        <span class="label">Colour</span>
        <div class="grid colours">${COLOURS.map((c) => `<button type="button" class="swatch ${c === draft.colour ? 'on' : ''}" data-colour="${c}" style="--player:${c}" aria-label="Colour ${c}"></button>`).join('')}</div>
      </div>
      <div class="preview">${avatar({ avatar: draft.avatar, colour: draft.colour }, 'large')}</div>
      <button class="btn primary wide" type="submit">Join</button>
    </form>`;
  const form = document.getElementById('join');
  form.querySelector('#name').addEventListener('input', (e) => (draft.name = e.target.value));
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-avatar],[data-colour]');
    if (!b) return;
    if (b.dataset.avatar) draft.avatar = b.dataset.avatar;
    if (b.dataset.colour) draft.colour = b.dataset.colour;
    renderJoin();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      me = await post('/api/join', draft);
      localStorage.setItem(STORE, JSON.stringify(me));
      connect();
    } catch (err) {
      toast(err.message);
    }
  });
}

// ---- screens --------------------------------------------------------------------------------

function hostBar(buttons) {
  if (!state.me.isHost) return '';
  return `<div class="host"><p class="label">Host controls</p><div class="row">${buttons}</div></div>`;
}

function yearOptions(from, to, selected) {
  let out = '';
  for (let y = from; y <= to; y++) out += `<option ${y === selected ? 'selected' : ''}>${y}</option>`;
  return out;
}

const screens = {
  lobby(s) {
    const { from, to, songsPerYear, clipSeconds } = s.settings;
    const years = to - from + 1;
    const settings = s.me.isHost
      ? `
        <form class="settings" id="settings">
          <p class="label">Game settings</p>
          <div class="pair">
            <label class="field"><span class="label">From</span><select name="from">${yearOptions(s.bounds.from, s.bounds.to, from)}</select></label>
            <label class="field"><span class="label">To</span><select name="to">${yearOptions(from, s.bounds.to, to)}</select></label>
          </div>
          <div class="pair">
            <label class="field"><span class="label">Songs per year</span><select name="songsPerYear">${Array.from({ length: s.maxSongsPerYear }, (_, i) => `<option value="${i + 1}" ${i + 1 === songsPerYear ? 'selected' : ''}>Top ${i + 1}</option>`).join('')}</select></label>
            <label class="field"><span class="label">Clip length</span><select name="clipSeconds">${s.clipLengths.map((c) => `<option value="${c}" ${c === clipSeconds ? 'selected' : ''}>${c} seconds</option>`).join('')}</select></label>
          </div>
          <p class="muted">${years} ${years === 1 ? 'year' : 'years'}, ${years * songsPerYear} songs, about ${Math.round((years * songsPerYear * (clipSeconds + 5)) / 60)} minutes of music</p>
          <button class="btn primary wide" type="button" data-act="start">Start the game</button>
        </form>`
      : `<p class="secondary">Waiting for the host to start</p>`;
    return `
      <div class="me">${avatar(s.me, 'large')}<div><h1>${esc(s.me.name)}</h1><p class="muted">${s.me.isHost ? "You're the host" : "You're in"}</p></div></div>
      <p class="muted">${s.players.length} ${s.players.length === 1 ? 'player' : 'players'} here</p>
      ${settings}`;
  },

  year(s) {
    return `
      <div class="center">
        <p class="label">Year ${s.yearNumber} of ${s.yearCount}</p>
        <h1 class="year">${s.year}</h1>
        <p class="secondary">Get ready</p>
      </div>
      ${hostBar('<button class="btn" data-act="next">Skip intro</button>')}`;
  },

  song(s) {
    const song = s.song;
    const title = song.titleShown ? `<h2>${esc(song.title)}</h2><p class="secondary">${esc(song.artist)}</p>` : `<h2 class="muted">Listen</h2><p>&nbsp;</p>`;
    return `
      <div class="now">
        <p class="label">${s.year} &middot; Song ${s.songNumber} of ${s.songCount}</p>
        ${title}
      </div>
      <div class="reactions">${s.reactions.map((r) => `<button class="react" data-react="${r}" aria-label="${r}">${REACTION_EMOJI[r]}</button>`).join('')}</div>
      ${hostBar(`
        ${song.status === 'playing' ? `<button class="btn" data-act="${song.paused ? 'resume' : 'pause'}">${song.paused ? 'Play' : 'Pause'}</button>` : ''}
        ${song.status === 'playing' ? '<button class="btn" data-act="seek">Skip 15s</button>' : ''}
        <button class="btn" data-act="next">Next song</button>`)}`;
  },

  vote(s) {
    return `
      <div class="now">
        <p class="label">${s.year}</p>
        <h2>Pick your favourite</h2>
        <p class="muted">You can change it until everyone has voted. <span id="voted">${s.votedCount} of ${s.voterCount} voted</span>.</p>
      </div>
      <ul class="options">${s.voteOptions
        .map((o) => `<li><button class="option ${o.id === s.myVote ? 'on' : ''}" data-vote="${o.id}"><span class="t">${esc(o.title)}</span><span class="a">${esc(o.artist)}</span></button></li>`)
        .join('')}</ul>
      ${hostBar('<button class="btn" data-act="closeVote">Close voting</button>')}`;
  },

  reveal(s) {
    const pts = s.myPoints;
    const fav = s.results.songs.filter((x) => x.favourite);
    const mine = s.results.songs.find((x) => x.pickers.includes(s.me.id));
    return `
      <div class="center">
        <p class="label">${s.year} results</p>
        ${pts ? `<div class="points"><p><span class="n">+${pts.room}</span><span class="label">Room</span></p><p><span class="n">+${pts.maverick}</span><span class="label">Maverick</span></p></div>` : '<p class="secondary">You didn\'t vote this round</p>'}
        ${mine ? `<p class="secondary">Your pick, ${esc(mine.title)}, was number ${mine.rank} that year</p>` : ''}
        ${fav.length ? `<p class="muted">Room favourite: ${fav.map((f) => esc(f.title)).join(', ')}</p>` : ''}
        <p class="muted">Results are on the TV</p>
      </div>
      ${hostBar(`<button class="btn primary" data-act="continue">${s.yearNumber < s.yearCount ? 'Next year' : 'Final scores'}</button>`)}`;
  },

  final(s) {
    const place = (list) => list.find((e) => e.id === s.me.id)?.rank ?? '-';
    return `
      <div class="center">
        <p class="label">Final scores</p>
        <div class="points"><p><span class="n">${s.me.room}</span><span class="label">Room, #${place(s.final.room)}</span></p><p><span class="n">${s.me.maverick}</span><span class="label">Maverick, #${place(s.final.maverick)}</span></p></div>
        <p class="muted">Full leaderboard on the TV</p>
      </div>
      ${hostBar('<button class="btn" data-act="restart">Back to the lobby</button>')}`;
  },
};

// Don't redraw under the host's fingers while a dropdown is open.
let pending = null;
function render(s) {
  const focused = document.activeElement;
  if (state && s.phase === state.phase && focused?.tagName === 'SELECT' && app.contains(focused)) {
    pending = s;
    return;
  }
  // While voting, other people's votes only change the count. Update that in place, so the
  // list doesn't redraw under someone's thumb.
  const votedEl = document.getElementById('voted');
  if (votedEl && state?.phase === 'vote' && s.phase === 'vote' && s.year === state.year && s.me.isHost === state.me.isHost) {
    state = s;
    votedEl.textContent = `${s.votedCount} of ${s.voterCount} voted`;
    for (const o of app.querySelectorAll('.option')) o.classList.toggle('on', o.dataset.vote === s.myVote);
    return;
  }
  state = s;
  pending = null;
  app.innerHTML = screens[s.phase]?.(s) ?? '';
}
document.addEventListener('focusout', () => setTimeout(() => pending && render(pending)));

app.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !state) return;
  if (b.dataset.act) act(b.dataset.act);
  else if (b.dataset.vote) {
    for (const o of app.querySelectorAll('.option')) o.classList.toggle('on', o === b);
    act('vote', { songId: b.dataset.vote });
  } else if (b.dataset.react) {
    b.classList.remove('pop');
    void b.offsetWidth; // restart the animation
    b.classList.add('pop');
    if (navigator.vibrate) navigator.vibrate(10);
    act('react', { type: b.dataset.react });
  }
});

app.addEventListener('change', (e) => {
  const form = e.target.closest('#settings');
  if (!form) return;
  act('settings', Object.fromEntries(new FormData(form)));
});

// ---- connect --------------------------------------------------------------------------------

function connect() {
  events?.close();
  events = new EventSource(`/events?player=${encodeURIComponent(me.id)}&token=${encodeURIComponent(me.token)}`);
  events.addEventListener('state', (e) => render(JSON.parse(e.data)));
  events.addEventListener('invalid', () => {
    // The server restarted or forgot us: join again.
    events.close();
    localStorage.removeItem(STORE);
    me = null;
    state = null;
    renderJoin();
  });
}

if (me) connect();
else renderJoin();
