// Fills the songs that still have no video by reading YouTube's search results page.
//
// Usage: node scripts/search-youtube.js [--top 5] [--limit 20] [--retry]
//   --top N    only songs ranked N or higher in their year (do the songs the game plays first)
//   --limit N  stop after N searches, handy for a trial run
//   --retry    search again for songs an earlier run found nothing for
//
// No API key: it reads the JSON that YouTube's own search page carries. That is against YouTube's
// terms and breaks if they change the page, so it runs once at build time, never during a game.
// It scores the first results to prefer the official upload over live versions, covers, karaoke and
// lyric videos, then checks the pick with oEmbed to make sure it can be embedded. Songs that
// already have a video keep it. Every match is saved with source "search" and the video's title
// and channel, so a fix-up pass can spot wrong ones.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { songKey } from '../server/songs.js';

const ROOT = new URL('../', import.meta.url);
const OUT = new URL('data/youtube.json', ROOT);
// YouTube showed a bot check after about 80 searches 2.5 seconds apart, so go slower and less evenly.
const GAP_MS = 6000;
const JITTER_MS = 4000;
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? Number(args[i + 1]) : null;
};
const TOP = opt('--top') ?? Infinity;
const LIMIT = opt('--limit') ?? Infinity;
const RETRY = args.includes('--retry');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Lower case, no accents, no punctuation, "&" as "and". */
const norm = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** The artist without featured guests: "Jessie J featuring B.o.B" -> "Jessie J". */
const mainArtist = (a) => a.split(/\s+(?:featuring|feat\.?|ft\.?|with|vs\.?)\s+/i)[0];
/** The title without brackets, and only the first side of a double A-side. */
const mainTitle = (t) => t.split(' / ')[0].replace(/\s*[([].*?[)\]]/g, '').trim();

const BAD = /\b(live|festival|concert|in session|cover|karaoke|instrumental|reaction|remix|sped up|slowed|8d|tutorial|lesson|piano version|acoustic|tribute|medley|extended|full album|nightcore|bass boosted|1 hour|10 hours)\b/;

function score(video, song) {
  const title = norm(video.title);
  const channel = norm(video.channel);
  const wantTitle = norm(mainTitle(song.title));
  const wantArtist = norm(mainArtist(song.artist));
  if (!title.includes(wantTitle)) return -Infinity; // must at least be the right song name
  let s = 0;
  const artistWords = wantArtist.split(' ').filter((w) => w.length > 2 && w !== 'the' && w !== 'and');
  const artistHit = artistWords.filter((w) => title.includes(w) || channel.includes(w)).length;
  s += artistWords.length ? (artistHit / artistWords.length) * 4 : 0;
  if (artistWords.length && artistHit === 0) return -Infinity; // right name, someone else's song
  const bad = title.match(BAD)?.[0];
  if (bad && !norm(song.title).includes(bad)) s -= 5;
  if (/\blyrics?\b/.test(title)) s -= 1.5;
  if (/\bofficial\b/.test(title)) s += 1.5;
  if (/vevo|topic$|official/.test(channel) || channel.includes(wantArtist)) s += 2;
  const [m, sec] = (video.length ?? '').split(':').map(Number);
  const seconds = m * 60 + sec;
  if (!(seconds >= 90 && seconds <= 600)) s -= 3; // too short to be the song, or a long compilation
  s += Math.log10(video.views + 1) / 2; // tie breaker: popular uploads are usually the real one
  return s;
}

async function search(query) {
  const url = 'https://www.youtube.com/results?' + new URLSearchParams({ search_query: query, hl: 'en', gl: 'GB' });
  const res = await fetch(url, { headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'en-GB,en;q=0.9', Cookie: 'SOCS=CAI; CONSENT=YES+1' } });
  if (!res.ok) throw new Error(`YouTube search returned HTTP ${res.status}`);
  const html = await res.text();
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) throw new Error('YouTube search page had no results data. It may be showing a consent or bot check page.');
  const videos = [];
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (o.videoRenderer) {
      const v = o.videoRenderer;
      videos.push({
        videoId: v.videoId,
        title: v.title?.runs?.map((r) => r.text).join('') ?? '',
        channel: v.ownerText?.runs?.[0]?.text ?? '',
        length: v.lengthText?.simpleText,
        views: Number((v.viewCountText?.simpleText ?? '0').replace(/\D/g, '')) || 0,
      });
      return;
    }
    for (const k in o) walk(o[k]);
  })(JSON.parse(m[1]));
  return videos.slice(0, 8);
}

async function embeddable(videoId) {
  const url = 'https://www.youtube.com/oembed?' + new URLSearchParams({ url: `https://www.youtube.com/watch?v=${videoId}`, format: 'json' });
  const res = await fetch(url, { headers: { 'User-Agent': BROWSER_UA } });
  await sleep(300);
  return res.ok;
}

// ---- main -------------------------------------------------------------------------------------
const chartDir = new URL('data/charts/uk/', ROOT);
const songs = [];
for (const f of (await readdir(chartDir)).filter((f) => f.endsWith('.json')).sort()) {
  const { year, songs: list } = JSON.parse(await readFile(new URL(f, chartDir), 'utf8'));
  for (const s of list) songs.push({ ...s, year, key: songKey(s) });
}
const db = JSON.parse(await readFile(OUT, 'utf8'));

const todo = songs
  .filter((s) => s.rank <= TOP && !db[s.key]?.videoId && (RETRY || !db[s.key]?.searchedAt))
  .sort((a, b) => a.rank - b.rank || a.year - b.year) // number ones first, so a stopped run still helps most
  .slice(0, LIMIT);
console.log(`${todo.length} songs to search for`);

const save = () => writeFile(OUT, JSON.stringify(db, null, 2) + '\n');
let found = 0;
for (const [i, s] of todo.entries()) {
  const query = `${mainArtist(s.artist)} ${mainTitle(s.title)}`;
  let results;
  try {
    results = await search(query);
  } catch (e) {
    console.error(`Stopping: ${e.message} Everything found so far is saved. Try again in an hour or so, it carries on where it stopped.`);
    break;
  }
  const ranked = results.map((v) => ({ v, score: score(v, s) })).filter((r) => r.score > -Infinity).sort((a, b) => b.score - a.score);
  let pick = null;
  for (const { v } of ranked.slice(0, 3)) {
    if (await embeddable(v.videoId)) {
      pick = v;
      break;
    }
  }
  const entry = db[s.key] ?? { year: s.year, title: s.title, artist: s.artist, videoId: null, source: null };
  entry.searchedAt = new Date().toISOString();
  if (pick) {
    Object.assign(entry, { videoId: pick.videoId, source: 'search', videoTitle: pick.title, channel: pick.channel });
    found++;
  }
  db[s.key] = entry;
  console.log(`${String(i + 1).padStart(3)}/${todo.length} ${s.year} #${s.rank} ${s.artist} - ${s.title}\n        ${pick ? `${pick.title}  [${pick.channel}]` : 'no good match'}`);
  if (i % 10 === 9) await save();
  await sleep(GAP_MS + Math.random() * JITTER_MS);
}
await save();
const have = songs.filter((s) => db[s.key]?.videoId).length;
console.log(`\nFound ${found} of ${todo.length}. ${have} of ${songs.length} songs now have a video.`);
