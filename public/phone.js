// A player's phone: join, react while songs play, make the year's picks, follow your own side of
// the reveal, and run the game if you're the host. It's drawn as one plastic toy in the player's
// colour, see toy.css.
import { REACTIONS, SCORE_NAMES, PICK_STEPS, REDUCED, esc, post, key, keyColour, sticker, picture, odo, setOdo, bulbs, draw, anim } from './common.js';
import { play, buzz, soundsOn, toggleSounds } from './sounds.js';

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

/** Sends an action to the server. Resolves to whether it got there. Wifi drops get a second try. */
async function act(action, body = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      await post(`/api/player/${action}`, { ...me, ...body });
      return true;
    } catch (e) {
      const offline = e instanceof TypeError; // what fetch throws when nothing answered
      if (offline && attempt < 3 && action !== 'react') await new Promise((r) => setTimeout(r, 700));
      else {
        toast(offline ? 'No connection. Check your wifi' : e.message);
        return false;
      }
    }
  }
}

// ---- selfies --------------------------------------------------------------------------------
// A file input with `capture` opens the phone's own camera app. The nicer live camera view
// (getUserMedia) only works over https, and phones reach the laptop over plain http.

const PHOTO_SIZE = 320;

/** Crops a photo to a centred square and shrinks it to a small JPEG data URL. */
async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = PHOTO_SIZE;
    canvas.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The camera key. It's a label around a hidden file input, so a tap opens the camera. */
const selfieKey = (has) => key({ tag: 'label', cls: 'mid', colour: '#ffd21c' }, `<span>${has ? 'Retake selfie' : 'Take a selfie'}</span><input class="vh" type="file" accept="image/*" capture="user" data-selfie>`);

app.addEventListener('change', async (e) => {
  if (!e.target.matches('[data-selfie]') || !e.target.files[0]) return;
  let photo;
  try {
    photo = await shrinkPhoto(e.target.files[0]);
  } catch {
    return toast("That photo couldn't be read");
  }
  if (me) act('photo', { photo });
  else {
    draft.photo = photo;
    updateJoin();
    slap();
  }
});

// ---- joining --------------------------------------------------------------------------------

const draft = {
  name: '',
  photo: null, // a selfie as a data URL, shown instead of the emoji
  avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)],
  colour: COLOURS[Math.floor(Math.random() * COLOURS.length)],
};

function renderJoin() {
  app.className = 'plastic join';
  app.innerHTML = `
    <form id="join">
      <div class="shell">
        ${mug}
        <h1 class="vh">Join the game</h1>
        <div id="badge"></div>
        <label class="tape"><span class="vh">Your name</span><input id="name" maxlength="16" autocomplete="nickname" autocapitalize="words" placeholder="Your name" value="${esc(draft.name)}" required></label>
      </div>
      <div class="well" id="selfie"></div>
      <div class="sheet" role="group" aria-label="Or pick an emoji">${AVATARS.map((a) => `<button type="button" data-avatar="${a}">${a}</button>`).join('')}</div>
      <div class="well">
        <div class="chips" role="group" aria-label="Your colour">${COLOURS.map((c) => key({ colour: c, attrs: `data-colour="${c}" aria-label="Colour ${c}"` }, '')).join('')}</div>
        ${key({ cls: 'big', colour: '#1fc79a', attrs: 'type="submit"' }, '<span>Join</span>')}
      </div>
    </form>`;
  updateJoin();
  const form = document.getElementById('join');
  form.querySelector('#name').addEventListener('input', (e) => (draft.name = e.target.value));
  form.addEventListener('click', (e) => {
    const b = e.target.closest('[data-avatar],[data-colour]');
    if (!b) return;
    buzz(14);
    if (b.dataset.colour) {
      draft.colour = b.dataset.colour;
      play('click');
      return updateJoin();
    }
    draft.avatar = b.dataset.avatar;
    draft.photo = null;
    updateJoin();
    slap();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      me = await post('/api/join', draft);
      localStorage.setItem(STORE, JSON.stringify(me));
      play('win');
      connect();
    } catch (err) {
      toast(err.message);
    }
  });
}

