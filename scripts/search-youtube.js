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
import { mainArtist, mainTitle } from './lib/text.js';
import { search, embeddable, rankResults } from './lib/youtube.js';

const ROOT = new URL('../', import.meta.url);
const OUT = new URL('data/youtube.json', ROOT);
// YouTube showed a bot check after about 80 searches 2.5 seconds apart, so go slower and less evenly.
const GAP_MS = 6000;
const JITTER_MS = 4000;

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? Number(args[i + 1]) : null;
};
const TOP = opt('--top') ?? Infinity;
const LIMIT = opt('--limit') ?? Infinity;
const RETRY = args.includes('--retry');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));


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
  let pick = null;
  for (const v of rankResults(results, s).slice(0, 3)) {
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
