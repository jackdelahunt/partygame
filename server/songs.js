// Loads the song lists built by the scripts in scripts/.
// data/songs/ holds the lists from npm run data:songs: UK and US hits scored on charts, YouTube views
// and Deezer. If it's missing, the game falls back to the UK year-end top 10 in data/charts/uk/.
import { readdir, readFile } from 'node:fs/promises';

const DATA = new URL('../data/', import.meta.url);

/** Stable key for a song across re-runs of the data scripts (ranks can shift, titles don't). */
export const songKey = (s) => `${s.artist} - ${s.title}`.toLowerCase().replace(/\s+/g, ' ').trim();

async function readYears(dir) {
  try {
    const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
    return await Promise.all(files.map(async (f) => JSON.parse(await readFile(new URL(f, dir), 'utf8'))));
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

/**
 * Returns Map<year, songs[]>, each song with its YouTube video id or null, best first.
 * The map's `source` says which lists it holds, for the info page.
 */
export async function loadSongs() {
  let videos = {};
  try {
    videos = JSON.parse(await readFile(new URL('youtube.json', DATA), 'utf8'));
  } catch {
    console.warn('data/youtube.json not found, every song will show as a title card');
  }
  let lists = await readYears(new URL('songs/', DATA));
  let source = 'UK and US hits';
  if (!lists.length) {
    lists = await readYears(new URL('charts/uk/', DATA));
    source = 'UK best-sellers';
  }
  if (!lists.length) throw new Error('No song data. Run npm run data:songs first.');
  const years = new Map();
  for (const { year, songs } of lists) {
    years.set(
      year,
      songs.map((s) => ({
        id: s.id,
        rank: s.rank,
        title: s.title,
        artist: s.artist,
        score: s.score ?? null,
        videoId: videos[songKey(s)]?.videoId ?? null,
      })),
    );
  }
  years.source = source;
  return years;
}
