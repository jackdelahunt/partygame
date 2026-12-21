import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, TIMING } from '../server/game.js';

/** A clock where time only moves when the test says so. */
function fakeClock() {
  let now = 0;
  let next = 1;
  const pending = new Map();
  return {
    now: () => now,
    setTimeout(fn, ms) {
      const id = next++;
      pending.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout(id) {
      pending.delete(id);
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...pending].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        pending.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = end;
    },
  };
}

function makeYears() {
  const years = new Map();
  for (let y = 1980; y <= 1989; y++) {
    years.set(
      y,
      Array.from({ length: 10 }, (_, i) => ({
        id: `uk-${y}-${String(i + 1).padStart(3, '0')}`,
        rank: i + 1,
        title: `Song ${i + 1} of ${y}`,
        artist: `Artist ${i + 1}`,
        videoId: i % 2 === 0 ? `vid${y}${i}` : null, // every other song has no video
      })),
    );
  }
  return years;
}

function setup(names = ['Ana', 'Ben', 'Cat']) {
  const clock = fakeClock();
  const game = new Game({ years: makeYears(), clock, random: () => 0.42 });
  const players = names.map((name) => {
    const p = game.join({ name });
    game.connect(p.id);
    return p;
  });
  return { game, clock, players };
}

/** Plays every song of the current year until voting opens. */
function playThroughYear(game, clock) {
  clock.advance(TIMING.yearIntroMs);
  while (game.phase === 'song') {
    if (game.song.status === 'loading') game.videoPlaying(game.song.id);
    game.nextSong();
  }
}

test('first player to join is the host', () => {
  const { players } = setup();
  assert.deepEqual(players.map((p) => p.isHost), [true, false, false]);
});

test('bots never become the host, the first real player does', () => {
  const game = new Game({ years: makeYears(), clock: fakeClock() });
  const bot = game.join({ name: 'Bot' }, { bot: true });
  const human = game.join({ name: 'Ana' });
  assert.equal(bot.isHost, false);
  assert.equal(human.isHost, true);
});

test('names must be unique and non-empty', () => {
  const { game } = setup(['Ana']);
  assert.throws(() => game.join({ name: '  ' }));
  assert.throws(() => game.join({ name: 'ana' }));
});

test('only the host can run host actions', () => {
  const { game, players } = setup();
  assert.throws(() => game.hostAction(players[1], 'start'));
  game.hostAction(players[0], 'start');
  assert.equal(game.phase, 'year');
});

test('start plays every year in the range, oldest first', () => {
  const { game, players } = setup();
  game.hostAction(players[0], 'settings', { from: 1982, to: 1985 });
  game.hostAction(players[0], 'start');
  assert.deepEqual(game.plan, [1982, 1983, 1984, 1985]);
});

test('each year plays its top N songs, in a shuffled order', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'settings', { songsPerYear: 4 });
  game.hostAction(players[0], 'start');
  clock.advance(TIMING.yearIntroMs);
  assert.deepEqual(game.round.songs.map((s) => s.rank).sort(), [1, 2, 3, 4]);
});

test('settings default to 5 songs per year and are clamped to the data', () => {
  const { game, players } = setup();
  assert.equal(game.settings.songsPerYear, 5);
  game.hostAction(players[0], 'settings', { from: 1900, to: 2100, songsPerYear: 99, clipSeconds: 7 });
  assert.deepEqual(game.settings, { from: 1980, to: 1989, songsPerYear: 10, clipSeconds: 30 });
});

test('a song with no video shows a title card and moves on by itself', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  clock.advance(TIMING.yearIntroMs);
  // Find a song without a video by stepping through.
  while (game.song.status !== 'card') game.nextSong();
  const pos = game.round.pos;
  assert.equal(game.song.titleShown, true);
  clock.advance(TIMING.noVideoCardMs);
  assert.equal(game.round.pos, pos + 1);
});

test('a video plays for the clip length, title appears after the delay', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'settings', { clipSeconds: 20 });
  game.hostAction(players[0], 'start');
  clock.advance(TIMING.yearIntroMs);
  while (game.song.status !== 'loading') game.nextSong();
  const pos = game.round.pos;
  game.videoPlaying(game.song.id);
  assert.equal(game.tvView().song.title, null);
  clock.advance(TIMING.titleDelayMs);
  assert.ok(game.tvView().song.title);
  clock.advance(20000 - TIMING.titleDelayMs - 1);
  assert.equal(game.round.pos, pos);
  clock.advance(1);
  assert.equal(game.round.pos, pos + 1);
});