/** Shows the current choices without redrawing the form, so the keyboard and focus stay put. */
function updateJoin() {
  app.style.setProperty('--mine', draft.colour);
  document.getElementById('badge').innerHTML = sticker(draft, 'huge');
  document.getElementById('selfie').innerHTML = selfieKey(draft.photo);
  for (const b of app.querySelectorAll('[data-avatar]')) b.setAttribute('aria-pressed', !draft.photo && b.dataset.avatar === draft.avatar);
  for (const b of app.querySelectorAll('[data-colour]')) {
    b.classList.toggle('latched', b.dataset.colour === draft.colour);
    b.setAttribute('aria-pressed', b.dataset.colour === draft.colour);
  }
}

/** The new sticker lands on the toy. */
function slap() {
  play('thud');
  anim(app.querySelector('.sticker.huge'), [{ transform: 'scale(1.7) rotate(14deg)', opacity: 0 }, { transform: 'scale(.94) rotate(-6deg)', opacity: 1, offset: 0.5 }, { transform: 'rotate(-5deg)' }], { duration: 360, easing: 'ease-in' });
}

// ---- parts ----------------------------------------------------------------------------------

const GRILLE = [[4, 5], [13, 10], [23, 14], [34, 16], [45, 16], [56, 14], [66, 10], [75, 5], [18, 3], [28, 7], [39.5, 8.5], [51, 7], [61, 3]];
const mug = `<div class="mug" aria-hidden="true"><div><u></u><u></u></div><svg viewBox="0 0 79 20">${GRILLE.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6"/>`).join('')}</svg></div>`;

let squintTimer;
function squint() {
  const el = app.querySelector('.mug');
  if (!el) return;
  el.classList.add('squint');
  clearTimeout(squintTimer);
  squintTimer = setTimeout(() => app.querySelector('.mug')?.classList.remove('squint'), 260);
}

const top3 = (s) => `<header class="top3">${sticker(s.me)}${mug}${odo(s.year, 4)}</header>`;

function hostBar(buttons) {
  return `<div class="hostbar" data-part="host">${state.me.isHost ? buttons.map(([action, label, attrs = '']) => `<button type="button" data-act="${action}" ${attrs}>${label}</button>`).join('') : ''}</div>`;
}

const miniReactions = () => `<div class="minis">${Object.entries(REACTIONS).map(([k, r]) => key({ colour: r.colour, attrs: `data-react="${k}" aria-label="${r.name}"` }, `<span>${r.emoji}</span>`)).join('')}</div>`;

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// ---- screens --------------------------------------------------------------------------------
// Each screen has a key, and its [data-part] elements are the bits that change while it's up.
// draw() in common.js replaces only those.

const options = (list, selected, label = (x) => x) => list.map((x) => `<option value="${x}" ${x === selected ? 'selected' : ''}>${label(x)}</option>`).join('');
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const screens = {
  lobby: {
    key: () => 'lobby',
    html(s) {
      const { from, to, songsPerYear, clipSeconds } = s.settings;
      const years = to - from + 1;
      const minutes = Math.round((years * songsPerYear * (clipSeconds + 5)) / 60);
      const field = (label, name, inner) => `<label class="lcd"><span>${label}</span><select name="${name}">${inner}</select></label>`;
      const settings = s.me.isHost
        ? `<form class="well" id="settings" data-part="settings">
            <div class="pair">${field('From', 'from', options(range(s.bounds.from, s.bounds.to), from))}${field('To', 'to', options(range(from, s.bounds.to), to))}</div>
            <div class="pair">${field('Songs per year', 'songsPerYear', options(range(1, s.maxSongsPerYear), songsPerYear, (n) => `Top ${n}`))}${field('Clip length', 'clipSeconds', options(s.clipLengths, clipSeconds, (c) => `${c} seconds`))}</div>
            <p class="plan">${plural(years, 'year')}, ${plural(years * songsPerYear, 'song')}, about ${plural(minutes, 'minute')} of music</p>
            ${key({ cls: 'big', colour: '#1fc79a', attrs: 'data-act="start"' }, '<span>Start</span>')}
          </form>`
        : `<div class="lcd wide" data-part="settings"><h2>You're in</h2><p>Waiting for the host to start</p></div>`;
      return `
        <div class="shell">${mug}<div data-part="badge">${sticker(s.me, 'huge')}</div><h1 class="tape"><span>${esc(s.me.name)}</span></h1>
          <p class="here" data-part="here">${plural(s.players.length, 'player')} here${s.me.isHost ? ". You're the host" : ''}</p></div>
        <div class="well"><div class="rowk" data-part="photo">${selfieKey(s.me.photo)}${s.me.photo ? key({ cls: 'mid', colour: '#ff86c0', attrs: 'data-nophoto' }, '<span>Use my emoji</span>') : ''}${key({ cls: 'mid', colour: '#f4ede2', attrs: `data-sounds aria-pressed="${soundsOn()}"` }, `<span>Sounds ${soundsOn() ? 'on' : 'off'}</span>`)}</div></div>
        ${settings}`;
    },
    after(s, changed) {
      if (changed?.includes('badge')) slap();
    },
  },

  year: {
    key: (s) => `year:${s.year}`,
    html: (s) => `
      <div class="shell">${mug}<p class="here">Year ${s.yearNumber} of ${s.yearCount}</p>${odo(s.year - 1, 4, 'data-year')}<p class="here">Get ready</p></div>
      ${hostBar([['next', 'Skip intro']])}`,
    after(s, changed) {
      if (!changed) setTimeout(() => setOdo(app.querySelector('[data-year]'), s.year), 350);
    },
  },

  song: {
    key: (s) => `song:${s.year}`,
    html(s) {
      const song = s.song;
      const pad = ([k, r]) => key({ cls: 'rx hold', colour: r.colour, attrs: `data-react="${k}"` }, `<em>${r.emoji}</em><b>${r.name}</b>`);
      const pads = Object.entries(REACTIONS);
      const text = song.titleShown ? `<h1>${esc(song.title)}</h1><p>${esc(song.artist)}</p>` : `<h1>${song.status === 'loading' ? 'Loading' : 'Listen'}</h1><p>Name in a moment</p>`;
      const host = [['next', 'Next song']];
      if (song.status === 'playing') host.unshift([song.paused ? 'resume' : 'pause', song.paused ? 'Play' : 'Pause'], ['seek', 'Skip 15s']);
      return `
        ${top3(s)}
        <div class="disp" data-part="disp">${song.titleShown ? picture(song) : `<span class="glass q">${s.songNumber}</span>`}<div class="lcd"><p>Song ${s.songNumber} of ${s.songCount}${song.paused ? ', paused' : ''}</p>${text}</div></div>
        <div data-part="bulbs">${bulbs(song.clip)}</div>
        <div class="well pads"><div class="rw">${pads.slice(0, 2).map(pad).join('')}</div><div class="rw">${pads.slice(2).map(pad).join('')}</div></div>
        ${heldBefore ? '' : '<p class="tip">Hold a key to charge it up</p>'}
        ${hostBar(host)}`;
    },
    after(s, changed) {
      if (changed?.includes('disp') && s.song.titleShown) anim(app.querySelector('.disp .glass'), [{ filter: 'brightness(4)' }, { filter: 'none' }], { duration: 380, easing: 'ease-out' });
    },
  },

  vote: {
    key: (s) => `vote:${s.year}:${pickStepFor(s)}`,
    html(s) {
      const step = pickStepFor(s);
      const optionOf = (id) => s.voteOptions.find((o) => o.id === id);
      const st = PICK_STEPS[step];
      const slots = PICK_STEPS.map((p, i) => {
        const song = optionOf(s.myPicks[p.kind]);
        return `<button type="button" data-step="${i}" class="${song ? 'set' : ''}" ${i === step ? 'aria-current="step"' : ''} aria-label="${esc(p.title)}${song ? `: ${esc(song.title)}` : ''}">${song ? picture(song) : i + 1}</button>`;
      }).join('');
      const ask = `
        <div class="disp ask" data-part="ask"><div class="lcd"><h1>${st ? st.title : 'All locked in'}</h1><p>${st ? st.hint : 'Press one to change it'}. ${s.votedCount} of ${s.voterCount} done</p></div>
        <div class="slots">${slots}</div></div>`;
      const host = hostBar([['closeVote', 'Close voting']]);
      if (!st) {
        return `${top3(s)}${ask}<div class="well sum" data-part="keys">${PICK_STEPS.map((p, i) => {
          const song = optionOf(s.myPicks[p.kind]);
          return key({ cls: 'opt latched', colour: ['#ffd21c', '#ff86c0', '#1fc79a'][i], attrs: `data-step="${i}"` }, `${picture(song)}<span class="tx"><small>${p.title}</small><strong>${esc(song.title)}</strong></span>`);
        }).join('')}</div>${host}`;
      }
      return `${top3(s)}${ask}<div class="well ${s.voteOptions.length > 5 ? 'ten' : ''}" data-part="keys">${s.voteOptions
        .map((o, i) => key({ cls: 'opt', colour: keyColour(i + step), attrs: `data-pick="${esc(o.id)}"` }, `${picture(o)}<span class="n">${o.number}</span><span class="tx"><strong>${esc(o.title)}</strong><em class="who">${esc(o.artist)}${myReactions(o)}</em><em class="press">Press to lock it in</em></span>`))
        .join('')}</div>${host}`;
    },
    after(s, changed) {
      if (!changed) popped = null;
      markPicks();
    },
  },

  reveal: {
    key: (s) => `reveal:${s.year}`,
    html(s) {
      const r = s.myReveal;
      const over = r.step >= s.results.steps.length - 1;
      const pts = r.points;
      const res = (name, front, colour, x, good, label, verdict, plus) => {
        if (!x && !over) return key({ tag: 'div', cls: 'res', colour: '#f4ede2', attrs: `data-part="${name}"` }, `<span class="front"><b>?</b><span>${front}</span></span>`);
        return key({ tag: 'div', cls: `res ${good ? 'good' : ''}`, colour: good ? colour : '#5a4e48', attrs: `data-part="${name}"` },
          `${picture(x ?? {})}<span class="tx"><small>${label}</small><strong>${esc(x?.title ?? 'Nothing picked')}</strong><span>${x?.title ? esc(verdict(x)) : ''}</span></span>${pts ? `<span class="pl">+${plus}</span>` : ''}`);
      };
      const favourite = r.favourite;
      const lcd = pts
        ? `<h1>${pts.total ? 'Points this year' : 'No points this time'}</h1><p>${Object.entries(SCORE_NAMES).filter(([k]) => pts[k]).map(([, n]) => n.label).join(', ')}</p>`
        : over ? "<h1>That's the year</h1><p>You didn't pick anything</p>" : '<h1>Eyes on the TV</h1><p>Your keys flip over as it goes</p>';
      return `
        ${top3(s)}
        <div class="disp count"><div class="lcd" data-part="lcd">${lcd}</div>${odo(0, 2, 'data-total')}</div>
        <div class="well results">
          ${res('favourite', 'Your favourite', '#ffd21c', favourite, favourite && (favourite.isFavourite || favourite.others === 0), 'Your favourite', (x) => `${x.others === 0 ? 'Only you picked it.' : `${plural(x.others, 'other')} picked it too.`}${x.isFavourite ? ' The room favourite.' : ''}`, pts ? pts.crowd + pts.maverick : 0)}
          ${res('room', 'Your room prediction', '#ff86c0', r.room, r.room?.correct, 'You predicted', (x) => (x.correct ? 'You read the room.' : x.answer.length ? `The room went for ${x.answer.join(' and ')}.` : 'There was no room favourite.'), pts?.mind)}
          ${res('number1', 'Your number one', '#1fc79a', r.number1, r.number1?.correct, 'Your number one', (x) => (x.correct ? 'Right. Chart nerd.' : `It was ${x.answer}.`), pts?.chart)}
        </div>
        ${miniReactions()}
        ${hostBar(over ? [['continue', s.yearNumber < s.yearCount ? 'Next year' : 'Final scores', 'class="go"']] : [['skipReveal', 'Skip to the points']])}`;
    },
    /** Keys flip over as the TV reaches each beat. Good news lights the key and buzzes the phone. */
    after(s, changed) {
      const now = new Set([...app.querySelectorAll('.res')].filter((el) => !el.querySelector('.front')).map((el) => el.dataset.part));
      const fresh = changed ? [...now].filter((name) => !flipped.has(name)) : [];
      flipped = now;
      fresh.forEach((name, i) => {
        const el = app.querySelector(`[data-part="${name}"]`);
        const good = el.classList.contains('good');
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // on short phones it can be off the screen
        anim(el.querySelector('.cap'), [{ transform: 'rotateX(-95deg)' }, { transform: 'none' }], { duration: 560, delay: i * 180, fill: 'backwards' });
        if (good) anim(el, [{ filter: 'brightness(1.9)' }, { filter: 'none' }], { duration: 800, delay: i * 180, easing: 'ease-out' });
        setTimeout(() => {
          play('flip');
          play(good ? 'win' : 'miss');
          buzz(good ? 80 : 20);
        }, i * 180);
      });
      const total = app.querySelector('[data-total]');
      const points = s.myReveal.points?.total;
      if (points == null) return;
      setTimeout(() => setOdo(total, points), 60);
      if (changed?.includes('lcd')) {
        squint();
        anim(total, [{ transform: 'scale(1.35) rotate(-4deg)' }, { transform: 'none' }], { duration: 700 });
        buzz([40, 60, 40]);
      }
    },
  },

  final: {
    key: () => 'final',
    html(s) {
      const mine = s.final.board.find((e) => e.id === s.me.id);
      const awards = Object.keys(SCORE_NAMES).filter((k) => s.final.awards[k].includes(s.me.id));
      return `
        <div class="shell">${mug}${sticker(s.me, 'huge')}<h1 class="tape"><span>${mine ? `Number ${mine.rank} of ${s.final.board.length}` : 'Final scores'}</span></h1>${odo(0, Math.max(2, String(mine?.total ?? 0).length), 'data-total')}</div>
        ${awards.length ? `<div class="well">${awards.map((k) => key({ tag: 'div', cls: 'award', colour: keyColour(Object.keys(SCORE_NAMES).indexOf(k)) }, `<span class="tx"><strong>${SCORE_NAMES[k].award}</strong><span>${SCORE_NAMES[k].blurb}</span></span>`)).join('')}</div>` : ''}
        <div class="lcd wide"><p>${Object.entries(SCORE_NAMES).map(([k, n]) => `${n.label} ${mine?.[k] ?? 0}`).join(', ')}</p><p>Full leaderboard on the TV</p></div>
        ${hostBar([['restart', 'Back to the lobby', 'class="go"']])}`;
    },
    after(s, changed) {
      const mine = s.final.board.find((e) => e.id === s.me.id);
      if (!changed) setTimeout(() => setOdo(app.querySelector('[data-total]'), mine?.total ?? 0), 400);
    },
  },
};

