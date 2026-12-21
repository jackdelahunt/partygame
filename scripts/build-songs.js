// Builds each year's song list from UK and US charts, Deezer popularity, YouTube views and release dates.
//
// Usage: node scripts/build-songs.js [--offline] [--years 1990-1995] [--no-youtube] [--ireland] [--trial]
//   --offline      use only what's already saved, never go online
//   --years A-B    only look things up for these years (the pool is still read in full)
//   --no-youtube   skip YouTube searches, years without views score on charts and Deezer only
//   --ireland      add the Irish charts: number ones for every year, the full top 10 where Wikipedia has it
//   --trial        write the lists to data/cache/trial/ and compare them with data/songs/, leaving the
//                  game's lists and data/youtube.json alone. Lookups are still saved as usual.
//
// Stages, in order:
//   1 pool      every song in the UK top 10 and the US year-end top 100, merged across pages
//   2 deezer    Deezer's popularity rank for every song in the pool
//   3 released  each candidate's release date from the infobox on its Wikipedia page
//   4 youtube   views and a video for each year's shortlist
//   5 score     the final ranking per year, with data/curation.json applied last
//
// Every lookup is saved in data/lookups/ the moment it arrives, and nothing saved there is fetched
// again. Re-running carries on where the last run stopped. Settings live in data/scoring.json.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { getWikitext, politeFetch, plain, splitTopLevel } from './lib/wiki.js';
import { ukSongs, usSongs, ieNumberOnes, ieTopTen } from './lib/charts.js';
import { openStore } from './lib/store.js';
import { matchKey, mainArtist, mainTitle, artistMatch, titleMatch } from './lib/text.js';
import { search, embeddable, rankResults, isTheSong, searchQuery, Blocked } from './lib/youtube.js';
import { songKey } from '../server/songs.js';

const ROOT = new URL('../', import.meta.url);
const at = (p) => new URL(p, ROOT);
const config = JSON.parse(await readFile(at('data/scoring.json'), 'utf8'));
const curation = JSON.parse(await readFile(at('data/curation.json'), 'utf8')).years ?? {};
const { firstYear: FIRST, lastYear: LAST } = config;

