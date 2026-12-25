// The TV screen: shows the game and plays the music through the YouTube player.
import { REACTIONS, SCORE_NAMES, esc, post, playerById, key, keyColour, sticker, picture, odo, setOdo, bulbs, draw, anim } from './common.js';

const stage = document.getElementById('stage');
let state = null;

// ---- YouTube --------------------------------------------------------------------------------

let yt = null;
let ytReady = false;
let loadedSongId = null; // song the player is currently on
let reportedSongId = null; // song we've told the server is playing
let lastSeek = 0;

// YouTube error codes, from the IFrame API docs.
const YT_ERRORS = {
  2: 'bad video id',
  5: 'HTML5 player error',
  100: 'video removed or private',
  101: 'owner blocks embedding',
  150: 'owner blocks embedding',
  153: 'player configuration error (missing referrer)',
};

function createPlayer() {
  yt = new YT.Player('yt', {
    width: '100%',
    height: '100%',
    playerVars: { controls: 0, disablekb: 1, rel: 0, playsinline: 1, iv_load_policy: 3, fs: 0, origin: location.origin },
    events: {
      onReady: () => {
        ytReady = true;
        hideProblem();
        if (state) syncVideo(state);
      },
      onStateChange: (e) => {
        if (e.data === YT.PlayerState.PLAYING && loadedSongId && reportedSongId !== loadedSongId) {
          reportedSongId = loadedSongId;
          post('/api/tv/playing', { songId: loadedSongId });
        }
        // A song shorter than the clip: move on instead of sitting in silence.
        if (e.data === YT.PlayerState.ENDED && state?.song?.status === 'playing') post('/api/tv/next');
      },
      onError: (e) => {
        if (loadedSongId) post('/api/tv/videoError', { songId: loadedSongId, code: e.data, reason: YT_ERRORS[e.data] ?? 'unknown' });
      },
    },
  });
}

// Load YouTube's script from here rather than a <script> tag in the HTML. With a tag, YouTube's
// script could finish first and call onYouTubeIframeAPIReady before this file had defined it,
// leaving a black box where the video should be.
function loadYouTube() {
  if (window.YT?.Player) return createPlayer();
  window.onYouTubeIframeAPIReady = createPlayer;
  const script = document.createElement('script');
  script.src = 'https://www.youtube.com/iframe_api';
  script.onerror = () => showProblem("Couldn't load the YouTube player. Check the laptop is online and nothing is blocking youtube.com, like an ad blocker.");
  document.head.append(script);
  setTimeout(() => {
    if (!ytReady) showProblem("The YouTube player still hasn't loaded. Songs will show as title cards until it does.");
  }, 10000);
}

const problem = document.getElementById('problem');
function showProblem(message) {
  problem.textContent = message;
  problem.hidden = false;
}
function hideProblem() {
  problem.hidden = true;
}

loadYouTube();

/** What the player should be doing: the current song, or the room favourite under the reveal. */
function wantedVideo(s) {
  if (s.phase === 'song') return s.song?.videoId ? s.song : null;
  if (s.phase === 'reveal' && s.replay) {
    return { id: `replay:${s.replay.songId}`, videoId: s.replay.videoId, startSeconds: s.replay.startSeconds, status: 'playing', paused: false, seek: { n: 0 }, replay: true };
  }
  return null;
}

// The replay fades in rather than blasting straight in over the reveal.
let fadeTimer;
function fadeIn() {
  clearInterval(fadeTimer);
  let v = 0;
  yt.setVolume(0);
  fadeTimer = setInterval(() => {
    v = Math.min(100, v + 5);
    yt.setVolume(v);
    if (v === 100) clearInterval(fadeTimer);
  }, 100);
}