let flipped = new Set(); // result keys already turned over

/** What you tapped while a song played, to help you remember it when picking. */
function myReactions(o) {
  const used = Object.keys(REACTIONS).filter((k) => o.myReactions[k]).sort((a, b) => o.myReactions[b] - o.myReactions[a]);
  return used.length ? ` <span class="yours" aria-label="You reacted">${used.slice(0, 3).map((k) => REACTIONS[k].emoji).join('')}</span>` : '';
}

// ---- drawing --------------------------------------------------------------------------------

// Don't redraw under the host's fingers while a dropdown is open.
let pending = null;
function render(s) {
  const focused = document.activeElement;
  if (state && s.phase === state.phase && focused?.tagName === 'SELECT' && app.contains(focused)) {
    pending = s;
    return;
  }
  state = s;
  pending = null;
  if (s.phase === 'vote') Object.assign(s.myPicks, sending);
  else sending = {};
  if (s.phase !== 'vote') pickYear = null; // so replaying a year starts again from the first pick
  const screen = screens[s.phase];
  app.style.setProperty('--mine', s.me.colour);
  app.className = `plastic ${s.phase}`;
  const changed = draw(app, screen.key(s), screen.html(s));
  if (!changed) {
    scrollTo(0, 0);
    // The keys rise out of the well one after another.
    app.querySelectorAll('.well .key .cap').forEach((c, i) => anim(c, [{ transform: 'translateY(2.6rem)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 460, delay: 40 + i * 38, fill: 'backwards' }));
  }
  screen.after?.(s, changed);
}
document.addEventListener('focusout', () => setTimeout(() => pending && render(pending)));

// ---- picking --------------------------------------------------------------------------------
// The phone asks for the three picks one at a time. The step lives on the phone only: the server
// just stores picks. Step 3 is the summary once all three are made. The first press on a song pops
// its key up and the second locks it in.

let pickStep = 0;
let pickYear = null;
let popped = null;
let locking = false;
let sending = {}; // picks on their way to the server, kept over any update that left before they arrived

function firstMissing(picks) {
  const i = PICK_STEPS.findIndex((p) => !picks[p.kind]);
  return i < 0 ? PICK_STEPS.length : i;
}

function pickStepFor(s) {
  if (pickYear !== s.year) {
    pickYear = s.year;
    pickStep = firstMissing(s.myPicks);
    locking = false;
  }
  if (pickStep === PICK_STEPS.length) pickStep = firstMissing(s.myPicks); // a pick that never got through
  return pickStep;
}

/** Which keys stand up or sit locked. Set on the live keys, so they move instead of redrawing. */
function markPicks() {
  const picked = state.myPicks[PICK_STEPS[pickStep]?.kind];
  for (const b of app.querySelectorAll('[data-pick]')) {
    b.classList.toggle('up', b.dataset.pick === popped);
    b.classList.toggle('latched', !popped && b.dataset.pick === picked);
    b.setAttribute('aria-pressed', !popped && b.dataset.pick === picked);
  }
}

function pressSong(id) {
  if (locking) return;
  if (popped !== id) {
    popped = id;
    buzz(12);
    play('pop');
    return markPicks();
  }
  popped = null;
  locking = true;
  const { kind } = PICK_STEPS[pickStep];
  const step = pickStep;
  state.myPicks[kind] = id;
  buzz([30, 30, 60]);
  play('thud');
  squint();
  render(state); // drops the song into its slot at the top
  anim(app.querySelector(`.slots button:nth-child(${step + 1})`), [{ transform: 'scale(1.5) translateY(1.4rem)' }, { transform: 'none' }], { duration: 500 });
  sending[kind] = id;
  act('vote', { kind, songId: id }).then((sent) => {
    if (sending[kind] !== id) return;
    delete sending[kind];
    if (sent || state.phase !== 'vote') return;
    state.myPicks[kind] = null;
    pickStep = step;
    render(state);
  });
  setTimeout(() => {
    locking = false;
    if (state.phase !== 'vote') return;
    pickStep = firstMissing(state.myPicks);
    render(state);
  }, REDUCED ? 250 : 650);
}

app.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !state) return;
  const d = b.dataset;
  if (d.act) {
    play('click');
    act(d.act);
  } else if ('nophoto' in d) act('photo', { photo: null });
  else if ('sounds' in d) {
    toggleSounds();
    play('click');
    render(state);
  } else if (d.pick) pressSong(d.pick);
  else if (d.step && !locking) {
    pickStep = Number(d.step);
    play('click');
    render(state);
  } else if (d.react && !b.classList.contains('hold')) {
    buzz(14);
    squint();
    act('react', { type: d.react });
  } else if (d.react && e.detail === 0) fire(b, 1); // a keyboard or screen reader press
});

app.addEventListener('change', (e) => {
  const form = e.target.closest('#settings');
  if (form) act('settings', Object.fromEntries(new FormData(form)));
});

// ---- holding a reaction key -----------------------------------------------------------------
// A tap sends the reaction. Holding swells the key and lights it up, through three sizes over a
// second, and letting go sends a bigger one to the TV. No sounds here, the music is playing.

const HELD = 'partygame-held';
let heldBefore = localStorage.getItem(HELD) === 'yes';
let hold = null; // { key, id, from, level }

function charge() {
  if (!hold) return;
  if (!hold.key.isConnected) return (hold = null); // the song ended under their thumb
  const ch = Math.min(1, (performance.now() - hold.from) / 1000);
  const level = ch === 1 ? 3 : ch > 0.45 ? 2 : 1;
  if (level !== hold.level) buzz(level * 12);
  hold.level = level;
  hold.key.classList.toggle('full', level === 3);
  hold.key.style.setProperty('--ch', ch * 0.9);
  hold.key.style.flexGrow = 1.12 + ch * 1.1;
  hold.key.parentElement.style.flexGrow = 1.08 + ch * 0.9;
  requestAnimationFrame(charge);
}

function letGo() {
  const { key: b, level } = hold;
  hold = null;
  b.classList.remove('down', 'full');
  b.style.setProperty('--ch', 0);
  b.style.flexGrow = b.parentElement.style.flexGrow = '';
  if (!b.isConnected) return;
  if (level > 1 && !heldBefore) {
    heldBefore = true;
    localStorage.setItem(HELD, 'yes');
    app.querySelector('.tip')?.remove();
  }
  fire(b, level);
}

function fire(b, level) {
  act('react', { type: b.dataset.react, level });
  buzz([14, 30, 60][level - 1]);
  squint();
  if (REDUCED) return;
  const box = b.getBoundingClientRect();
  const el = document.createElement('span');
  el.className = 'shot';
  el.textContent = REACTIONS[b.dataset.react].emoji;
  el.style.left = `${box.left + box.width / 2}px`;
  el.style.top = `${box.top + box.height / 2}px`;
  document.body.append(el);
  el.animate([{ transform: `translate(-50%, -50%) scale(${0.8 + level * 0.25})` }, { transform: `translate(-50%, -${box.top + box.height + 100}px) scale(${level * 0.8}) rotate(${Math.random() * 60 - 30}deg)` }], { duration: 460, easing: 'cubic-bezier(.5,0,.9,.6)' }).onfinish = () => el.remove();
}

app.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.hold');
  if (!b || hold || e.button > 0) return;
  hold = { key: b, id: e.pointerId, from: performance.now(), level: 1 };
  b.classList.add('down');
  buzz(8);
  charge();
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => hold?.id === e.pointerId && letGo());
app.addEventListener('contextmenu', (e) => e.target.closest('.hold') && e.preventDefault());

// ---- connect --------------------------------------------------------------------------------

const replaced = new Set(); // connections to close once a newer one is up

function connect() {
  if (events) replaced.add(events);
  const source = new EventSource(`/events?player=${encodeURIComponent(me.id)}&token=${encodeURIComponent(me.token)}`);
  events = source;
  // The old connection stays until the new one is up, so the server never thinks we left.
  source.addEventListener('open', () => {
    for (const old of replaced) if (old !== source) old.close();
    replaced.clear();
  });
  source.addEventListener('state', (e) => source === events && render(JSON.parse(e.data)));
  source.addEventListener('invalid', () => {
    source.close();
    if (source !== events) return;
    // The server restarted or forgot us: join again.
    localStorage.removeItem(STORE);
    events = null;
    me = null;
    state = null;
    app.drawn = null;
    renderJoin();
  });
}

// A locked phone loses its connection, sometimes without noticing. Get a fresh one on unlocking.
document.addEventListener('visibilitychange', () => !document.hidden && me && connect());
setInterval(() => me && events?.readyState === EventSource.CLOSED && connect(), 3000);

if (me) connect();
else renderJoin();
