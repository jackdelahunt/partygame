// The review page: play each song from its clip start and move the start by hand where the
// automatic pick from YouTube's "most replayed" graph got it wrong. Saves go to data/starts-manual.json.
import { esc } from './common.js';

const listEl = document.getElementById('list');
const topEl = document.getElementById('top');
const videoEl = document.getElementById('video');
const bottomEl = document.getElementById('bottom');
const $ = (sel) => document.querySelector(sel);
const countsEl = document.getElementById('counts');

let songs = []; // every song, oldest year first, best first within a year
let local = false; // saving only works on the laptop running the game
let filter = 'check';
let current = null; // the song being checked
let draft = 0; // its start time in seconds, maybe not saved yet
let clipSeconds = 30;
let playing = false;

const fmt = (sec) => (sec == null ? '' : `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

const WHY = {
  'weak peak': 'The graph only rises a little here, so this pick is a best guess.',
  'flat graph': 'No part of the graph stands out, so this starts at the default 0:45.',
  'no graph': 'YouTube shows no graph for this video, so this starts at the default 0:45.',
};

const needsCheck = (s) => s.videoId && s.manual == null && (!s.auto || s.auto.flag || s.skips > 0);
const checked = (s) => s.manual != null;
const shown = () => songs.filter((s) => (filter === 'check' ? needsCheck(s) : filter === 'done' ? checked(s) : true));

function tags(s) {
  const out = [];
  if (!s.videoId) out.push('<span class="tag">no video</span>');
  else if (checked(s)) out.push('<span class="tag done">checked</span>');
  else if (!s.auto) out.push('<span class="tag warn">not fetched</span>');
  else if (s.auto.flag) out.push(`<span class="tag warn">${esc(s.auto.flag)}</span>`);
  if (s.skips) out.push(`<span class="tag warn">skipped ${s.skips}×</span>`);
  return out.join('');
}

function renderCounts() {
  const withVideo = songs.filter((s) => s.videoId);
  const fromGraph = withVideo.filter((s) => s.auto && !s.auto.flag).length;
  countsEl.textContent = `${withVideo.length} songs, ${fromGraph} picked from the graph, ${withVideo.filter(needsCheck).length} to check, ${withVideo.filter(checked).length} checked by hand`;
}

function renderList() {
  const items = shown();
  let html = '';
  let year = null;
  for (const s of items) {
    if (s.year !== year) {
      year = s.year;
      html += `<div class="year">${year}</div>`;
    }
    html += `<button class="song" data-i="${s.i}" aria-current="${s === current}">
      <span class="t">${esc(s.title)}</span><span class="at">${s.videoId ? fmt(s.start ?? 45) : ''}</span>
      <span class="a">${esc(s.artist)}</span><span class="tags">${tags(s)}</span>
    </button>`;
  }
  listEl.innerHTML = html || `<p class="empty">${filter === 'check' ? 'Nothing left to check.' : 'No songs here yet.'}</p>`;
  for (const b of listEl.querySelectorAll('.song')) b.onclick = () => select(songs[b.dataset.i]);
  renderCounts();
}

// ---- YouTube --------------------------------------------------------------------------------

let yt = null;
let ytReady = false;
let lastTime = 0;

let ytLoading = false;
function loadYouTube() {
  if (ytLoading) return;
  ytLoading = true;
  window.onYouTubeIframeAPIReady = () => {
    yt = new YT.Player('yt', {
      width: '100%',
      height: '100%',
      playerVars: { controls: 1, rel: 0, playsinline: 1, iv_load_policy: 3, origin: location.origin },
      events: {
        onReady: () => {
          ytReady = true;
          if (current) play(draft);
        },
        onStateChange: (e) => {
          playing = e.data === YT.PlayerState.PLAYING;
          if (playing && current && !current.length) {
            current.length = Math.round(yt.getDuration());
            drawGraph();
          }
        },
      },
    });
  };
  const script = document.createElement('script');
  script.src = 'https://www.youtube.com/iframe_api';
  document.head.append(script);
}

function play(from) {
  if (!ytReady || !current?.videoId) return;
  lastTime = from;
  const loaded = yt.getVideoData?.()?.video_id;
  if (loaded === current.videoId) {
    yt.seekTo(from, true);
    yt.playVideo();
  } else {
    yt.loadVideoById({ videoId: current.videoId, startSeconds: from });
  }
}

// Stop at the end of the clip, as the game would. Only when playback crosses the end, so dragging
// YouTube's own progress bar past it still works.
setInterval(() => {
  if (!ytReady || !current || !playing) return;
  const t = yt.getCurrentTime();
  const end = draft + clipSeconds;
  if (lastTime < end && t >= end && t - lastTime < 2) yt.pauseVideo();
  lastTime = t;
  const head = $('.head-line');
  if (head && current.length) head.setAttribute('x1', (t / current.length) * 1000), head.setAttribute('x2', (t / current.length) * 1000);
}, 200);

// ---- editor ---------------------------------------------------------------------------------

function select(s) {
  current = s;
  draft = s.start ?? 45;
  renderList();
  renderEditor();
  listEl.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  play(draft);
}

function why(s) {
  if (checked(s)) return `Set by hand. The automatic pick was ${s.auto ? fmt(s.auto.start) : 'the default 0:45'}.`;
  const parts = [];
  if (!s.auto) parts.push('Its graph has not been fetched yet, so this starts at the default 0:45.');
  else parts.push(WHY[s.auto.flag] ?? 'Picked from the most replayed part of the video.');
  if (s.skips) parts.push(`The host skipped ahead in it in ${plural(s.skips, 'game')}.`);
  return parts.join(' ');
}

function renderEditor() {
  const s = current;
  if (!s) {
    topEl.innerHTML = '<p class="muted">No songs to show.</p>';
    return;
  }
  topEl.innerHTML = `
    ${local ? '' : '<p class="notice">This page is open on another device, so it can only look. Open it on the laptop running the game to save start times.</p>'}
    <div class="head">
      <div><h2>${esc(s.title)}</h2><p class="a">${esc(s.artist)}, ${s.year}, number ${s.rank} of the year</p></div>
      <p class="why">${esc(why(s))}</p>
    </div>`;
  videoEl.hidden = !s.videoId;
  if (s.videoId && !yt) loadYouTube();
  if (!s.videoId && ytReady) yt.stopVideo();
  bottomEl.innerHTML = `
    ${s.videoId ? `
    <div>
      <div class="graph" id="graph" title="Click to start the clip here"></div>
      <div class="axis"><span>0:00</span><span id="len">${fmt(s.length)}</span></div>
    </div>
    <div class="legend"><span><i></i>Clip start</span><span><i class="auto"></i>Automatic pick</span><span><i class="head-line"></i>Playing now</span><span>Bars: how often people rewatch each part</span></div>
    <div class="controls">
      <div class="readout"><span class="big" id="draft">${fmt(draft)}</span><span class="small" id="state"></span></div>
      <button class="btn" data-nudge="-5">−5s</button>
      <button class="btn" data-nudge="-1">−1s</button>
      <button class="btn" data-nudge="1">+1s</button>
      <button class="btn" data-nudge="5">+5s</button>
      <button class="btn" id="here">Start here</button>
      <button class="btn" id="replay">Play clip</button>
      <select id="clip" aria-label="Clip length">${[15, 20, 30, 45, 60].map((c) => `<option value="${c}" ${c === clipSeconds ? 'selected' : ''}>${c}s clip</option>`).join('')}</select>
    </div>
    <div class="controls">
      ${s.manual != null ? '<button class="btn" id="auto">Back to automatic</button>' : ''}
      <button class="btn" id="skip">Next without saving</button>
      <button class="btn primary" id="save" ${local ? '' : 'disabled'}>Save and next</button>
    </div>
    <p class="keys"><kbd>Space</kbd> play or pause, <kbd>←</kbd> <kbd>→</kbd> move the start 1s, with <kbd>Shift</kbd> 5s, <kbd>S</kbd> start here, <kbd>Enter</kbd> save and next, <kbd>↑</kbd> <kbd>↓</kbd> other songs</p>
    ` : '<p class="muted">This song has no video, so it shows a title card in the game.</p>'}
  `;
  if (!s.videoId) return;
  drawGraph();
  updateReadout();
  for (const b of bottomEl.querySelectorAll('[data-nudge]')) b.onclick = () => setDraft(draft + Number(b.dataset.nudge));
  $('#here').onclick = () => ytReady && setDraft(Math.floor(yt.getCurrentTime()));
  $('#replay').onclick = () => play(draft);
  $('#clip').onchange = (e) => {
    clipSeconds = Number(e.target.value);
    drawGraph();
  };
  $('#skip').onclick = () => move(1);
  $('#save').onclick = save;
  const auto = $('#auto');
  if (auto) auto.onclick = backToAuto;
  const graph = $('#graph');
  graph.onclick = (e) => {
    if (!s.length) return;
    const r = graph.getBoundingClientRect();
    setDraft(Math.floor(((e.clientX - r.left) / r.width) * s.length));
  };
}

function drawGraph() {
  const s = current;
  const graph = $('#graph');
  if (!graph || !s) return;
  $('#len').textContent = fmt(s.length);
  if (!s.length) {
    graph.innerHTML = '<p class="none">Play the video to see its length</p>';
    return;
  }
  const x = (sec) => Math.min(1000, (sec / s.length) * 1000);
  const bars = s.heat ? s.heat.map((h, i) => `<rect class="bar" x="${i * 10 + 1}" y="${100 - h}" width="8" height="${h}"/>`).join('') : '';
  graph.innerHTML = `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
    <rect class="window" x="${x(draft)}" y="0" width="${x(draft + clipSeconds) - x(draft)}" height="100"/>
    ${bars}
    ${s.auto && s.auto.start !== draft ? `<line class="auto" x1="${x(s.auto.start)}" x2="${x(s.auto.start)}" y1="0" y2="100" vector-effect="non-scaling-stroke"/>` : ''}
    <line class="start" x1="${x(draft)}" x2="${x(draft)}" y1="0" y2="100" vector-effect="non-scaling-stroke"/>
    <line class="head-line" x1="-10" x2="-10" y1="0" y2="100" vector-effect="non-scaling-stroke"/>
  </svg>${s.heat ? '' : '<p class="none">YouTube shows no graph for this video</p>'}`;
}

function updateReadout() {
  $('#draft').textContent = fmt(draft);
  const saved = current.start ?? 45;
  const st = $('#state');
  st.textContent = draft !== saved ? `Not saved, was ${fmt(saved)}` : current.manual != null ? 'Saved by hand' : 'Automatic pick';
  st.classList.toggle('unsaved', draft !== saved);
}

function setDraft(sec) {
  const max = current.length ? Math.max(0, current.length - 5) : Infinity;
  draft = Math.max(0, Math.min(max, Math.round(sec)));
  drawGraph();
  updateReadout();
  play(draft);
}

async function postStart(start) {
  const res = await fetch('/api/review/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ videoId: current.videoId, start }) });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error);
  return body.start;
}

async function save() {
  if (!local || !current?.videoId) return;
  try {
    const s = current;
    const next = neighbour(1);
    s.start = await postStart(draft);
    s.manual = s.start;
    if (next) select(next);
    else {
      renderList();
      renderEditor();
    }
  } catch (e) {
    alert(`Couldn't save: ${e.message}`);
  }
}