function syncVideo(s) {
  const wanted = wantedVideo(s);
  document.body.dataset.video = wanted ? 'on' : 'off';
  if (!ytReady) return;
  if (!wanted) {
    if (loadedSongId) {
      clearInterval(fadeTimer);
      yt.stopVideo();
      loadedSongId = null;
    }
    return;
  }
  if (loadedSongId !== wanted.id) {
    loadedSongId = wanted.id;
    lastSeek = wanted.seek.n;
    yt.loadVideoById({ videoId: wanted.videoId, startSeconds: wanted.startSeconds });
    if (wanted.replay) fadeIn();
    else {
      clearInterval(fadeTimer);
      yt.setVolume(100);
    }
    return;
  }
  const playerState = yt.getPlayerState();
  if (wanted.paused && playerState === YT.PlayerState.PLAYING) yt.pauseVideo();
  if (!wanted.paused && wanted.status === 'playing' && playerState === YT.PlayerState.PAUSED) yt.playVideo();
  if (wanted.seek.n > lastSeek) {
    lastSeek = wanted.seek.n;
    yt.seekTo(yt.getCurrentTime() + wanted.seek.by, true);
  }
}

// ---- screens --------------------------------------------------------------------------------
// The TV is a bigger version of the phones' toy. Each screen has a key, and its [data-part]
// elements are the bits that change while it's up. draw() in common.js replaces only those.

