// The TV screen: shows the game and plays the music through the YouTube player.
import { REACTION_EMOJI, SCORE_NAMES, esc, post, avatar, playerById, clipBar, runClipBars } from './common.js';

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

function playerRow(p, extra = '') {
  return `<li class="player ${p.connected ? '' : 'away'}">${avatar(p)}<span class="name">${esc(p.name)}</span>${extra}</li>`;
}

const screens = {
  lobby(s) {
    const { from, to, songsPerYear, clipSeconds } = s.settings;
    const span = from === to ? `${from}` : `Every year from ${from} to ${to}`;
    return `
      <div class="lobby">
        <div class="join">
          <h1 class="label">Scan to join</h1>
          <img class="qr" src="/qr.svg" alt="QR code for ${esc(s.joinUrl)}">
          <p class="url">${esc(s.joinUrl.replace(/^http:\/\//, '').replace(/\/$/, ''))}</p>
        </div>
        <div class="roster">
          <h2 class="label">Players</h2>
          ${s.players.length ? `<ul class="players">${s.players.map((p) => playerRow(p, p.isHost ? '<span class="tag">Host</span>' : p.isBot ? '<span class="tag">Bot</span>' : '')).join('')}</ul>` : '<p class="muted big">Nobody yet</p>'}
          <p class="plan">${span}, top ${songsPerYear} songs each, ${clipSeconds} second clips</p>
          <p class="muted">The host starts the game from their phone</p>
        </div>
      </div>`;
  },

  year(s) {
    return `
      <div class="year-intro">
        <p class="label">Year ${s.yearNumber} of ${s.yearCount}</p>
        <h1 class="year-big">${s.year}</h1>
      </div>`;
  },

  song(s) {
    const song = s.song;
    const title = song.titleShown
      ? `<h1 class="song-title">${esc(song.title)}</h1><p class="song-artist">${esc(song.artist)}</p>`
      : `<h1 class="song-title muted">Name in a moment</h1><p class="song-artist">&nbsp;</p>`;
    const tally = Object.entries(REACTION_EMOJI)
      .map(([k, e]) => `<li><span class="emoji">${e}</span><span class="count" data-reaction="${k}">${song.reactions?.[k] ?? 0}</span></li>`)
      .join('');
    if (song.status === 'card') {
      return `
        <div class="card-song">
          <p class="label">${s.year} &middot; Song ${s.songNumber} of ${s.songCount}</p>
          <h1 class="song-title">${esc(song.title)}</h1>
          <p class="song-artist">${esc(song.artist)}</p>
          <p class="muted">No video for this one. Vote on it from memory.</p>
          <ul class="tally">${tally}</ul>
        </div>`;
    }
    return `
      <div class="side">
        <p class="year-small">${s.year}</p>
        <p class="label">Song ${s.songNumber} of ${s.songCount}</p>
        <div class="title-block">${title}</div>
        ${clipBar(song.clip)}
        ${song.paused ? '<p class="paused">Paused</p>' : song.status === 'loading' ? '<p class="muted">Loading</p>' : ''}
        <ul class="tally">${tally}</ul>
      </div>`;
  },

  vote(s) {
    const here = s.players.filter((p) => p.connected);
    const done = here.filter((p) => p.voted).length;
    const status = (p) => (p.voted ? 'Done' : p.picked ? `${p.picked} of 3` : 'Thinking');
    return `
      <div class="vote">
        <p class="label">${s.year}</p>
        <h1 class="headline">Make your picks on your phone</h1>
        <p class="secondary">Your favourite, what the room will pick, and the year's biggest song</p>
        <ul class="voters">${here
          .map(
            (p) => `
            <li class="voter ${p.voted ? 'done' : ''}">
              ${avatar(p)}
              <span class="who"><span class="name">${esc(p.name)}</span><span class="status">${status(p)}</span></span>
            </li>`,
          )
          .join('')}</ul>
        <p class="muted">${done} of ${here.length} done</p>
      </div>`;
  },

  /**
   * The reveal in two acts, drawn from the server's current beat. Act one counts up the room's
   * votes to the favourite, act two shows the real chart and then the points. Only the parts that
   * arrive on this beat get the "enter" animation, so earlier parts don't replay.
   */
  reveal(s) {
    const r = s.results;
    const at = r.step;
    const cur = r.steps[at];
    const done = r.steps.slice(0, at + 1);
    const byId = new Map(r.songs.map((x) => [x.id, x]));
    const faces = (ids, size = 'small') => ids.map((id) => playerById(s, id)).filter(Boolean).map((p) => avatar(p, size)).join('');
    const votes = (n) => (n === 1 ? '1 vote' : `${n} votes`);
    const totalVotes = r.songs.reduce((n, x) => n + x.pickers.length, 0);

    if (cur.type === 'intro') {
      return `
        <div class="reveal-intro">
          <p class="label">${s.year}</p>
          <h1 class="headline-xl enter">The room has voted</h1>
          <p class="secondary enter" style="--d: 400ms">${totalVotes ? `${votes(totalVotes)} are in` : 'Nobody picked a favourite'}</p>
        </div>`;
    }

    if (cur.type === 'tease') {
      return `
        <div class="reveal-intro">
          <p class="label">${s.year} &middot; Charts, YouTube views and streams</p>
          <h1 class="headline-xl enter">But the year's biggest song was<span class="dots-wait"><i>.</i><i>.</i><i>.</i></span></h1>
        </div>`;
    }

    if (cur.type === 'chart' || cur.type === 'points') {
      const entering = cur.type === 'chart';
      const n = r.songs.length;
      const rows = r.songs
        .map((x) => {
          // Rows drop in from the bottom of the chart up, with the number one last.
          const delay = x.numberOne ? (n - 1) * 220 + 700 : (n - x.rank) * 220;
          return `
          <li class="result ${x.numberOne ? 'number-one' : ''} ${x.favourite ? 'favourite' : ''} ${entering ? 'enter' : ''}" style="--d: ${delay}ms">
            <span class="rank">${x.rank}</span>
            <span class="what"><span class="t">${esc(x.title)}</span><span class="a">${esc(x.artist)}</span></span>
            ${x.score != null ? `<span class="score" title="Score out of 100">${x.score}</span>` : ''}
            <span class="pickers">${x.favourite ? '<span class="badge">Room favourite</span>' : ''}${faces(x.pickers)}</span>
            ${x.numberOne ? `<span class="guessed">${x.guessers.length ? `Called it: ${faces(x.guessers)}` : 'Nobody called it'}</span>` : ''}
          </li>`;
        })
        .join('');
      const pointsPanel =
        cur.type === 'points'
          ? `<div class="round-points">
              <h2 class="label">Points this year</h2>
              <ul class="players">${s.players
                .filter((p) => r.points[p.id])
                .sort((a, b) => r.points[b.id].total - r.points[a.id].total)
                .map((p, i) => {
                  const pt = r.points[p.id];
                  const chips = Object.entries(SCORE_NAMES).filter(([k]) => pt[k]).map(([k, nm]) => `<span class="chip">${nm.label} +${pt[k]}</span>`).join('');
                  return `<li class="player enter" style="--d: ${i * 150}ms">${avatar(p, 'small')}<span class="who"><span class="name">${esc(p.name)}</span><span class="chips">${chips}</span></span><span class="plus">+${pt.total}</span></li>`;
                })
                .join('') || '<li class="muted">Nobody picked anything</li>'}</ul>
              <p class="muted">${s.yearNumber < s.yearCount ? 'The host starts the next year from their phone' : 'The host shows the final scores from their phone'}</p>
            </div>`
          : '';
      return `
        <div class="reveal ${cur.type === 'points' ? 'with-points' : ''}">
          <div class="chart">
            <h1 class="label">${s.year} &middot; The year's top ${n}, scored out of 100</h1>
            <ol class="results">${rows}</ol>
          </div>
          ${pointsPanel}
        </div>`;
    }

    // Act one: the ladder of songs revealed so far, newest on top, then the favourite.
    const isNew = (id) => cur.songIds?.includes(id);
    const ladderIds = done.filter((t) => t.type === 'nobody' || t.type === 'song').flatMap((t) => t.songIds).reverse();
    const ladder = ladderIds
      .map((id) => byId.get(id))
      .map(
        (x) => `
        <li class="rung ${x.pickers.length ? '' : 'none'} ${isNew(x.id) ? 'enter' : ''}">
          <span class="what"><span class="t">${esc(x.title)}</span><span class="a">${esc(x.artist)}</span></span>
          <span class="pickers">${faces(x.pickers)}</span>
          <span class="n">${x.pickers.length ? votes(x.pickers.length) : 'No votes'}</span>
        </li>`,
      )
      .join('');
    const favStep = done.find((t) => t.type === 'favourite');
    const callout = cur.type === 'callout' ? `<p class="callout enter">${esc(cur.text)}</p>` : '';
    if (!favStep) {
      const noFavourite = !r.steps.some((t) => t.type === 'favourite');
      return `
        <div class="verdict">
          <p class="label">${s.year} &middot; The room's verdict</p>
          <ol class="ladder">${ladder}</ol>
          ${callout || (noFavourite ? '' : '<p class="muted">The favourite is still to come</p>')}
        </div>`;
    }
    const favs = favStep.songIds.map((id) => byId.get(id));
    const heroNew = cur.type === 'favourite';
    return `
      <div class="verdict with-hero">
        <div class="hero ${favs.length > 1 ? 'tie' : ''} ${heroNew ? 'enter-big' : ''}">
          <p class="label">${s.year} &middot; ${favs.length > 1 ? "It's a tie for the room favourite" : 'The room favourite'}</p>
          ${favs
            .map(
              (x) => `
            <h1 class="hero-title">${esc(x.title)}</h1>
            <p class="hero-artist">${esc(x.artist)}</p>
            <div class="hero-pickers">${faces(x.pickers, '')}<span class="n">${votes(x.pickers.length)}</span></div>`,
            )
            .join('')}
          ${callout}
        </div>
        <ol class="ladder small">${ladder}</ol>
      </div>`;
  },

  final(s) {
    const f = s.final;
    const names = (ids) => ids.map((id) => playerById(s, id)).filter(Boolean).map((p) => `<span class="winner-one">${avatar(p, 'small')} ${esc(p.name)}</span>`).join('') || '<span class="muted">Nobody</span>';
    const rows = f.board
      .map((e) => {
        const p = playerById(s, e.id);
        if (!p) return '';
        return `<li class="player"><span class="rank">${e.rank}</span>${avatar(p, 'small')}<span class="name">${esc(p.name)}</span>${Object.keys(SCORE_NAMES).map((k) => `<span class="sub">${e[k]}</span>`).join('')}<span class="score">${e.total}</span></li>`;
      })
      .join('');
    return `
      <div class="final">
        <h1 class="headline">Final scores</h1>
        <div class="awards">${Object.entries(SCORE_NAMES)
          .map(([k, nm]) => `<div class="award"><span class="label">${nm.award}</span><span class="blurb">${nm.blurb}</span><span class="winner">${names(f.awards[k])}</span></div>`)
          .join('')}</div>
        <div class="board-wrap">
          <div class="board-head"><span></span><span></span><span class="name"></span>${Object.values(SCORE_NAMES).map((nm) => `<span class="sub">${nm.label}</span>`).join('')}<span class="score">Total</span></div>
          <ol class="board">${rows}</ol>
        </div>
      </div>`;
  },
};

// Each state push redraws the stage. A push that doesn't move the reveal on (someone's phone
// reconnecting, say) shouldn't replay the beat's animation, so the reveal only redraws on a new beat.
let lastKey = null;
function render(s) {
  const key = s.phase === 'reveal' ? `reveal:${s.year}:${s.results.step}` : null;
  const same = key && key === lastKey;
  lastKey = key;
  state = s;
  document.body.dataset.phase = s.phase;
  if (!same) {
    stage.innerHTML = screens[s.phase]?.(s) ?? '';
    runClipBars(stage);
  }
  syncVideo(s);
}

// ---- reactions ------------------------------------------------------------------------------

const floats = document.getElementById('floats');
function showReaction({ type, counts = {} }) {
  for (const [k, n] of Object.entries(counts)) {
    const el = stage.querySelector(`[data-reaction="${k}"]`);
    if (el) el.textContent = n;
  }
  const el = document.createElement('span');
  el.className = 'float';
  el.textContent = REACTION_EMOJI[type];
  el.style.left = `${8 + Math.random() * 84}%`;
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
