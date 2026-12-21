import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickStart, DEFAULT_START } from '../scripts/lib/starts.js';

/**
 * A 200-second graph like the real ones: a spike at the opening, a slow slide down as viewers
 * drift off, and bumps of { at, height } seconds and points.
 */
function graph(...bumps) {
  return Array.from({ length: 100 }, (_, i) => {
    const t = i * 2 + 1;
    const opening = Math.max(0, 100 - t * 4);
    const slide = 50 - t * 0.15;
    const extra = bumps.reduce((sum, { at, height, width = 10 }) => sum + height * Math.max(0, 1 - Math.abs(t - at) / width), 0);
    return Math.round(Math.max(opening, slide + extra));
  });
}

test('starts a few seconds before the climb to a bump in the graph', () => {
  const pick = pickStart({ length: 200, heat: graph({ at: 60, height: 20 }) });
  assert.equal(pick.flag, null);
  assert.ok(pick.peak >= 56 && pick.peak <= 64, `peak ${pick.peak}`);
  assert.ok(pick.start >= 44 && pick.start <= 57, `start ${pick.start}`);
});

test('finds a bump on a graph that slides down, even when the bump is lower than earlier points', () => {
  const pick = pickStart({ length: 200, heat: graph({ at: 80, height: 8 }) });
  assert.ok(pick.peak >= 74 && pick.peak <= 86, `peak ${pick.peak}`);
});

test('does not mistake the slope down from the opening for a bump', () => {
  const pick = pickStart({ length: 200, heat: graph({ at: 70, height: 15 }) });
  assert.ok(pick.start >= 50, `start ${pick.start}`);
});

test('prefers an early chorus to a bigger bump late in the video', () => {
  const pick = pickStart({ length: 200, heat: graph({ at: 60, height: 12 }, { at: 160, height: 30 }) });
  assert.ok(pick.peak < 100, `peak ${pick.peak}`);
});

test('falls back to the default start without a graph, or with a flat one', () => {
  assert.deepEqual(pickStart({ length: 200, heat: null }), { start: DEFAULT_START, peak: null, strength: null, flag: 'no graph' });
  const flat = pickStart({ length: 200, heat: graph() });
  assert.equal(flat.flag, 'flat graph');
  assert.equal(flat.start, DEFAULT_START);
});

test('flags a small bump for a listen', () => {
  const pick = pickStart({ length: 200, heat: graph({ at: 60, height: 4 }) });
  assert.ok(pick.strength >= 2 && pick.strength < 3, `strength ${pick.strength}`);
  assert.equal(pick.flag, 'weak peak');
});
