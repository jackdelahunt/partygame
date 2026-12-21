// Picks where a song's clip starts from YouTube's "most replayed" graph.
//
// Most of these graphs slope down from start to end as viewers drift off, with bumps where people
// rewind to hear a part again. The bumps are the choruses and big moments. So the picker compares
// each point with its surroundings, about 30 seconds either side, rather than with the whole graph,
// and takes the biggest bump in the first 55% of the video. That is usually the first or second
// chorus. Later bumps are left alone: they are as often a final chorus, a solo or an outro.
// The clip starts where the climb up to the bump begins, a few seconds early, so it leads into the
// chorus instead of joining it halfway through a line.

/** Where clips start when there is nothing better to go on. Matches the game's old fixed start. */
export const DEFAULT_START = 45;

const SKIP_START = 0.08; // everyone watches the opening, so the first 8% always looks hot
const SEARCH_END = 0.55;
const SMOOTH_SECONDS = 4; // either side, so one noisy point can't win
const TREND_SECONDS = 30; // either side, what a bump is measured against
const LEAD_IN_SECONDS = 3;
// Checked by ear against well-known songs: bumps of 3 or more points almost always sit on a chorus.
const FLAT = 2; // a bump smaller than this, on the graph's 0 to 100 scale, is noise
const WEAK = 3; // a bump smaller than this is a guess worth a listen

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const around = (a, i, half) => a.slice(Math.max(0, i - half), i + half + 1);

/**
 * Returns { start, peak, strength, flag }, start and peak in whole seconds. flag is null when the
 * pick looks trustworthy, otherwise a short reason a person should check it: 'no graph',
 * 'flat graph' or 'weak peak'. Without a usable graph, start is DEFAULT_START.
 */
export function pickStart({ length, heat }) {
  if (!heat?.length || !length) return { start: DEFAULT_START, peak: null, strength: null, flag: 'no graph' };
  const n = heat.length;
  const bucket = length / n;
  const smooth = heat.map((_, i) => mean(around(heat, i, Math.max(1, Math.round(SMOOTH_SECONDS / bucket)))));
  const trendHalf = Math.max(2, Math.round(TREND_SECONDS / bucket));
  const bump = smooth.map((v, i) => v - mean(around(smooth, i, trendHalf)));

  let from = Math.max(Math.ceil(n * SKIP_START), Math.ceil(10 / bucket));
  const to = Math.min(Math.floor(n * SEARCH_END), n - 1);
  // The graph slopes down from the opening, which everyone watches. Start looking where that
  // slope bottoms out, so the tail of the opening can't pass for a bump.
  while (from < n * 0.35 && smooth[from + 1] <= smooth[from]) from++;
  if (to <= from) return { start: DEFAULT_START, peak: null, strength: null, flag: 'flat graph' };

  let top = from;
  for (let i = from; i <= to; i++) if (bump[i] > bump[top]) top = i;
  const strength = Math.round(bump[top] * 10) / 10;
  const peak = Math.round((top + 0.5) * bucket);
  if (strength < FLAT || top === from) return { start: DEFAULT_START, peak, strength, flag: 'flat graph' };

  // Walk back down the bump while it keeps falling and stays above half its height.
  let rise = top;
  while (rise > from && bump[rise - 1] >= bump[top] / 2 && bump[rise - 1] <= bump[rise]) rise--;
  const start = Math.max(0, Math.round(rise * bucket - LEAD_IN_SECONDS));
  return { start, peak, strength, flag: strength < WEAK ? 'weak peak' : null };
}
