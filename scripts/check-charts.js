// Sanity-checks data/charts/uk/*.json and prints anything suspicious.
// Usage: node scripts/check-charts.js
import { readdir, readFile } from 'node:fs/promises';

const dir = new URL('../data/charts/uk/', import.meta.url);
const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
let problems = 0;
let noArticle = 0; // songs with no Wikipedia article: fine, but Wikidata can't find their video
const warn = (msg) => { problems++; console.log(msg); };

for (const f of files) {
  const { year, songs } = JSON.parse(await readFile(new URL(f, dir), 'utf8'));
  if (songs.length !== 10) warn(`${year}: ${songs.length} songs instead of 10`);
  const ranks = songs.map((s) => s.yearEndRank).filter((r) => r != null).sort((a, b) => a - b);
  if (year >= 1970 && ranks.join() !== '1,2,3,4,5,6,7,8,9,10') warn(`${year}: year-end ranks found = [${ranks}]`);
  for (const s of songs.slice(0, 20)) {
    const missing = ['title', 'artist', 'peak', 'peakDate', 'weeksInTop10'].filter((k) => s[k] == null || s[k] === '');
    if (missing.length) warn(`${year} #${s.rank} "${s.title}" - ${s.artist}: missing ${missing.join(', ')}`);
    if (!s.wikiTitle) noArticle++;
    if (/[[\]{}|<>]/.test(s.title + s.artist)) warn(`${year} #${s.rank}: leftover markup in "${s.title}" - ${s.artist}`);
  }
}
console.log(`(info) ${noArticle} top-20 songs have no Wikipedia article`);
console.log(problems ? `\n${problems} problem(s) across ${files.length} years` : `All ${files.length} years look good`);