async function backToAuto() {
  try {
    current.start = await postStart(null);
    current.manual = null;
    draft = current.start ?? 45;
    renderList();
    renderEditor();
    play(draft);
  } catch (e) {
    alert(`Couldn't save: ${e.message}`);
  }
}

/** The song before or after the current one in the list as it's filtered now. */
function neighbour(step) {
  const items = shown();
  const at = items.indexOf(current);
  if (at < 0) return items[0] ?? null;
  return items[at + step] ?? null;
}

function move(step) {
  const s = neighbour(step);
  if (s) select(s);
}

document.addEventListener('keydown', (e) => {
  if (e.target.matches('select, input') || e.metaKey || e.ctrlKey || e.altKey || !current) return;
  const k = e.key;
  if (k === 'ArrowDown') move(1);
  else if (k === 'ArrowUp') move(-1);
  else if (!current.videoId) return;
  else if (k === ' ') {
    if (!ytReady) return;
    if (playing) yt.pauseVideo();
    else yt.playVideo();
  } else if (k === 'ArrowLeft') setDraft(draft - (e.shiftKey ? 5 : 1));
  else if (k === 'ArrowRight') setDraft(draft + (e.shiftKey ? 5 : 1));
  else if (k === 's' || k === 'S') ytReady && setDraft(Math.floor(yt.getCurrentTime()));
  else if (k === 'Enter') save();
  else return;
  e.preventDefault();
});

for (const b of document.querySelectorAll('[data-filter]')) {
  b.onclick = () => {
    filter = b.dataset.filter;
    for (const o of document.querySelectorAll('[data-filter]')) o.setAttribute('aria-pressed', o === b);
    renderList();
  };
}

const data = await (await fetch('/review.json')).json();
local = data.local;
songs = data.years.flatMap((y) => y.songs);
songs.forEach((s, i) => (s.i = i));
renderList();
const first = shown().find((s) => s.videoId) ?? songs.find((s) => s.videoId);
if (first) select(first);
else renderEditor();
