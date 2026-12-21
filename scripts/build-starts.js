// Finds where each song's clip should start, from YouTube's "most replayed" graph.
//
//   npm run data:starts              fetch graphs not saved yet, then write data/starts.json
//   npm run data:starts -- --offline  only use saved graphs, useful after changing scripts/lib/starts.js
//
// Graphs are saved in data/lookups/youtube-heatmap.json, keyed by video, and never fetched again.
// Start times picked by hand on the review page (/review) live in data/starts-manual.json and win
// over these. Run this again after npm run data:songs, to cover any new videos.
import { readFile, writeFile } from 'node:fs/promises';
import { openStore } from './lib/store.js';
import { heatmap, Blocked } from './lib/youtube.js';
import { pickStart, DEFAULT_START } from './lib/starts.js';
import { loadSongs } from '../server/songs.js';

const at = (p) => new URL(`../${p}`, import.meta.url);
const OFFLINE = process.argv.includes('--offline');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (m) => console.log(`${new Date().toTimeString().slice(0, 8)} ${m}`);

const GAP_MS = 3000;
const JITTER_MS = 2500;
// Pauses after a bot check, in minutes. About 1.5 hours of blocks in a row and the run gives up.
const PAUSES_MIN = [2, 5, 10, 20, 20, 20];

const store = await openStore(at('data/lookups/youtube-heatmap.json'));
const years = await loadSongs();
const songs = [...years.entries()].sort(([a], [b]) => a - b).flatMap(([year, list]) => list.map((s) => ({ ...s, year })));
const videos = [...new Map(songs.filter((s) => s.videoId).map((s) => [s.videoId, s])).values()];

async function fetchAll() {
  const todo = videos.filter((s) => !store.has(s.videoId));
  log(`${videos.length - todo.length} of ${videos.length} videos already have a saved graph, ${todo.length} to go`);
  let blockedInARow = 0;
  let missingInARow = 0;
  for (let i = 0; i < todo.length; ) {
    const s = todo[i];
    let got;
    try {
      got = await heatmap(s.videoId);
    } catch (e) {
      if (!(e instanceof Blocked) && !/fetch failed/i.test(e.message)) throw e;
      await store.save();
      if (e.page) await writeFile(at('data/cache/youtube-blocked.html'), e.page);
      const pause = PAUSES_MIN[blockedInARow++];
      if (pause == null) {
        log(`GIVING UP. Still blocked after pauses of ${PAUSES_MIN.join(', ')} minutes. ${e.message}`);
        return false;
      }
      log(`blocked (${e.message}). Pause ${blockedInARow} of ${PAUSES_MIN.length}, trying again in ${pause} minutes`);
      await sleep(pause * 60_000);
      continue;
    }
    blockedInARow = 0;
    missingInARow = got.heat ? 0 : missingInARow + 1;
    if (missingInARow >= 15) {
      log('GIVING UP. 15 videos in a row had no graph, so YouTube has probably changed its page.');
      await store.save();
      return false;
    }
    store.set(s.videoId, { at: new Date().toISOString().slice(0, 10), ...got });
    const pick = pickStart(got);
    log(`${i + 1}/${todo.length} ${s.year} ${s.artist} - ${s.title}: ${got.heat ? `start ${pick.start}s${pick.flag ? `, ${pick.flag}` : ''}` : `no graph (${got.playable})`}`);
    await store.saveEvery(5);
    i++;
    if (i < todo.length) await sleep(GAP_MS + Math.random() * JITTER_MS);
  }
  await store.save();
  return true;
}

if (!OFFLINE) await fetchAll();

const starts = {};
const counts = { picked: 0, 'no graph': 0, 'flat graph': 0, 'weak peak': 0 };
for (const s of videos) {
  const saved = store.get(s.videoId);
  if (!saved) continue;
  const pick = pickStart(saved);
  starts[s.videoId] = { ...pick, length: saved.length, song: `${s.artist} - ${s.title}` };
  counts[pick.flag ?? 'picked']++;
}
const body = Object.keys(starts)
  .sort()
  .map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(starts[k])}`)
  .join(',\n');
await writeFile(at('data/starts.json'), `{\n${body}\n}\n`);
const missing = videos.length - Object.keys(starts).length;
log(`wrote data/starts.json: ${counts.picked} picked from the graph, ${counts['weak peak']} weak peaks to check, ${counts['flat graph']} flat graphs and ${counts['no graph']} without a graph left at ${DEFAULT_START}s${missing ? `, ${missing} videos not fetched yet` : ''}`);
