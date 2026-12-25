// HTTP server for the game. The TV opens /tv, phones open /.
// Screens get live updates over Server-Sent Events (GET /events) and send actions with POST /api/...
// Every update sends each screen its whole view of the game, so a screen that reconnects
// is back in sync straight away.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { Game, GameError } from './game.js';
import { loadSongs } from './songs.js';
import { openStarts } from './starts.js';
import { parsePhoto, MAX_PHOTO_REQUEST } from './photos.js';
import { addBots } from './bots.js';
import { openInBrowser } from './open.js';

const PORT = Number(process.env.PORT) || 3000;

/** `--bots 4` or `--bots=4` adds that many simulated players. */
function botCount(argv) {
  const i = argv.findIndex((a) => a === '--bots' || a.startsWith('--bots='));
  if (i < 0) return 0;
  const value = argv[i].includes('=') ? argv[i].split('=')[1] : argv[i + 1];
  const n = Number(value ?? 3);
  if (!Number.isInteger(n) || n < 0 || n > 16) {
    console.error('--bots takes a number from 0 to 16, like --bots 4');
    process.exit(1);
  }
  return n;
}
const BOTS = botCount(process.argv.slice(2));
const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));

/** The laptop's address on the local network, so phones on the same wifi can reach it. */
function lanAddress() {
  const candidates = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal);
  const isPrivate = (a) => /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(a);
  return (candidates.find((i) => isPrivate(i.address)) ?? candidates[0])?.address ?? 'localhost';
}
const joinUrl = `http://${lanAddress()}:${PORT}/`;
const qrSvg = await QRCode.toString(joinUrl, { type: 'svg', margin: 0, color: { dark: '#1a1410', light: '#0000' } });

// ---- live connections -----------------------------------------------------------------------

const clients = new Set(); // { res, kind: 'tv' | 'player', playerId }

function send(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

let pushQueued = false;
function pushState() {
  // Several changes in one tick go out as one update.
  if (pushQueued) return;
  pushQueued = true;
  queueMicrotask(() => {
    pushQueued = false;
    for (const c of clients) {
      if (c.kind === 'tv') send(c.res, 'state', { ...game.tvView(), joinUrl });
      else if (game.players.has(c.playerId)) send(c.res, 'state', game.playerView(c.playerId));
    }
  });
}

const years = await loadSongs();
const starts = await openStarts();
starts.apply(years);

const game = new Game({
  years,
  onChange: pushState,
  log: (message) => console.warn(message),
  onReaction: (r) => {
    for (const c of clients) if (c.kind === 'tv') send(c.res, 'reaction', r);
  },
});

if (BOTS) addBots(game, BOTS);

function openEvents(req, res, url) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.write('retry: 1500\n\n');
  let client;
  if (url.searchParams.has('tv')) {
    client = { res, kind: 'tv' };
  } else {
    const player = game.auth(url.searchParams.get('player'), url.searchParams.get('token'));
    if (!player) {
      send(res, 'invalid', {});
      return res.end();
    }
    client = { res, kind: 'player', playerId: player.id };
    game.connect(player.id);
  }
  clients.add(client);
  pushState();
  const ping = setInterval(() => res.write(': ping\n\n'), 20000);
  req.on('close', () => {
    clearInterval(ping);
    clients.delete(client);
    if (client.playerId) game.disconnect(client.playerId);
  });
}

// ---- API ------------------------------------------------------------------------------------

async function readJson(req, limit = 10_000) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > limit) throw new GameError('Request too large');
  }
  return body ? JSON.parse(body) : {};
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

const isLocal = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);