test('pausing stops the clip timer and resuming keeps the time left', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  clock.advance(TIMING.yearIntroMs);
  while (game.song.status !== 'loading') game.nextSong();
  const pos = game.round.pos;
  game.videoPlaying(game.song.id);
  clock.advance(10000);
  game.hostAction(players[0], 'pause');
  clock.advance(60000);
  assert.equal(game.round.pos, pos);
  game.hostAction(players[0], 'resume');
  clock.advance(19999);
  assert.equal(game.round.pos, pos);
  clock.advance(1);
  assert.equal(game.round.pos, pos + 1);
});

test('a video that never starts turns into a title card', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  clock.advance(TIMING.yearIntroMs);
  while (game.song.status !== 'loading') game.nextSong();
  clock.advance(TIMING.videoStartTimeoutMs);
  assert.equal(game.song.status, 'card');
});

test('voting reveals once every connected player has voted', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  assert.equal(game.phase, 'vote');
  const [a, b] = game.round.songs;
  game.vote(players[0], a.id);
  game.vote(players[1], a.id);
  assert.equal(game.phase, 'vote');
  game.vote(players[1], b.id); // changed mind
  game.vote(players[2], a.id);
  assert.equal(game.phase, 'reveal');
  assert.deepEqual(game.round.votes.get(players[1].id), b.id);
});

test('room and maverick points', () => {
  const { game, clock, players } = setup(['Ana', 'Ben', 'Cat', 'Dan']);
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  const [a, b, c] = game.round.songs;
  game.vote(players[0], a.id);
  game.vote(players[1], a.id);
  game.vote(players[2], b.id);
  game.vote(players[3], c.id);
  const pts = game.round.results.points;
  assert.deepEqual(pts[players[0].id], { room: 1, maverick: 0 });
  assert.deepEqual(pts[players[1].id], { room: 1, maverick: 0 });
  assert.deepEqual(pts[players[2].id], { room: 0, maverick: 3 });
  assert.deepEqual(pts[players[3].id], { room: 0, maverick: 3 });
  assert.deepEqual(game.round.results.favourites, [a.id]);
});

test('a player who leaves does not hold up the vote', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  const [a] = game.round.songs;
  game.vote(players[0], a.id);
  game.vote(players[1], a.id);
  game.disconnect(players[2].id);
  assert.equal(game.phase, 'reveal');
});

test('the game ends after the last year with leaderboards and awards', () => {
  const { game, clock, players } = setup(['Ana', 'Ben']);
  game.hostAction(players[0], 'settings', { from: 1980, to: 1981 });
  game.hostAction(players[0], 'start');
  for (let y = 0; y < 2; y++) {
    playThroughYear(game, clock);
    const [a, b] = game.round.songs;
    game.vote(players[0], a.id);
    game.vote(players[1], y === 0 ? a.id : b.id);
    game.hostAction(players[0], 'continue');
  }
  assert.equal(game.phase, 'final');
  const final = game.finalView();
  assert.equal(final.room[0].score, 1);
  assert.deepEqual(final.room.map((e) => e.rank), [1, 1], 'tied players share first place');
  assert.deepEqual(final.awards.maverick.sort(), [players[0].id, players[1].id].sort());
});

test('reactions are counted per song and rate limited', () => {
  const seen = [];
  const clock = fakeClock();
  const game = new Game({ years: makeYears(), clock, onReaction: (r) => seen.push(r) });
  const p = game.join({ name: 'Ana' });
  game.hostAction(p, 'start');
  clock.advance(TIMING.yearIntroMs);
  game.react(p, 'fire');
  game.react(p, 'fire'); // too soon, ignored
  clock.advance(TIMING.reactionGapMs);
  game.react(p, 'love');
  game.react(p, 'not-a-reaction');
  assert.equal(seen.length, 2);
  assert.deepEqual(seen.at(-1).counts, { fire: 1, love: 1, laugh: 0, cringe: 0, nope: 0 });
});

test('players only see the title once it is revealed', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  clock.advance(TIMING.yearIntroMs);
  while (game.song.status !== 'loading') game.nextSong();
  game.videoPlaying(game.song.id);
  assert.equal(game.playerView(players[1].id).song.title, null);
  clock.advance(TIMING.titleDelayMs);
  assert.ok(game.playerView(players[1].id).song.title);
});