const block = (cls, colour, inner, style = '', attrs = '') => key({ tag: 'div', cls, colour, style, attrs }, inner);
const header = (s, text, note = '', cls = '') => `<header class="hd ${cls}"><div class="lcd"><h1>${text}</h1>${note ? `<p>${note}</p>` : ''}</div>${s.year ? odo(s.year, 4) : ''}</header>`;
/** What to say when only the host can move the game on and their phone is asleep or gone. */
function hostAway(s) {
  const host = s.players.find((p) => p.isHost);
  return host && !host.connected ? `Waiting for ${esc(host.name)}, the host. Enter on the laptop carries on` : '';
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const screens = {
  lobby: {
    key: () => 'lobby',
    html(s) {
      const { from, to, songsPerYear, clipSeconds } = s.settings;
      const span = from === to ? `${from}` : `Every year from ${from} to ${to}`;
      const tag = (p) => (p.isHost ? '<small>Host</small>' : p.isBot ? '<small>Bot</small>' : '');
      return `
        <div class="lobby">
          <div class="well scan"><img class="qr" src="/qr.svg" alt="QR code for ${esc(s.joinUrl)}"><div class="lcd"><h1>Scan to join</h1><p>${esc(s.joinUrl.replace(/^http:\/\//, '').replace(/\/$/, ''))}</p></div></div>
          <div class="roster">
            <div data-part="players">${s.players.length ? `<ul class="crew ${s.players.length > 9 ? 'many' : ''}">${s.players.map((p) => `<li class="${p.connected ? '' : 'away'}" data-player="${esc(p.id)}">${sticker(p)}<span>${esc(p.name)}${tag(p)}</span></li>`).join('')}</ul>` : '<p class="nobody">Nobody here yet</p>'}</div>
            <div class="lcd" data-part="plan"><h2>${span}</h2><p>Top ${songsPerYear} each year, ${clipSeconds} second clips. ${hostAway(s) || 'The host starts from their phone'}</p></div>
          </div>
        </div>`;
    },
    /** New players get slapped on like stickers. */
    after(s, changed) {
      for (const p of s.players) {
        if (seenPlayers.has(p.id)) continue;
        seenPlayers.add(p.id);
        if (changed) anim(stage.querySelector(`[data-player="${p.id}"] .sticker`), [{ transform: 'scale(2.4) rotate(20deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600 });
      }
    },
  },

  year: {
    key: (s) => `year:${s.year}`,
    html: (s) => `<div class="year-intro"><p>Year ${s.yearNumber} of ${s.yearCount}</p>${odo(s.year - 1, 4, 'data-year')}</div>`,
    after(s, changed) {
      if (!changed) setTimeout(() => setOdo(stage.querySelector('[data-year]'), s.year), 500);
    },
  },

  song: {
    key: (s) => `song:${s.year}`,
    html(s) {
      const song = s.song;
      const card = song.status === 'card';
      const text = song.titleShown || card
        ? `<h1 style="--len:${[...song.title].length}">${esc(song.title)}</h1><p>${esc(song.artist)}</p>`
        : `<h1>${song.status === 'loading' ? 'Loading' : 'Name in a moment'}</h1><p>Listen</p>`;
      return `
        <div class="song">
          <div class="l">
            <div class="screen" data-part="screen">${card ? '<span class="note">♪</span><p>No video for this one. Vote on it from memory.</p>' : ''}</div>
            <div data-part="bulbs">${bulbs(song.clip)}</div>
            <div class="lcd" data-part="title">${text}</div>
          </div>
          <div class="r">
            <div class="yr"><span data-part="number">${song.paused ? 'Paused' : `Song ${s.songNumber}<br>of ${s.songCount}`}</span>${odo(s.year, 4)}</div>
            <div class="well">${Object.entries(REACTIONS).map(([k, r]) => block('tally', r.colour, `<span>${r.emoji}</span><b data-count="${k}">0</b>`, '', `data-tally="${k}"`)).join('')}</div>
          </div>
        </div>`;
    },
    after(s) {
      setCounts(s.song.reactions);
    },
  },

  vote: {
    key: (s) => `vote:${s.year}`,
    html(s) {
      const here = s.players.filter((p) => p.voting);
      const done = here.filter((p) => p.voted).length;
      const status = (p) => (p.voted ? 'Done' : !p.connected ? 'Away' : p.picked ? `${p.picked} of 3` : 'Thinking');
      return `
        <div class="vote">
          <div data-part="head">${header(s, 'Lock in your picks', hostAway(s) || `${done} of ${here.length} done`)}</div>
          <div class="well wall ${s.voteSongs.length > 5 ? 'many' : ''}">${s.voteSongs.map((x, i) => block('', keyColour(i), `${picture(x)}<span class="tl"><b>${x.number}</b><span>${esc(x.title)}<small>${esc(x.artist)}</small></span></span>`)).join('')}</div>
          <ul class="crew ${here.length > 6 ? 'many' : ''}" data-part="crew">${here.map((p) => `<li class="${p.voted ? 'ok' : ''} ${p.connected ? '' : 'away'}">${sticker(p)}<span>${esc(p.name)}<small>${status(p)}</small></span></li>`).join('')}</ul>
        </div>`;
    },
  },

  /**
   * The reveal in two acts, drawn from the server's current beat. In act one the songs stand up as
   * blocks, as tall as their votes, with the room favourite last. Act two shows the real chart and
   * then the points. Only what arrives on this beat gets the "enter" animation.
   */
  reveal: {
    key: (s) => `reveal:${s.year}:${s.results.step}`,
    html(s) {
      const cur = s.results.steps[s.results.step];
      if (cur.type === 'chart' || cur.type === 'points') return chartScreen(s, cur);
      return votesScreen(s, cur);
    },
  },

  final: {
    key: () => 'final',
    html(s) {
      const f = s.final;
      // Names for one or two winners. A bigger tie only has room for faces.
      const names = (ids) => {
        if (ids.length > 2) return `<span class="tied">${stickers(s, ids)}</span><small>${ids.length} players tied</small>`;
        return ids.map((id) => playerById(s, id)).filter(Boolean).map((p) => `<span class="one">${sticker(p)}${esc(p.name)}</span>`).join('') || '<span class="one">Nobody</span>';
      };
      const kinds = Object.entries(SCORE_NAMES);
      const rows = f.board
        .map((e) => {
          const p = playerById(s, e.id);
          return p ? `<li class="line"><b>${e.rank}</b>${sticker(p)}<span class="nm">${esc(p.name)}</span>${kinds.map(([k]) => `<span class="sub">${e[k]}</span>`).join('')}${odo(e.total)}</li>` : '';
        })
        .join('');
      return `
        <div class="final">
          <div class="well awards">${kinds.map(([k, n], i) => block('enter', keyColour(i), `<span class="aw"><strong>${n.award}</strong><small>${n.blurb}</small>${names(f.awards[k])}</span>`, `--delay:${i * 180}ms`)).join('')}</div>
          <div class="well board" style="--rows:${f.board.length}"><div class="line head"><b></b><span></span><span class="nm">Final scores</span>${kinds.map(([, n]) => `<span class="sub">${n.label}</span>`).join('')}<span class="sub">Total</span></div><ol>${rows}</ol></div>
        </div>`;
    },
  },
};

const seenPlayers = new Set();
const stickers = (s, ids) => ids.map((id) => playerById(s, id)).filter(Boolean).map((p) => sticker(p)).join('');

/** Act one: every song has a slot, and its block stands up when the TV reaches its beat. */
function votesScreen(s, cur) {
  const r = s.results;
  const at = r.step;
  const order = r.steps.flatMap((t, i) => (t.songIds ?? []).map((id) => ({ id, i })));
  // With no votes at all there are no song beats, so the slots stay empty.
  const byId = new Map(r.songs.map((x) => [x.id, x]));
  const most = Math.max(1, ...r.songs.map((x) => x.pickers.length));
  const total = r.songs.reduce((n, x) => n + x.pickers.length, 0);
  const columns = order.map(({ id, i }, n) => {
    const x = byId.get(id);
    const win = x.favourite ? 'win' : '';
    if (i > at) return `<div class="slot ${win}"></div>`;
    const votes = x.pickers.length;
    const height = votes ? 28 + (22 * (votes - 1)) / Math.max(1, most - 1) : 17;
    return block(`col ${win} ${i === at ? 'enter' : ''}`, keyColour(n), `${votes ? picture(x) : ''}${votes ? `<span class="fc">${stickers(s, x.pickers)}</span>` : ''}<span class="tt">${esc(x.title)}</span><span class="vt">${votes ? plural(votes, 'vote') : 'No votes'}</span>`, `--h:${height}rem;--delay:${i === at ? order.slice(0, n).filter((o) => o.i === i).length * 140 : 0}ms`);
  }).join('');
  const favourites = r.steps.find((t) => t.type === 'favourite')?.songIds ?? [];
  const shown = at >= r.steps.findIndex((t) => t.type === 'favourite') && favourites.length;
  const text = {
    intro: ['The room has voted', total ? `${plural(total, 'vote')} ${total === 1 ? 'is' : 'are'} in` : 'Nobody picked a favourite'],
    callout: [esc(cur.text ?? '')],
    tease: ["But the year's biggest song was...", 'By charts, YouTube views and streams'],
  }[cur.type] ?? (shown
    ? [favourites.length > 1 ? 'A tie for the room favourite' : 'The room favourite', favourites.length > 2 ? `${favourites.length} songs got ${plural(most, 'vote')} each` : favourites.map((id) => esc(byId.get(id).title)).join(' and ')]
    : ["The room's verdict", favourites.length ? 'The favourite is still to come' : 'No room favourite this year']);
  return `<div class="verdict">${header(s, text[0], text[1], ['intro', 'callout', 'tease'].includes(cur.type) ? 'pop' : '')}<div class="well cols ${order.length > 6 ? 'many' : ''}">${columns}</div></div>`;
}

/** Act two: the real chart, number one landing last, then the year's points beside it. */
function chartScreen(s, cur) {
  const r = s.results;
  const n = r.songs.length;
  const enter = cur.type === 'chart' ? 'enter' : '';
  const rows = r.songs
    .map((x, i) => {
      const delay = x.numberOne ? (n - 1) * 220 + 700 : (n - x.rank) * 220;
      const guessed = x.numberOne ? `<small class="guessed">${x.guessers.length ? `Called it ${stickers(s, x.guessers)}` : 'Nobody called it'}</small>` : '';
      return block(`row ${x.numberOne ? 'one' : ''} ${enter}`, x.numberOne ? '#ffd21c' : keyColour(i + 1), `<b>${x.rank}</b>${x.numberOne ? picture(x) : ''}<span class="tt"><span class="ti">${esc(x.title)}</span><small>${esc(x.artist)}${x.numberOne && x.favourite ? '. The room favourite too' : ''}</small>${guessed}</span>${x.favourite && !x.numberOne ? '<span class="fav">Room favourite</span>' : ''}${x.score != null ? `<span class="sc" title="Score out of 100">${x.score}</span>` : ''}`, `--delay:${delay}ms`);
    })
    .join('');
  const scored = s.players.filter((p) => r.points[p.id]).sort((a, b) => r.points[b.id].total - r.points[a.id].total);
  const points = cur.type === 'points'
    ? `<div class="well points" style="--rows:${Math.max(5, scored.length)}"><h2>Points this year</h2><ul>${scored
        .map((p, i) => {
          const pt = r.points[p.id];
          const from = Object.entries(SCORE_NAMES).filter(([k]) => pt[k]).map(([k, nm]) => `${nm.label} ${pt[k]}`).join(', ');
          return `<li class="line enter" style="--delay:${i * 150}ms">${sticker(p)}<span class="nm">${esc(p.name)}<small>${from}</small></span>${odo(pt.total)}</li>`;
        })
        .join('') || '<li class="line">Nobody picked anything</li>'}</ul></div>`
    : '';
  const note = cur.type === 'chart' ? 'Scored out of 100' : hostAway(s) || `The host ${s.yearNumber < s.yearCount ? 'starts the next year' : 'shows the final scores'} from their phone`;
  return `<div class="chart"><div data-part="head">${header(s, "The year's biggest songs", note)}</div><div class="split"><div class="well rows" style="--songs:${n}">${rows}</div>${points}</div></div>`;
}

function render(s) {
  state = s;
  document.body.dataset.phase = s.phase;
  const screen = screens[s.phase];
  const changed = draw(stage, screen.key(s), screen.html(s));
  screen.after?.(s, changed);
  syncVideo(s);
}

// ---- reactions ------------------------------------------------------------------------------

function setCounts(counts = {}) {
  for (const [k, n] of Object.entries(counts)) {
    const el = stage.querySelector(`[data-count="${k}"]`);
    if (el) el.textContent = n;
  }
}

/** The reaction's key goes down on the TV and its emoji floats up, bigger if they held it. */
const floats = document.getElementById('floats');
function showReaction({ type, level = 1, counts }) {
  setCounts(counts);
  anim(stage.querySelector(`[data-tally="${type}"] .cap`), [{ transform: 'translateY(1.5rem)', filter: 'brightness(1.35)' }, { transform: 'none', filter: 'none' }], { duration: 480 });
  const el = document.createElement('span');
  el.className = 'float';
  el.textContent = REACTIONS[type].emoji;
  el.style.left = `${6 + Math.random() * 84}%`;
  el.style.fontSize = `${[4.5, 8, 13][level - 1]}rem`;
  floats.append(el);
  setTimeout(() => el.remove(), 2600);
}

// ---- keyboard shortcuts for when the host's phone isn't handy -------------------------------

document.addEventListener('keydown', (e) => {
  if (!state) return;
  const act = (a) => post(`/api/tv/${a}`).catch(() => {});
  if (e.key === ' ') act(state.song?.paused ? 'resume' : 'pause');
  else if (e.key === 'ArrowRight') act('seek');
  else if (e.key === 'n') act('next');
  else if (e.key === 'Enter') act({ lobby: 'start', vote: 'closeVote', reveal: 'continue', final: 'restart' }[state.phase] ?? 'next');
  else return;
  e.preventDefault();
});

// ---- connect --------------------------------------------------------------------------------

document.getElementById('start-btn').addEventListener('click', () => {
  document.getElementById('start').remove();
  const events = new EventSource('/events?tv=1');
  events.addEventListener('state', (e) => render(JSON.parse(e.data)));
  events.addEventListener('reaction', (e) => showReaction(JSON.parse(e.data)));
});