const args = process.argv.slice(2);
const OFFLINE = args.includes('--offline');
const NO_YOUTUBE = OFFLINE || args.includes('--no-youtube');
const yearsArg = args[args.indexOf('--years') + 1]?.match(/^(\d{4})(?:-(\d{4}))?$/);
const ONLY = args.includes('--years') && yearsArg ? [+yearsArg[1], +(yearsArg[2] ?? yearsArg[1])] : [FIRST, LAST];
const inScope = (y) => y >= ONLY[0] && y <= ONLY[1];
const IRELAND = args.includes('--ireland');
const TRIAL = args.includes('--trial');
const OUT = TRIAL ? 'data/cache/trial/songs/' : 'data/songs/';
// Years with a full Irish top 10 page on Wikipedia. 2016's page lists only a handful of songs.
const IE_TOP_TEN_YEARS = new Set([2007, 2008, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a);
const yearOf = (date) => (date ? +date.slice(0, 4) : null);
const minOf = (a, b) => (a == null ? b : b == null ? a : a < b ? a : b);

// ---- 1 pool ------------------------------------------------------------------------------------

async function chartPage(title, file) {
  if (OFFLINE) {
    try {
      return await readFile(at(`data/cache/wikipedia/${file}`), 'utf8');
    } catch {
      return null;
    }
  }
  return getWikitext(title, at(`data/cache/wikipedia/${file}`));
}

async function buildPool() {
  const pool = new Map();
  const entry = (artist, title) => {
    const key = matchKey(artist, title);
    if (!pool.has(key)) pool.set(key, { key, artist, title, wikiTitles: new Set(), uk: null, us: [], ie: null, firstUk: null, firstUs: null, firstIe: null });
    return pool.get(key);
  };
  // Next year's pages too, so a song from late in the last year gets its whole chart run.
  for (let y = FIRST; y <= LAST + 1; y++) {
    const ukText = await chartPage(`List of UK top-ten singles in ${y}`, `uk-top-ten-${y}.wikitext`);
    let ukCount = 0;
    for (const s of ukText ? ukSongs(ukText) : []) {
      const e = entry(s.artist, s.title);
      if (s.wikiTitle) e.wikiTitles.add(s.wikiTitle);
      const first = minOf(s.entered, s.peakDate) ?? `${y}-01-01`;
      e.firstUk = minOf(e.firstUk, first);
      const uk = (e.uk ??= { peak: 99, weeksAtPeak: 0, weeksInTop10: 0 });
      if (s.peak != null && s.peak < uk.peak) Object.assign(uk, { peak: s.peak, weeksAtPeak: s.weeksAtPeak ?? 0 });
      else if (s.peak === uk.peak) uk.weeksAtPeak = Math.max(uk.weeksAtPeak, s.weeksAtPeak ?? 0);
      uk.weeksInTop10 = Math.max(uk.weeksInTop10, s.weeksInTop10 ?? 0);
      ukCount++;
    }
    const usText = await chartPage(`Billboard Year-End Hot 100 singles of ${y}`, `us-year-end-${y}.wikitext`);
    const us = usText ? usSongs(usText) : [];
    for (const s of us) {
      const e = entry(s.artist, s.title);
      if (s.wikiTitle) e.wikiTitles.add(s.wikiTitle);
      e.us.push({ year: y, pos: s.pos });
      e.firstUs = minOf(e.firstUs, y);
    }
    let ieCount = 0;
    if (IRELAND) {
      // Number ones for every year, then the year's whole top 10 where Wikipedia has a page for it.
      const n1Text = await chartPage(`List of number-one singles of ${y} (Ireland)`, `ie-number-ones-${y}.wikitext`);
      const t10Text = IE_TOP_TEN_YEARS.has(y) ? await chartPage(`List of top 10 singles in ${y} (Ireland)`, `ie-top-ten-${y}.wikitext`) : null;
      const rows = [
        ...(n1Text ? ieNumberOnes(n1Text) : []).map((s) => ({ ...s, peak: 1 })),
        ...(t10Text ? ieTopTen(t10Text) : []).map((s) => ({ ...s, weeks: 0 })),
      ];
      for (const s of rows) {
        const e = entry(s.artist, s.title);
        if (s.wikiTitle) e.wikiTitles.add(s.wikiTitle);
        e.firstIe = minOf(e.firstIe, y);
        const ie = (e.ie ??= { peak: 99, weeksAtPeak: 0 });
        if (s.peak != null && s.peak < ie.peak) ie.peak = s.peak;
        if (s.peak === 1) ie.weeksAtPeak += s.weeks;
        ieCount++;
      }
    }
    log(`charts ${y}: ${ukCount} UK top 10 rows, ${us.length} US year-end rows${IRELAND ? `, ${ieCount} Irish rows` : ''}`);
  }
  // The same song under a shorter artist name, like "Nilsson" and "Harry Nilsson", becomes one entry.
  const byTitle = new Map();
  for (const e of pool.values()) {
    const t = e.key.split('|')[1];
    if (!byTitle.has(t)) byTitle.set(t, []);
    byTitle.get(t).push(e);
  }
  for (const group of byTitle.values()) {
    for (const a of group) {
      for (const b of group) {
        if (a === b || !pool.has(a.key) || !pool.has(b.key)) continue;
        const [an, bn] = [a.key.split('|')[0], b.key.split('|')[0]];
        // b is the surname alone, a is first name and surname: fold b into a. Duets stay apart.
        if (bn.includes(' ') || an.split(' ').length !== 2 || !an.endsWith(` ${bn}`)) continue;
        b.wikiTitles.forEach((t) => a.wikiTitles.add(t));
        a.firstUk = minOf(a.firstUk, b.firstUk);
        a.firstUs = minOf(a.firstUs, b.firstUs);
        a.us.push(...b.us);
        a.firstIe = minOf(a.firstIe, b.firstIe);
        if (b.ie && (!a.ie || b.ie.peak < a.ie.peak)) a.ie = b.ie;
        if (b.uk && (!a.uk || b.uk.peak < a.uk.peak)) a.uk = { ...b.uk, weeksInTop10: Math.max(b.uk.weeksInTop10, a.uk?.weeksInTop10 ?? 0) };
        else if (b.uk) a.uk.weeksInTop10 = Math.max(a.uk.weeksInTop10, b.uk.weeksInTop10);
        pool.delete(b.key);
      }
    }
  }
  for (const e of pool.values()) {
    e.chartYear = minOf(minOf(yearOf(e.firstUk), e.firstUs), e.firstIe);
    e.bestUs = e.us.length ? Math.min(...e.us.map((u) => u.pos)) : null;
    e.ukPoints = e.uk ? e.uk.weeksInTop10 + (e.uk.peak === 1 ? 2 * e.uk.weeksAtPeak : 0) + (10 - Math.min(e.uk.peak, 10)) * 0.5 : 0;
  }
  return pool;
}

// ---- 2 deezer ----------------------------------------------------------------------------------

const deezerStore = await openStore(at('data/lookups/deezer.json'));
let lastDeezer = 0;

async function deezerSearch(q) {
  if (deezerStore.has(q)) return deezerStore.get(q);
  if (OFFLINE) return null;
  for (let attempt = 0; ; attempt++) {
    const wait = lastDeezer + 150 - Date.now(); // Deezer allows 50 requests every 5 seconds
    if (wait > 0) await sleep(wait);
    lastDeezer = Date.now();
    try {
      const res = await fetch('https://api.deezer.com/search?' + new URLSearchParams({ q, limit: '10' }));
      const j = await res.json();
      if (j.error) throw new Error(`Deezer error ${j.error.code}: ${j.error.message}`);
      const hits = (j.data ?? []).map((t) => ({ id: t.id, title: t.title, artist: t.artist?.name ?? '', rank: t.rank, album: t.album?.title ?? '' }));
      deezerStore.set(q, { at: new Date().toISOString().slice(0, 10), hits });
      await deezerStore.saveEvery(50);
      return deezerStore.get(q);
    } catch (e) {
      if (attempt >= 4) throw e;
      await sleep(5000 * (attempt + 1));
    }
  }
}

/** The best Deezer rank among hits that are this song by this artist, or null. */
async function deezerRank(song) {
  const queries = [`artist:"${mainArtist(song.artist)}" track:"${mainTitle(song.title)}"`, `${mainArtist(song.artist)} ${mainTitle(song.title)}`];
  for (const q of queries) {
    const r = await deezerSearch(q);
    if (!r) return null;
    const ranks = r.hits.filter((h) => titleMatch(song.title, h.title) && artistMatch(song.artist, h.artist) >= 0.5).map((h) => h.rank);
    if (ranks.length) return Math.max(...ranks);
  }
  return null;
}

// ---- 3 released --------------------------------------------------------------------------------

const wikiStore = await openStore(at('data/lookups/wikipedia.json'));

/** Each song infobox on a page, with its artist and released fields as written. */
function infoboxes(text) {
  const boxes = [];
  const re = /\{\{\s*Infobox (?:song|single)\b/gi;
  let m;
  while ((m = re.exec(text))) {
    let depth = 0, i = m.index;
    for (; i < text.length - 1; i++) {
      if (text[i] === '{' && text[i + 1] === '{') depth++, i++;
      else if (text[i] === '}' && text[i + 1] === '}' && --depth === 0) break;
      else if (text[i] === '}' && text[i + 1] === '}') i++;
    }
    const params = {};
    for (const part of splitTopLevel(text.slice(m.index + 2, i - 1), '|').slice(1)) {
      const eq = part.indexOf('=');
      if (eq > 0) params[part.slice(0, eq).trim().toLowerCase()] = part.slice(eq + 1).trim();
    }
    boxes.push({ artist: params.artist ?? '', released: params.released ?? '', type: params.type ?? '' });
  }
  return boxes;
}

/** Saves the infoboxes of the pages not looked up yet, 20 pages per request. */
async function fetchPages(titles) {
  const todo = [...new Set(titles)].filter((t) => !wikiStore.has(t));
  if (OFFLINE || !todo.length) return;
  log(`released: fetching ${todo.length} Wikipedia pages`);
  for (let i = 0; i < todo.length; i += 20) {
    const batch = todo.slice(i, i + 20);
    const url = 'https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', redirects: '1', format: 'json', formatversion: '2', titles: batch.join('|') });
    const j = await (await politeFetch(url)).json();
    const follow = (list, t) => list?.find((x) => x.from === t)?.to ?? t;
    for (const t of batch) {
      const final = follow(j.query.redirects, follow(j.query.normalized, t));
      const page = j.query.pages.find((p) => p.title === final);
      const text = page?.revisions?.[0]?.slots?.main?.content;
      wikiStore.set(t, { at: new Date().toISOString().slice(0, 10), page: final, boxes: text ? infoboxes(text) : [], missing: !text });
    }
    await wikiStore.save();
  }
}

/** The earliest year in an infobox's released field, ignoring dates inside references. */
function releasedYear(value) {
  const v = value.replace(/<ref[^>]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '').replace(/\{\{\s*cite[\s\S]*?\}\}/gi, '');
  const years = [...v.matchAll(/\b(19[0-9]{2}|20[0-9]{2})\b/g)].map((m) => +m[1]);
  return years.length ? Math.min(...years) : null;
}

/** Release year from the song's Wikipedia infobox for this artist's version, or null. */
function releaseYear(song) {
  let best = null;
  for (const t of song.wikiTitles) {
    for (const box of wikiStore.get(t)?.boxes ?? []) {
      if (artistMatch(song.artist, plain(box.artist)) < 0.5) continue;
      best = minOf(best, releasedYear(box.released));
    }
  }
  return best;
}

/** Puts a song in the year it came out. A song that charted 2 or more years after release drops out. */
function assignYear(song) {
  const rel = releaseYear(song);
  song.released = rel;
  if (rel != null && rel <= song.chartYear - 2) {
    song.year = null;
    song.dropped = `released ${rel}, charted ${song.chartYear}`;
  } else if (rel != null && rel <= song.chartYear) song.year = rel;
  else song.year = song.chartYear; // no infobox for this version, or a date later than the chart run
}

// ---- 4 youtube ---------------------------------------------------------------------------------

const ytStore = await openStore(at('data/lookups/youtube.json'));
const embedStore = await openStore(at('data/lookups/youtube-embed.json'));
const videoFile = at('data/youtube.json');
const videos = JSON.parse(await readFile(videoFile, 'utf8'));
const ytLookup = (song) => ytStore.get(searchQuery(song));

const YT_GAP_MS = 6000;
const YT_JITTER_MS = 4000;
// Pauses after a bot check, in minutes. Short blocks clear in a few minutes. If YouTube still blocks
// after all of these, about 1.5 hours in a row, the run gives up.
const YT_PAUSES_MIN = [2, 5, 10, 20, 20, 20];

async function isEmbeddable(id) {
  if (!embedStore.has(id)) {
    embedStore.set(id, await embeddable(id));
    await embedStore.saveEvery(10);
  }
  return embedStore.get(id);
}

const YT_FILTERED_WORDS = /\b(sex|sexy|cum|porn|nude|naked)\b/gi;

/** Other wordings to try when YouTube returns an empty page for a query. */
function fallbackQueries(query) {
  const out = [`${query} official`];
  const cleaned = query.replace(YT_FILTERED_WORDS, '').replace(/\s+/g, ' ').trim();
  if (cleaned !== query) out.push(cleaned);
  return out;
}

/** Searches YouTube for each song not searched yet. Pauses at a bot check, gives up if it keeps blocking. */
async function fetchYoutube(songs) {
  const todo = songs.filter((s) => !ytLookup(s));
  log(`youtube: ${songs.length - todo.length} of ${songs.length} shortlisted songs already searched, ${todo.length} to go`);
  let blockedInARow = 0;
  let emptyInARow = 0;
  for (let i = 0; i < todo.length; ) {
    const s = todo[i];
    let results;
    try {
      results = await search(searchQuery(s));
      // Logged-out YouTube returns an empty page for some words, such as "sex". Try other wordings.
      for (const q of fallbackQueries(searchQuery(s))) {
        if (results.length) break;
        await sleep(YT_GAP_MS);
        results = await search(q);
        if (results.length) log(`youtube: "${searchQuery(s)}" was empty, used "${q}"`);
      }
    } catch (e) {
      if (!(e instanceof Blocked) && !/fetch failed/i.test(e.message)) throw e;
      await saveAll();
      if (e.page) await writeFile(at('data/cache/youtube-blocked.html'), e.page);
      const pause = YT_PAUSES_MIN[blockedInARow++];
      if (pause == null) {
        log(`youtube: GIVING UP. Still blocked after pauses of ${YT_PAUSES_MIN.join(', ')} minutes. ${e.message}`);
        return false;
      }
      log(`youtube: blocked (${e.message}). Pause ${blockedInARow} of ${YT_PAUSES_MIN.length}, trying again in ${pause} minutes`);
      await sleep(pause * 60_000);
      continue;
    }
    blockedInARow = 0;
    emptyInARow = results.length ? 0 : emptyInARow + 1;
    if (emptyInARow >= 10) {
      log('youtube: GIVING UP. 10 searches in a row came back empty, so YouTube has probably changed its page.');
      await saveAll();
      return false;
    }
    if (!results.length) {
      // An empty page is a hiccup, not an answer: don't save it, so the next run tries again.
      log(`youtube ${i + 1}/${todo.length} ${s.year} ${s.artist} - ${s.title}: empty results page, will retry on the next run`);
      i++;
      await sleep(YT_GAP_MS + Math.random() * YT_JITTER_MS);
      continue;
    }
    ytStore.set(searchQuery(s), { at: new Date().toISOString().slice(0, 10), results });
    const views = youtubeViews(s);
    log(`youtube ${i + 1}/${todo.length} ${s.year} ${s.artist} - ${s.title}: ${views ? `${views.toLocaleString()} views` : 'no matching upload'}`);
    await ytStore.saveEvery(5);
    i++;
    if (i < todo.length) await sleep(YT_GAP_MS + Math.random() * YT_JITTER_MS);
  }
  return true;
}

/** Views of the song's most watched upload that really is this song. */
function youtubeViews(song) {
  const r = ytLookup(song);
  if (!r) return null;
  const views = r.results.filter((v) => isTheSong(v, song)).map((v) => v.views);
  return views.length ? Math.max(...views) : 0;
}

/** Keeps a video picked earlier, or picks the best embeddable search result. */
async function chooseVideo(song) {
  const key = songKey(song);
  const have = videos[key];
  if (have?.videoId) return;
  const r = ytLookup(song);
  if (!r || OFFLINE) return;
  for (const v of rankResults(r.results, song).slice(0, 3)) {
    if (await isEmbeddable(v.videoId)) {
      videos[key] = { year: song.year, title: song.title, artist: song.artist, videoId: v.videoId, source: 'search', videoTitle: v.title, channel: v.channel, searchedAt: r.at };
      return;
    }
  }
}

// ---- 5 score -----------------------------------------------------------------------------------

/** Each value's place among the others from 0 (lowest) to 1 (highest). Ties share a place. */
function percentiles(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = values.length;
  return values.map((v) => {
    if (n < 2) return 1;
    const below = sorted.findIndex((x) => x >= v);
    const equal = sorted.filter((x) => x === v).length;
    return (below + (equal - 1) / 2) / (n - 1);
  });
}

/**
 * A song's Irish chart value from 0 to 1. A number one gets 0.7, plus up to 0.3 more for 6 or more weeks
 * there. A top 10 peak below that gets up to 0.54. Before 2007 Wikipedia only lists number ones, so in
 * those years a lower Irish peak counts as nothing.
 */
function irishPoints(s) {
  if (!s.ie) return 0;
  if (s.ie.peak === 1) return 0.7 + (0.3 * Math.min(s.ie.weeksAtPeak, 6)) / 6;
  return s.ie.peak <= 10 ? (0.6 * (11 - s.ie.peak)) / 10 : 0;
}

/** Scores a year's songs on charts and Deezer, with YouTube too when `withYoutube`. Highest first. */
function scoreYear(songs, withYoutube) {
  const w = config.weights;
  const maxUk = Math.max(1, ...songs.map((s) => s.ukPoints));
  const chartRaw = songs.map((s) => {
    const uk = s.ukPoints / maxUk;
    const us = s.bestUs ? (101 - s.bestUs) / 100 : 0;
    const [best, ...rest] = [uk, us, irishPoints(s)].sort((a, b) => b - a);
    return best + config.bothCountriesBonus * (rest[0] + rest[1]);
  });
  const charts = percentiles(chartRaw);
  const deezer = percentiles(songs.map((s) => s.deezer ?? 0));
  const youtube = withYoutube ? percentiles(songs.map((s) => s.views ?? 0)) : null;
  songs.forEach((s, i) => {
    s.parts = { charts: charts[i], deezer: deezer[i], youtube: youtube?.[i] ?? null };
    s.score = withYoutube ? w.charts * charts[i] + w.youtube * youtube[i] + w.deezer * deezer[i] : (w.charts * charts[i] + w.deezer * deezer[i]) / (w.charts + w.deezer);
  });
  return [...songs].sort((a, b) => b.score - a.score);
}

const byYear = (songs, pick) => {
  const m = new Map();
  for (const s of songs) {
    const y = pick(s);
    if (y == null || y < FIRST || y > LAST) continue;
    if (!m.has(y)) m.set(y, []);
    m.get(y).push(s);
  }
  return m;
};

async function saveAll() {
  await deezerStore.save();
  await wikiStore.save();
  await ytStore.save();
  await embedStore.save();
}

/**
 * Compares the trial lists with the game's lists in data/songs/ and writes the differences to
 * data/cache/trial/report.md: per year, which songs come in and which drop out, then every Irish
 * number one that still isn't in its year's top 10, and why.
 */
async function compareWithGame() {
  const lines = ['# Trial compared with the game lists', ''];
  const label = (s) => `${s.artist} - ${s.title}`;
  let changedYears = 0, swaps = 0, irishOnlyIn = 0;
  const missed = [];
  for (const y of [...years.keys()].sort((a, b) => a - b)) {
    let game;
    try {
      game = JSON.parse(await readFile(at(`data/songs/${y}.json`), 'utf8')).songs;
    } catch {
      continue;
    }
    const trial = JSON.parse(await readFile(at(`${OUT}${y}.json`), 'utf8')).songs;
    const keyOf = (s) => matchKey(s.artist, s.title);
    const gameKeys = new Set(game.map(keyOf));
    const trialKeys = new Set(trial.map(keyOf));
    const ins = trial.filter((s) => !gameKeys.has(keyOf(s)));
    const outs = game.filter((s) => !trialKeys.has(keyOf(s)));
    const topChanged = keyOf(trial[0]) !== keyOf(game[0]);
    if (ins.length || topChanged) {
      changedYears++;
      swaps += ins.length;
      lines.push(`## ${y}`);
      if (topChanged) lines.push(`Number one: ${label(game[0])} becomes ${label(trial[0])}`);
      for (const s of ins) {
        const irishOnly = s.ie && !s.uk && !s.us;
        if (irishOnly) irishOnlyIn++;
        lines.push(`- In at ${s.rank}: ${label(s)} (Irish peak ${s.ie?.peak ?? '-'}${irishOnly ? ', Irish chart only' : ''})`);
      }
      for (const s of outs) lines.push(`- Out from ${s.rank}: ${label(s)}`);
      lines.push('');
    }
    // Irish number ones from this year that the trial still leaves out.
    const ranked = scoreYear(years.get(y), false);
    for (const s of years.get(y)) {
      if (s.ie?.peak !== 1 || trialKeys.has(s.key)) continue;
      const place = ranked.indexOf(s) + 1;
      const why = !s.uk && !s.bestUs ? 'Irish chart only' : 'also charted in the UK or US';
      missed.push(`- ${y} ${label(s)}: ${s.ie.weeksAtPeak} weeks at number one, ${why}, ${place} of ${ranked.length} before YouTube, Deezer rank ${s.deezer ?? 'not found'}`);
    }
  }
  lines.splice(2, 0, `${changedYears} years change. ${swaps} songs come in, ${irishOnlyIn} of them only charted in Ireland.`, '');
  lines.push('## Irish number ones still left out', '', ...missed, '');
  await writeFile(at('data/cache/trial/report.md'), lines.join('\n'));
  log(`trial: ${changedYears} years change, ${swaps} songs come in (${irishOnlyIn} Irish chart only). Report in data/cache/trial/report.md`);
}

// ---- run ---------------------------------------------------------------------------------------

log(OFFLINE ? 'Offline: using saved lookups only' : `Looking things up for ${ONLY[0]} to ${ONLY[1]}`);
const pool = [...(await buildPool()).values()].filter((s) => s.chartYear != null && s.chartYear >= FIRST - 1 && s.chartYear <= LAST + 1);
log(`pool: ${pool.length} songs`);

// Deezer for every song that could land in a year in scope.
const deezerTodo = pool.filter((s) => inScope(s.chartYear) || inScope(s.chartYear - 1));
let done = 0;
for (const s of deezerTodo) {
  s.deezer = await deezerRank(s);
  if (++done % 500 === 0) log(`deezer: ${done} of ${deezerTodo.length}`);
}
for (const s of pool) s.deezer ??= null;
await deezerStore.save();
log(`deezer: ${deezerTodo.filter((s) => s.deezer != null).length} of ${deezerTodo.length} songs found`);

// Release dates for each year's leaders. Moving songs between years changes who leads, so repeat until stable.
for (let round = 0; round < 5; round++) {
  pool.forEach(assignYear);
  const wanted = [];
  for (const [y, songs] of byYear(pool, (s) => s.year)) {
    if (inScope(y)) for (const s of scoreYear(songs, false).slice(0, config.releaseLookups)) wanted.push(...s.wikiTitles);
  }
  const before = wikiStore.size;
  await fetchPages(wanted);
  if (wikiStore.size === before) break;
}
pool.forEach(assignYear);
const years = byYear(pool, (s) => s.year);
log(`released: ${pool.filter((s) => s.released != null).length} songs dated from Wikipedia, ${pool.filter((s) => s.dropped).length} dropped as reissues or late chart runs`);

// YouTube for each year's shortlist, oldest year first, so a stopped run leaves whole years done.
const shortlists = new Map();
for (const [y, songs] of years) shortlists.set(y, scoreYear(songs, false).slice(0, config.shortlist));

// --explain YEAR prints that year's 40 best songs on charts and Deezer, and the songs that moved out.
const explain = +args[args.indexOf('--explain') + 1];
if (args.includes('--explain')) {
  const pad = (v, n) => String(v ?? '-').padStart(n);
  console.log(`\n${explain}: first score on charts and Deezer. Shortlist is the top ${config.shortlist}.`);
  console.log(' #  score chart deezer  UK peak/wks  US pos  released  chart year  song');
  scoreYear(years.get(explain) ?? [], false)
    .slice(0, 40)
    .forEach((s, i) =>
      console.log(`${pad(i + 1, 2)}  ${pad(Math.round(s.score * 100), 5)} ${pad(Math.round(s.parts.charts * 100), 5)} ${pad(s.deezer, 7)}  ${pad(s.uk ? `${s.uk.peak}/${s.uk.weeksInTop10}` : null, 11)}  ${pad(s.bestUs, 6)}  ${pad(s.released, 8)}  ${pad(s.chartYear, 10)}  ${s.artist} - ${s.title}`),
    );
  const left = pool.filter((s) => s.chartYear === explain && s.year !== explain);
  console.log(`\nCharted in ${explain} but counted elsewhere:`);
  for (const s of left) console.log(`  ${s.artist} - ${s.title}: ${s.dropped ?? `released ${s.released}`}`);
  process.exit(0);
}
let youtubeOk = true;
if (!NO_YOUTUBE) {
  const todo = [...shortlists].filter(([y]) => inScope(y)).sort(([a], [b]) => a - b).flatMap(([, list]) => list);
  youtubeOk = await fetchYoutube(todo);
  await saveAll();
}

// Final scores. A year scores on YouTube only once its whole shortlist has views.
await mkdir(at(OUT), { recursive: true });
const summary = [];
for (const y of [...years.keys()].sort((a, b) => a - b)) {
  const fix = curation[y] ?? {};
  const keyOf = (txt) => {
    const [artist, ...rest] = txt.split(' - ');
    return matchKey(artist, rest.join(' - '));
  };
  const exclude = new Set((fix.exclude ?? []).map(keyOf));
  const include = new Set((fix.include ?? []).map(keyOf));
  let list = shortlists.get(y).filter((s) => !exclude.has(s.key));
  for (const s of years.get(y)) if (include.has(s.key) && !list.includes(s)) list.push(s);
  for (const s of list) s.views = youtubeViews(s);
  const withYoutube = list.every((s) => s.views != null);
  list = scoreYear(list, withYoutube);
  const forced = list.filter((s) => include.has(s.key));
  const top = list.filter((s) => !include.has(s.key)).slice(0, Math.max(0, config.songsPerYear - forced.length));
  list = [...forced, ...top].sort((a, b) => b.score - a.score);
  for (const s of list) await chooseVideo(s);

  const pct = (v) => (v == null ? null : Math.round(v * 100));
  await writeFile(
    at(`${OUT}${y}.json`),
    JSON.stringify(
      {
        year: y,
        scoredOn: withYoutube ? 'charts, YouTube and Deezer' : 'charts and Deezer only, YouTube views still missing',
        songs: list.map((s, i) => ({
          id: `${y}-${String(i + 1).padStart(2, '0')}`,
          rank: i + 1,
          title: s.title,
          artist: s.artist,
          score: pct(s.score),
          parts: { charts: pct(s.parts.charts), youtube: pct(s.parts.youtube), deezer: pct(s.parts.deezer) },
          released: s.released,
          chartYear: s.chartYear,
          uk: s.uk ? { peak: s.uk.peak, weeksInTop10: s.uk.weeksInTop10, firstDate: s.firstUk } : null,
          us: s.bestUs ? { pos: s.bestUs, years: s.us.map((u) => u.year) } : null,
          ...(IRELAND ? { ie: s.ie ? { peak: s.ie.peak, weeksAtNumberOne: s.ie.weeksAtPeak || undefined } : null } : {}),
          youtubeViews: s.views,
          deezerRank: s.deezer,
        })),
      },
      null,
      2,
    ) + '\n',
  );
  summary.push(`${y}${withYoutube ? '' : '*'} ${list.slice(0, 3).map((s) => `${s.artist} - ${s.title}`).join(' | ')}`);
}
if (!TRIAL) await writeFile(videoFile, JSON.stringify(videos, null, 2) + '\n');
await saveAll();
if (TRIAL) await compareWithGame();
log(`score: wrote data/songs for ${years.size} years. * means no YouTube views yet.\n${summary.join('\n')}`);
if (!youtubeOk) {
  console.error('\nYouTube kept blocking, so the run stopped early. Everything found so far is saved, and the next run carries on from there.');
  process.exitCode = 2;
}
