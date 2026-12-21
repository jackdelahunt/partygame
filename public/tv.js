// The TV screen: shows the game and plays the music through the YouTube player.
import { REACTION_EMOJI, esc, post, avatar, playerById } from './common.js';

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

function syncVideo(s) {
  const song = s.phase === 'song' ? s.song : null;
  const wanted = song?.videoId ? song : null;
  document.body.dataset.video = wanted ? 'on' : 'off';
  if (!ytReady) return;
  if (!wanted) {
    if (loadedSongId) {
      yt.stopVideo();
      loadedSongId = null;
    }
    return;
  }
  if (loadedSongId !== wanted.id) {
    loadedSongId = wanted.id;
    lastSeek = wanted.seek.n;
    yt.loadVideoById({ videoId: wanted.videoId, startSeconds: wanted.startSeconds });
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
        ${song.paused ? '<p class="paused">Paused</p>' : song.status === 'loading' ? '<p class="muted">Loading</p>' : ''}
        <ul class="tally">${tally}</ul>
      </div>`;
  },

  vote(s) {
    const voted = s.players.filter((p) => p.voted).length;
    const here = s.players.filter((p) => p.connected).length;
    return `
      <div class="vote">
        <p class="label">${s.year}</p>
        <h1 class="headline">Pick your favourite on your phone</h1>
        <ul class="voters">${s.players
          .filter((p) => p.connected)
          .map(
            (p) => `
            <li class="voter ${p.voted ? 'done' : ''}">
              ${avatar(p)}
              <span class="who"><span class="name">${esc(p.name)}</span><span class="status">${p.voted ? 'Voted' : 'Thinking'}</span></span>
            </li>`,
          )
          .join('')}</ul>
        <p class="muted">${voted} of ${here} voted</p>
      </div>`;
  },

  reveal(s) {
    const r = s.results;
    const rows = r.songs
      .map(
        (song) => `
        <li class="result ${song.favourite ? 'favourite' : ''}">
          <span class="rank">${song.rank}</span>
          <span class="what"><span class="t">${esc(song.title)}</span><span class="a">${esc(song.artist)}</span></span>
          <span class="pickers">${song.pickers.map((id) => playerById(s, id)).filter(Boolean).map((p) => avatar(p, 'small')).join('')}</span>
        </li>`,
      )
      .join('');
    const points = s.players
      .filter((p) => r.points[p.id])
      .map((p) => {
        const pt = r.points[p.id];
        return `<li class="player">${avatar(p, 'small')}<span class="name">${esc(p.name)}</span><span class="pts">+${pt.room} room</span><span class="pts">+${pt.maverick} maverick</span></li>`;
      })
      .join('');
    return `
      <div class="reveal">
        <div class="chart">
          <h1 class="label">${s.year} &middot; The real top ${r.songs.length}</h1>
          <ol class="results">${rows}</ol>
        </div>
        <div class="round-points">
          <h2 class="label">Points this round</h2>
          <ul class="players">${points || '<li class="muted">Nobody voted</li>'}</ul>
          <p class="muted">${s.yearNumber < s.yearCount ? 'The host starts the next year from their phone' : 'The host shows the final scores from their phone'}</p>
        </div>
      </div>`;
  },

  final(s) {
    const f = s.final;
    const names = (ids) => ids.map((id) => playerById(s, id)).filter(Boolean).map((p) => `${avatar(p, 'small')} ${esc(p.name)}`).join(', ') || 'Nobody';
    const board = (list) =>
      `<ol class="board">${list
        .map((e) => {
          const p = playerById(s, e.id);
          return p ? `<li class="player"><span class="rank">${e.rank}</span>${avatar(p, 'small')}<span class="name">${esc(p.name)}</span><span class="score">${e.score}</span></li>` : '';
        })
        .join('')}</ol>`;
    return `
      <div class="final">
        <h1 class="headline">Final scores</h1>
        <div class="awards">
          <p><span class="label">Most in tune with the room</span><span class="winner">${names(f.awards.room)}</span></p>
          <p><span class="label">Biggest maverick</span><span class="winner">${names(f.awards.maverick)}</span></p>
        </div>
        <div class="boards">
          <div><h2 class="label">Room score</h2>${board(f.room)}</div>
          <div><h2 class="label">Maverick score</h2>${board(f.maverick)}</div>
        </div>
      </div>`;
  },
};

function render(s) {
  state = s;
  document.body.dataset.phase = s.phase;
  stage.innerHTML = screens[s.phase]?.(s) ?? '';
  syncVideo(s);
}

// ---- reactions ------------------------------------------------------------------------------

const floats = document.getElementById('floats');
function showReaction({ type, counts }) {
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
