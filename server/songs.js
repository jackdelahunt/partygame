// Loads the song database built by the scripts in scripts/.
import { readdir, readFile } from 'node:fs/promises';

const DATA = new URL('../data/', import.meta.url);

/** Stable key for a song across re-runs of the data scripts (ranks can shift, titles don't). */
export const songKey = (s) => `${s.artist} - ${s.title}`.toLowerCase().replace(/\s+/g, ' ').trim();

/** Returns Map<year, songs[]>, each song with its YouTube video id or null. */
export async function loadSongs() {
  let videos = {};
  try {
    videos = JSON.parse(await readFile(new URL('youtube.json', DATA), 'utf8'));
  } catch {
    console.warn('data/youtube.json not found, every song will show as a title card');
  }
  const dir = new URL('charts/uk/', DATA);
  const years = new Map();
  for (const f of (await readdir(dir)).filter((f) => f.endsWith('.json')).sort()) {
    const { year, songs } = JSON.parse(await readFile(new URL(f, dir), 'utf8'));
    years.set(
      year,
      songs.map((s) => ({
        id: s.id,
        rank: s.rank,
        title: s.title,
        artist: s.artist,
        videoId: videos[songKey(s)]?.videoId ?? null,
      })),
    );
  }
  if (!years.size) throw new Error('No chart data in data/charts/uk. Run npm run data:charts first.');
  return years;
}
