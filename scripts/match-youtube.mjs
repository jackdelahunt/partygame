// Finds a YouTube video for every charted song and stores it in data/youtube.json.
//
// Usage:
//   node scripts/match-youtube.mjs            -> all years in data/charts/uk
//   node scripts/match-youtube.mjs --top 15   -> only each year's top N songs (default 20)
//
// Sources, in priority order:
//   1. data/youtube-overrides.json  - hand-picked fixes: { "<song key>": "<videoId>" }
//   2. Wikidata property P1651 (YouTube video ID) on the song's item - free, no key
// Every candidate is checked with YouTube's public oEmbed endpoint (free, no key) to confirm the
// video exists and allows embedding. Results are cached, so re-runs only look up new songs.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { politeFetch } from './lib/wiki.mjs';

const ROOT = new URL('../', import.meta.url);
const OUT = new URL('data/youtube.json', ROOT);
const OVERRIDES = new URL('data/youtube-overrides.json', ROOT);

const args = process.argv.slice(2);
const topN = args.includes('--top') ? +args[args.indexOf('--top') + 1] : 20;

const readJson = async (url, fallback) => {
  try {
    return JSON.parse(await readFile(url, 'utf8'));
  } catch {
    return fallback;
  }
};

/** Stable key for a song across re-runs (ranks can shift, titles don't). */
export const songKey = (s) => `${s.artist} - ${s.title}`.toLowerCase().replace(/\s+/g, ' ').trim();

const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/** enwiki titles -> Wikidata item ids, following redirects. */
async function wikidataIdsForTitles(titles) {
  const result = new Map();
  for (const batch of chunk([...new Set(titles)], 50)) {
    const url = 'https://en.wikipedia.org/w/api.php?' + new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', redirects: '1',
      prop: 'pageprops', ppprop: 'wikibase_item', titles: batch.join('|'),
    });
    const data = await (await politeFetch(url)).json();
    const alias = new Map();
    for (const n of data.query.normalized ?? []) alias.set(n.from, n.to);
    for (const r of data.query.redirects ?? []) alias.set(r.from, r.to);
    const byTitle = new Map((data.query.pages ?? []).map((p) => [p.title, p.pageprops?.wikibase_item]));
    for (const t of batch) {
      let resolved = t;
      for (let i = 0; i < 3 && alias.has(resolved); i++) resolved = alias.get(resolved);
      const id = byTitle.get(resolved);
      if (id) result.set(t, id);
    }
  }
  return result;
}

/** Wikidata item ids -> first YouTube video id (preferred rank first). */
async function youtubeIdsForItems(ids) {
  const result = new Map();
  for (const batch of chunk([...new Set(ids)], 50)) {
    const url = 'https://www.wikidata.org/w/api.php?' + new URLSearchParams({
      action: 'wbgetentities', format: 'json', props: 'claims', ids: batch.join('|'),
    });
    const data = await (await politeFetch(url)).json();
    for (const [id, ent] of Object.entries(data.entities ?? {})) {
      const claims = (ent.claims?.P1651 ?? []).filter((c) => c.rank !== 'deprecated' && c.mainsnak.datavalue);
      claims.sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'));
      if (claims[0]) result.set(id, claims[0].mainsnak.datavalue.value);
    }
  }
  return result;
}

/** Check a video with oEmbed: { ok, embeddable, videoTitle, channel }. */
async function checkVideo(videoId) {
  const url = 'https://www.youtube.com/oembed?' + new URLSearchParams({
    url: `https://www.youtube.com/watch?v=${videoId}`, format: 'json',
  });
  const res = await fetch(url, { headers: { 'User-Agent': 'partygame-data-builder/0.1' } });
  await new Promise((r) => setTimeout(r, 300));
  if (res.status === 401 || res.status === 403) return { ok: true, embeddable: false };
  if (!res.ok) return { ok: false, embeddable: false };
  const j = await res.json();
  return { ok: true, embeddable: true, videoTitle: j.title, channel: j.author_name };
}

// ---- main -------------------------------------------------------------------------------------
const chartDir = new URL('data/charts/uk/', ROOT);
const files = (await readdir(chartDir)).filter((f) => f.endsWith('.json')).sort();
const songs = [];
for (const f of files) {
  const { year, songs: list } = JSON.parse(await readFile(new URL(f, chartDir), 'utf8'));
  for (const s of list.slice(0, topN)) songs.push({ ...s, year, key: songKey(s) });
}

const db = await readJson(OUT, {});
const overrides = await readJson(OVERRIDES, {});
const todo = songs.filter((s) => overrides[s.key] || !db[s.key]?.videoId);
console.log(`${songs.length} songs (top ${topN} of ${files.length} years); ${todo.length} need a lookup`);

const titleToItem = await wikidataIdsForTitles(todo.map((s) => s.wikiTitle).filter(Boolean));
const itemToVideo = await youtubeIdsForItems([...titleToItem.values()]);

for (const s of todo) {
  const wikidataId = titleToItem.get(s.wikiTitle) ?? null;
  const candidates = [];
  if (overrides[s.key]) candidates.push({ videoId: overrides[s.key], source: 'override' });
  if (wikidataId && itemToVideo.has(wikidataId)) candidates.push({ videoId: itemToVideo.get(wikidataId), source: 'wikidata' });

  let entry = { year: s.year, title: s.title, artist: s.artist, wikidataId, videoId: null, source: null };
  for (const c of candidates) {
    const check = await checkVideo(c.videoId);
    if (check.ok && check.embeddable) {
      entry = { ...entry, ...c, videoTitle: check.videoTitle, channel: check.channel };
      break;
    }
    entry.rejected = [...(entry.rejected ?? []), { ...c, reason: check.ok ? 'not embeddable' : 'unavailable' }];
  }
  entry.checkedAt = new Date().toISOString();
  db[s.key] = entry;
}

const sorted = Object.fromEntries(Object.entries(db).sort(([, a], [, b]) => a.year - b.year || a.title.localeCompare(b.title)));
await writeFile(OUT, JSON.stringify(sorted, null, 2) + '\n');

// Coverage report per year for the songs considered this run.
const byYear = new Map();
for (const s of songs) {
  const r = byYear.get(s.year) ?? { total: 0, found: 0 };
  r.total++;
  if (db[s.key]?.videoId) r.found++;
  byYear.set(s.year, r);
}
let total = 0, found = 0;
for (const [y, r] of byYear) {
  total += r.total;
  found += r.found;
  console.log(`${y}: ${String(r.found).padStart(2)}/${r.total} ${'#'.repeat(r.found)}`);
}
console.log(`\nOverall: ${found}/${total} songs have a playable YouTube video (${Math.round((100 * found) / total)}%)`);
