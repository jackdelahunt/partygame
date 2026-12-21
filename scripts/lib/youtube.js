// Reads YouTube's own search results page, with no API key, and picks the best upload of a song.
// That is against YouTube's terms and breaks if they change the page, so it only runs at build time
// and every result gets saved. A game never searches.
import { norm, mainArtist, mainTitle } from './text.js';

export const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** What to type into YouTube's search box for a song. */
export const searchQuery = (song) => `${mainArtist(song.artist)} ${mainTitle(song.title)}`;

/** Thrown when YouTube shows a consent or bot check page instead of results. `page` holds what it showed. */
export class Blocked extends Error {
  constructor(message, page) {
    super(message);
    this.page = page;
  }
}

/** The first 8 videos on the results page for a query. */
export async function search(query) {
  const url = 'https://www.youtube.com/results?' + new URLSearchParams({ search_query: query, hl: 'en', gl: 'GB' });
  const res = await fetch(url, { headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'en-GB,en;q=0.9', Cookie: 'SOCS=CAI; CONSENT=YES+1' } });
  if (res.status === 429) throw new Blocked('YouTube returned HTTP 429, too many requests');
  if (!res.ok) throw new Blocked(`YouTube search returned HTTP ${res.status}`);
  const html = await res.text();
  const data = initialData(html);
  if (!data) throw new Blocked('YouTube search page had no results data. It is probably showing a bot check.', html);
  const videos = [];
  (function walk(o) {
    if (!o || typeof o !== 'object') return;
    if (o.videoRenderer) {
      const v = o.videoRenderer;
      videos.push({
        videoId: v.videoId,
        title: v.title?.runs?.map((r) => r.text).join('') ?? '',
        channel: v.ownerText?.runs?.[0]?.text ?? '',
        length: v.lengthText?.simpleText ?? null,
        views: Number((v.viewCountText?.simpleText ?? '0').replace(/\D/g, '')) || 0,
      });
      return;
    }
    for (const k in o) walk(o[k]);
  })(data);
  return videos.slice(0, 8);
}

/**
 * The page data YouTube puts in its HTML, or null. Older pages set it in a script
 * (var ytInitialData = {...};), newer ones keep it in <script id="yt-initial-data" type="application/json">.
 * YouTube serves both, sometimes one after the other.
 */
function initialData(html) {
  const m = html.match(/var ytInitialData = (\{.*?\});<\/script>/s) ?? html.match(/<script id="yt-initial-data"[^>]*>(\{.*?\})<\/script>/s);
  return m ? JSON.parse(m[1]) : null;
}

/** True if the video can play inside another page, checked with YouTube's oEmbed endpoint. */
export async function embeddable(videoId) {
  const url = 'https://www.youtube.com/oembed?' + new URLSearchParams({ url: `https://www.youtube.com/watch?v=${videoId}`, format: 'json' });
  const res = await fetch(url, { headers: { 'User-Agent': BROWSER_UA } });
  await sleep(300);
  return res.ok;
}

/**
 * The "most replayed" graph from a video's watch page: { length, heat }, where heat is 100 numbers
 * from 0 to 100, one per hundredth of the video. heat is null when YouTube shows no graph, which
 * happens for videos with too few views. Throws Blocked at a bot check.
 */
export async function heatmap(videoId) {
  const url = 'https://www.youtube.com/watch?' + new URLSearchParams({ v: videoId, hl: 'en', gl: 'GB' });
  const res = await fetch(url, { headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'en-GB,en;q=0.9', Cookie: 'SOCS=CAI; CONSENT=YES+1' } });
  if (res.status === 429) throw new Blocked('YouTube returned HTTP 429, too many requests');
  if (!res.ok) throw new Blocked(`YouTube watch page returned HTTP ${res.status}`);
  const html = await res.text();
  const player = html.match(/var ytInitialPlayerResponse = (\{.*?\});(?:var |<\/script>)/s);
  const data = initialData(html);
  if (!player || !data) throw new Blocked('YouTube watch page had no video data. It is probably showing a bot check.', html);
  const p = JSON.parse(player[1]);
  const status = p.playabilityStatus ?? {};
  if (status.status === 'LOGIN_REQUIRED' && /bot/i.test(status.reason ?? '')) throw new Blocked(`YouTube bot check: ${status.reason}`, html);
  const length = Number(p.videoDetails?.lengthSeconds) || null;
  let markers = null;
  (function walk(o) {
    if (markers || !o || typeof o !== 'object') return;
    if (o.markersList?.markerType === 'MARKER_TYPE_HEATMAP') markers = o.markersList.markers;
    else for (const k in o) walk(o[k]);
  })(data);
  const heat = markers?.length ? markers.map((m) => Math.round((m.intensityScoreNormalized ?? 0) * 100)) : null;
  return { length, heat, playable: status.status ?? null };
}

const BAD = /\b(live|festival|concert|in session|cover|karaoke|instrumental|reaction|remix|sped up|slowed|8d|tutorial|lesson|piano version|acoustic|tribute|medley|extended|full album|nightcore|bass boosted|1 hour|10 hours)\b/;

/** True when a result is this song by this artist, and not a live take, cover, remix or similar. */
export function isTheSong(video, song) {
  return matchScore(video, song) > -Infinity && !badVersion(video, song);
}

function badVersion(video, song) {
  const bad = norm(video.title).match(BAD)?.[0];
  return Boolean(bad && !norm(song.title).includes(bad));
}

/** How likely a result is the official upload of the song. -Infinity means it isn't the song at all. */
export function matchScore(video, song) {
  const title = norm(video.title);
  const channel = norm(video.channel);
  const wantTitle = norm(mainTitle(song.title));
  const wantArtist = norm(mainArtist(song.artist));
  if (!title.includes(wantTitle)) return -Infinity; // must at least be the right song name
  let s = 0;
  const words = wantArtist.split(' ').filter((w) => w.length > 2 && w !== 'the' && w !== 'and');
  const hit = words.filter((w) => title.includes(w) || channel.includes(w)).length;
  if (words.length && hit === 0) return -Infinity; // right name, someone else's song
  s += words.length ? (hit / words.length) * 4 : 0;
  if (badVersion(video, song)) s -= 5;
  if (/\blyrics?\b/.test(title)) s -= 1.5;
  if (/\bofficial\b/.test(title)) s += 1.5;
  if (/vevo|topic$|official/.test(channel) || channel.includes(wantArtist)) s += 2;
  const [m, sec] = (video.length ?? '').split(':').map(Number);
  const seconds = m * 60 + sec;
  if (!(seconds >= 90 && seconds <= 600)) s -= 3; // too short to be the song, or a long compilation
  s += Math.log10(video.views + 1) / 2; // tie breaker: popular uploads are usually the real one
  return s;
}

/** Results ranked best first, without the ones that aren't the song. */
export const rankResults = (videos, song) =>
  videos
    .map((v) => ({ v, score: matchScore(v, song) }))
    .filter((r) => r.score > -Infinity)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.v);