async function handleApi(req, res, path) {
  const carriesPhoto = path === '/api/join' || path === '/api/player/photo';
  const body = await readJson(req, carriesPhoto ? MAX_PHOTO_REQUEST : undefined);

  // The review page saves start times to files on the laptop, so only the laptop itself may do it.
  if (path === '/api/review/start') {
    if (!isLocal(req)) return json(res, 403, { error: 'Start times can only be changed on the laptop running the game' });
    const { videoId, start } = body;
    const song = [...years.values()].flat().find((s) => s.videoId === videoId);
    if (!song) return json(res, 404, { error: 'No song has that video' });
    if (start != null && !(Number.isFinite(start) && start >= 0)) return json(res, 400, { error: 'start must be a number of seconds' });
    await starts.setManual(years, videoId, start, `${song.artist} - ${song.title}`);
    return json(res, 200, { start: starts.startFor(videoId) });
  }

  if (path === '/api/join') {
    const p = game.join({ ...body, photo: parsePhoto(body.photo) });
    return json(res, 200, { id: p.id, token: p.token });
  }

  // Actions from the TV page: video status, plus keyboard shortcuts for the host controls.
  const tv = path.match(/^\/api\/tv\/(\w+)$/);
  if (tv) {
    const [, action] = tv;
    if (action === 'playing') game.videoPlaying(body.songId);
    else if (action === 'videoError') {
      const song = game.currentSong();
      console.warn(`YouTube error ${body.code} (${body.reason}) on "${song?.title}" by ${song?.artist}, showing a title card`);
      game.videoFailed(body.songId);
    }
    else game.hostAction(null, action, body);
    return json(res, 200, { ok: true });
  }

  // Actions from a phone.
  const pl = path.match(/^\/api\/player\/(\w+)$/);
  if (pl) {
    const player = game.auth(body.id, body.token);
    if (!player) return json(res, 401, { error: 'Unknown player' });
    const [, action] = pl;
    if (action === 'vote') game.vote(player, body.kind, body.songId);
    else if (action === 'react') game.react(player, body.type, body.level);
    else if (action === 'photo') game.setPhoto(player, parsePhoto(body.photo));
    else game.hostAction(player, action, body);
    return json(res, 200, { ok: true });
  }

  json(res, 404, { error: 'Not found' });
}

// ---- static files ---------------------------------------------------------------------------

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

async function serveFile(res, name) {
  const file = normalize(PUBLIC + name);
  if (!file.startsWith(PUBLIC) || file.includes(`${sep}..`)) return json(res, 404, { error: 'Not found' });
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch {
    json(res, 404, { error: 'Not found' });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  try {
    if (req.method === 'GET' && path === '/events') return openEvents(req, res, url);
    if (req.method === 'POST' && path.startsWith('/api/')) return await handleApi(req, res, path);
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });
    if (path === '/') return serveFile(res, 'phone.html');
    if (path === '/tv') return serveFile(res, 'tv.html');
    if (path === '/info') return serveFile(res, 'info.html');
    if (path === '/review') return serveFile(res, 'review.html');
    if (path === '/review.json') return json(res, 200, { years: await starts.reviewData(years), local: isLocal(req) });
    if (path === '/info.json') {
      const lists = [...game.years.values()];
      const all = [...game.years.keys()].sort((a, b) => a - b);
      return json(res, 200, {
        from: all[0],
        to: all.at(-1),
        years: all.length,
        songs: lists.reduce((n, l) => n + l.length, 0),
        withVideo: lists.reduce((n, l) => n + l.filter((s) => s.videoId).length, 0),
        source: game.years.source ?? 'UK best-sellers',
      });
    }
    const photo = path.match(/^\/photo\/([\w-]+)$/);
    if (photo) {
      const bytes = game.players.get(photo[1])?.photo;
      if (!bytes) return json(res, 404, { error: 'No photo' });
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400' });
      return res.end(bytes);
    }
    if (path === '/qr.svg') {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      return res.end(qrSvg);
    }
    return serveFile(res, path.slice(1));
  } catch (e) {
    if (e instanceof GameError || e instanceof SyntaxError) return json(res, 400, { error: e.message });
    console.error(e);
    json(res, 500, { error: 'Something went wrong' });
  }
});

server.listen(PORT, () => {
  console.log(`TV screen:  http://localhost:${PORT}/tv`);
  console.log(`Phones:     ${joinUrl}`);
  console.log(`Clip starts: http://localhost:${PORT}/review`);
  if (BOTS) console.log(`Bots:       ${BOTS} simulated players have joined`);
  if (process.argv.includes('--open')) openInBrowser(`http://localhost:${PORT}/tv`);
});
