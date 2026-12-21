// A player's phone: join, react while songs play, make the year's picks, follow your own side of
// the reveal, and run the game if you're the host.
import { REACTION_EMOJI, SCORE_NAMES, PICK_STEPS, esc, post, avatar, clipBar, runClipBars } from './common.js';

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
        ${song.status === 'card' ? '' : clipBar(song.clip)}
      </div>
      <div class="reactions">${s.reactions.map((r) => `<button class="react" data-react="${r}" aria-label="${r}">${REACTION_EMOJI[r]}</button>`).join('')}</div>
      ${hostBar(`
        ${song.status === 'playing' ? `<button class="btn" data-act="${song.paused ? 'resume' : 'pause'}">${song.paused ? 'Play' : 'Pause'}</button>` : ''}
        ${song.status === 'playing' ? '<button class="btn" data-act="seek">Skip 15s</button>' : ''}
        <button class="btn" data-act="next">Next song</button>`)}`;
  },

  vote(s) {
    const step = pickStepFor(s);
    const voted = `<span id="voted">${s.votedCount} of ${s.voterCount} done</span>`;
    const host = hostBar('<button class="btn" data-act="closeVote">Close voting</button>');
    const titleOf = (id) => s.voteOptions.find((o) => o.id === id)?.title;
    const dots = `<div class="dots">${PICK_STEPS.map((p, i) => `<button class="dot ${i === step ? 'here' : ''} ${s.myPicks[p.kind] ? 'done' : ''}" data-step="${i}" aria-label="${esc(p.title)}"></button>`).join('')}</div>`;

    if (step === PICK_STEPS.length) {
      return `
        <div class="now">
          <p class="label">${s.year}</p>
          <h2>All picked</h2>
          <p class="muted">Tap one to change it until everyone's done. ${voted}.</p>
        </div>
        <ul class="summary">${PICK_STEPS.map((p, i) => `<li><button class="option" data-step="${i}"><span class="a">${esc(p.title)}</span><span class="t">${esc(titleOf(s.myPicks[p.kind]))}</span></button></li>`).join('')}</ul>
        ${host}`;
    }

    const { kind, title, hint } = PICK_STEPS[step];
    return `
      <div class="now">
        ${dots}
        <p class="label">${s.year} &middot; ${step + 1} of ${PICK_STEPS.length}</p>
        <h2>${esc(title)}</h2>
        <p class="muted">${esc(hint)}. ${voted}.</p>
      </div>
      <ul class="options">${s.voteOptions
        .map((o) => `<li><button class="option ${o.id === s.myPicks[kind] ? 'on' : ''}" data-pick="${o.id}" data-kind="${kind}"><span class="t">${esc(o.title)}</span><span class="a">${esc(o.artist)}</span></button></li>`)
        .join('')}</ul>
      ${step > 0 ? '<button class="btn ghost" data-back>Back</button>' : ''}
      ${host}`;
  },

  reveal(s) {
    const r = s.myReveal;
    const last = s.results.steps.length - 1;
    const cards = [];
    if (r.favourite) {
      const f = r.favourite;
      const verdict = f.others === 0 ? 'Only you picked it. Maverick.' : `${f.others} ${f.others === 1 ? 'other' : 'others'} picked it too.`;
      cards.push(card('favourite', f.isFavourite || f.others === 0, 'Your favourite', f.title, `${verdict}${f.isFavourite ? ' The room favourite.' : ''}`));
    }
    if (r.room) {
      cards.push(card('room', r.room.correct, 'You predicted', r.room.title, r.room.correct ? 'You read the room.' : r.room.answer.length ? `The room went for ${r.room.answer.join(' and ')}.` : 'There was no room favourite.'));
    }
    if (r.number1) {
      cards.push(card('number1', r.number1.correct, 'You said number one was', r.number1.title, r.number1.correct ? 'Right. Chart nerd.' : `It was ${r.number1.answer}.`));
    }
    if (r.points) {
      const p = r.points;
      cards.push(`
        <div class="card total" data-card="points">
          <p class="label">This year</p>
          <p class="big">+${p.total}</p>
          <p class="breakdown">${Object.entries(SCORE_NAMES).filter(([k]) => p[k]).map(([k, n]) => `${n.label} +${p[k]}`).join(' &middot; ') || 'No points this time'}</p>
        </div>`);
    }
    return `
      <div class="reveal-phone">
        <p class="label">${s.year} results</p>
        ${cards.length ? cards.join('') : `<div class="wait">${avatar(s.me, 'large')}<h2>Eyes on the TV</h2></div>`}
      </div>
      <div class="reactions small">${s.reactions.map((x) => `<button class="react" data-react="${x}" aria-label="${x}">${REACTION_EMOJI[x]}</button>`).join('')}</div>
      ${hostBar(r.step < last ? '<button class="btn" data-act="skipReveal">Skip to the points</button>' : `<button class="btn primary" data-act="continue">${s.yearNumber < s.yearCount ? 'Next year' : 'Final scores'}</button>`)}`;
  },

  final(s) {
    const mine = s.final.board.find((e) => e.id === s.me.id);
    const awards = Object.entries(s.final.awards).filter(([, ids]) => ids.includes(s.me.id));
    return `
      <div class="center">
        <p class="label">Final scores</p>
        <p class="big">${mine?.total ?? 0}</p>
        <p class="secondary">${mine ? `Number ${mine.rank} of ${s.final.board.length}` : ''}</p>
        ${awards.length ? `<div class="awards">${awards.map(([k]) => `<p class="award"><span class="t">${SCORE_NAMES[k].award}</span><span class="a">${SCORE_NAMES[k].blurb}</span></p>`).join('')}</div>` : ''}
        <p class="breakdown">${Object.entries(SCORE_NAMES).map(([k, n]) => `${n.label} ${mine?.[k] ?? 0}`).join(' &middot; ')}</p>
        <p class="muted">Full leaderboard on the TV</p>
      </div>
      ${hostBar('<button class="btn" data-act="restart">Back to the lobby</button>')}`;
  },
};

/** One result card on the phone during the reveal. Good news gets the player's colour. */
function card(key, good, label, title, verdict) {
  return `
    <div class="card ${good ? 'good' : ''}" data-card="${key}">
      <p class="label">${esc(label)}</p>
      <p class="t">${esc(title ?? 'Nothing picked')}</p>
      <p class="v">${esc(verdict)}</p>
    </div>`;
}

// ---- picking --------------------------------------------------------------------------------
// The phone asks for the three picks one at a time. The step lives on the phone only: the server
// just stores picks. Step 3 is the summary once all three are made.

let pickStep = 0;
let pickYear = null;

function firstMissing(picks) {
  const i = PICK_STEPS.findIndex((p) => !picks[p.kind]);
  return i < 0 ? PICK_STEPS.length : i;
}

function pickStepFor(s) {
  if (pickYear !== s.year) {
    pickYear = s.year;
    pickStep = firstMissing(s.myPicks);
  }
  return pickStep;
}

// ---- reveal effects -------------------------------------------------------------------------
// When a card first appears, it slides in. Good news also flashes the screen in the player's
// colour and buzzes the phone (Android only, iPhones have no vibration API in the browser).

let seenCards = new Set();
function revealEffects(s) {
  if (s.phase !== 'reveal') return (seenCards = new Set());
  for (const el of app.querySelectorAll('[data-card]')) {
    const key = `${s.year}:${el.dataset.card}`;
    if (seenCards.has(key)) continue;
    seenCards.add(key);
    el.classList.add('arrive');
    if (el.classList.contains('good') || el.dataset.card === 'points') {
      document.body.style.setProperty('--flash', s.me.colour);
      document.body.classList.remove('flash');
      void document.body.offsetWidth; // restart the animation
      document.body.classList.add('flash');
      // Browsers refuse to vibrate until the player has tapped the page at least once.
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(el.dataset.card === 'points' ? [40, 60, 40] : 80);
    }
  }
}

// Don't redraw under the host's fingers while a dropdown is open.
let pending = null;
function render(s, { force = false } = {}) {
  const focused = document.activeElement;
  if (!force && state && s.phase === state.phase && focused?.tagName === 'SELECT' && app.contains(focused)) {
    pending = s;
    return;
  }
  // While picking, other people's picks only change the count. Update that in place, so the
  // list doesn't redraw under someone's thumb. This phone's own taps redraw with force.
  const votedEl = document.getElementById('voted');
  if (!force && votedEl && state?.phase === 'vote' && s.phase === 'vote' && s.year === state.year && s.me.isHost === state.me.isHost) {
    state = s;
    votedEl.textContent = `${s.votedCount} of ${s.voterCount} done`;
    return;
  }
  state = s;
  pending = null;
  app.innerHTML = screens[s.phase]?.(s) ?? '';
  runClipBars(app);
  revealEffects(s);
}
document.addEventListener('focusout', () => setTimeout(() => pending && render(pending)));

let advanceTimer;
app.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !state) return;
  if (b.dataset.act) act(b.dataset.act);
  else if (b.dataset.pick) {
    // Mark the pick straight away, then move to the next missing pick after a moment, so the
    // player sees what they tapped. Coming from the summary, go back to the summary.
    const { kind, pick } = b.dataset;
    state.myPicks[kind] = pick;
    for (const o of app.querySelectorAll('.option')) o.classList.toggle('on', o === b);
    act('vote', { kind, songId: pick });
    clearTimeout(advanceTimer);
    advanceTimer = setTimeout(() => {
      if (state.phase !== 'vote') return;
      pickStep = firstMissing(state.myPicks);
      render(state, { force: true });
    }, 350);
  } else if (b.dataset.step) {
    clearTimeout(advanceTimer);
    pickStep = Number(b.dataset.step);
    render(state, { force: true });
  } else if ('back' in b.dataset) {
    clearTimeout(advanceTimer);
    pickStep = Math.max(0, pickStep - 1);
    render(state, { force: true });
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
