// Builds per-year UK chart data from Wikipedia's "List of UK top-ten singles in YYYY" pages.
//
// Usage:
//   node scripts/fetch-charts.js                 -> every year from 1970 to last year
//   node scripts/fetch-charts.js 1980-1989 2001  -> ranges and/or single years
//
// The game covers 1970 onwards: that's also the first year with an official UK year-end chart.
//
// Output: data/charts/uk/<year>.json (one file per year). Raw wikitext is cached in
// data/cache/wikipedia/ so re-running only re-parses and never re-downloads.
import { mkdir, writeFile } from 'node:fs/promises';
import { getWikitext } from './lib/wiki.js';
import { ukSongs } from './lib/charts.js';

const ROOT = new URL('../', import.meta.url);
const FIRST_YEAR = 1970;
// One round of the game plays one year, and ten songs is about as long as a round should run.
// Since 1970 the official year-end top 10 fills these slots, so obscure songs never get in.
const SONGS_PER_YEAR = 10;

function parseYears(args) {
  if (!args.length) {
    const last = new Date().getFullYear() - 1; // the current year's year-end chart isn't final yet
    return Array.from({ length: last - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);
  }
  const years = [];
  for (const a of args) {
    const m = a.match(/^(\d{4})(?:-(\d{4}))?$/);
    if (!m) throw new Error(`Bad year argument: ${a}`);
    const from = +m[1], to = +(m[2] ?? m[1]);
    for (let y = from; y <= to; y++) years.push(y);
  }
  return years;
}

/** Heuristic popularity score for songs without an official year-end rank. */
const score = (s) =>
  (s.weeksInTop10 ?? 0) + (s.peak === 1 ? 2 * (s.weeksAtPeak ?? 0) : 0) + (10 - (s.peak ?? 10)) * 0.5;

async function buildYear(year) {
  const page = `List of UK top-ten singles in ${year}`;
  const wt = await getWikitext(page, new URL(`data/cache/wikipedia/uk-top-ten-${year}.wikitext`, ROOT));
  if (!wt) throw new Error(`Page not found: ${page}`);

  const seen = new Set();
  const songs = [];
  for (const s of ukSongs(wt)) {
    // A song "belongs" to the year it peaked in (or the year it has an official year-end rank).
    const peakYear = s.peakDate ? +s.peakDate.slice(0, 4) : null;
    if (peakYear !== year && s.yearEndRank == null) continue;
    const key = `${s.title}|${s.artist}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    songs.push(s);
  }

  songs.sort((a, b) => {
    if (a.yearEndRank != null || b.yearEndRank != null) return (a.yearEndRank ?? 99) - (b.yearEndRank ?? 99);
    return score(b) - score(a);
  });
  songs.splice(SONGS_PER_YEAR);
  songs.forEach((s, i) => {
    s.rank = i + 1;
    s.id = `uk-${year}-${String(i + 1).padStart(3, '0')}`;
  });

  return {
    year,
    chart: 'uk',
    source: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.replaceAll(' ', '_'))}`,
    rankingNote:
      'The official year-end top 10 in order. If Wikipedia is missing a rank, the gap is filled by weeks in the top 10, weeks at number one and peak position.',
    builtAt: new Date().toISOString(),
    songs: songs.map(({ id, rank, ...rest }) => ({ id, rank, ...rest })),
  };
}

const years = parseYears(process.argv.slice(2));
await mkdir(new URL('data/charts/uk/', ROOT), { recursive: true });
for (const year of years) {
  try {
    const data = await buildYear(year);
    await writeFile(new URL(`data/charts/uk/${year}.json`, ROOT), JSON.stringify(data, null, 2) + '\n');
    const official = data.songs.filter((s) => s.yearEndRank != null).length;
    console.log(`${year}: ${data.songs.length} songs (${official} with official year-end rank)`);
  } catch (e) {
    console.error(`${year}: FAILED - ${e.message}`);
    process.exitCode = 1;
  }
}
