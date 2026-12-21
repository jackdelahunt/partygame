// Where each song's clip starts. Three files feed it, all keyed by YouTube video id:
//   data/starts.json         picked from YouTube's "most replayed" graph by npm run data:starts
//   data/starts-manual.json  picked by hand on the review page (/review), these win
//   data/skips.json          how often the host skipped ahead in a song during a real game
// A song with neither keeps the game's default start (TIMING.clipStartSeconds).
import { readFile } from 'node:fs/promises';
import { openStore } from '../scripts/lib/store.js';

const DATA = new URL('../data/', import.meta.url);

async function readJson(name, fallback) {
  try {
    return JSON.parse(await readFile(new URL(name, DATA), 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return fallback;
    throw e;
  }
}

export async function openStarts() {
  const auto = await readJson('starts.json', {});
  const manual = await openStore(new URL('starts-manual.json', DATA));
  const skips = await openStore(new URL('skips.json', DATA));
  if (!Object.keys(auto).length) console.warn('data/starts.json not found, clips start at the default point. Run npm run data:starts to pick better ones.');

  const startFor = (videoId) => manual.get(videoId)?.start ?? auto[videoId]?.start ?? null;

  return {
    startFor,

    /** Sets `start` on every song in the year lists. */
    apply(years) {
      for (const list of years.values()) for (const s of list) s.start = s.videoId ? startFor(s.videoId) : null;
    },

    /** Saves a start picked by hand, or with start null goes back to the automatic one. */
    async setManual(years, videoId, start, song) {
      if (start == null) manual.delete(videoId);
      else manual.set(videoId, { start: Math.max(0, Math.round(start)), song, at: new Date().toISOString().slice(0, 10) });
      await manual.save();
      this.apply(years);
    },

    async recordSkip(song) {
      if (!song?.videoId) return;
      const was = skips.get(song.videoId);
      skips.set(song.videoId, { song: `${song.artist} - ${song.title}`, skips: (was?.skips ?? 0) + 1, last: new Date().toISOString().slice(0, 10) });
      await skips.save();
    },

    /** Everything the review page shows, year by year. */
    async reviewData(years) {
      const graphs = await readJson('lookups/youtube-heatmap.json', {});
      return [...years.entries()]
        .sort(([a], [b]) => a - b)
        .map(([year, list]) => ({
          year,
          songs: [...list]
            .sort((a, b) => a.rank - b.rank)
            .map((s) => {
              const a = auto[s.videoId];
              const g = graphs[s.videoId];
              return {
                year,
                rank: s.rank,
                artist: s.artist,
                title: s.title,
                videoId: s.videoId,
                start: s.videoId ? startFor(s.videoId) : null,
                auto: a ? { start: a.start, peak: a.peak, flag: a.flag } : null,
                manual: manual.get(s.videoId)?.start ?? null,
                skips: skips.get(s.videoId)?.skips ?? 0,
                length: g?.length ?? a?.length ?? null,
                heat: g?.heat ?? null,
              };
            }),
        }));
    },
  };
}
