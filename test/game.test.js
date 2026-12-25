import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, TIMING } from '../server/game.js';
import { parsePhoto } from '../server/photos.js';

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
  assert.deepEqual(game.settings, { from: 1980, to: 1989, songsPerYear: 10, clipSeconds: 15 });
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
  game.hostAction(players[0], 'settings', { clipSeconds: 30 });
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

test('the clip progress counts down while playing and holds while paused', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'settings', { clipSeconds: 30 });
  game.hostAction(players[0], 'start');
  clock.advance(TIMING.yearIntroMs);
  while (game.song.status !== 'loading') game.nextSong();
  assert.equal(game.tvView().song.clip, null, 'no bar until the video starts');
  game.videoPlaying(game.song.id);
  clock.advance(10000);
  assert.deepEqual(game.tvView().song.clip, { totalMs: 30000, remainingMs: 20000, running: true });
  game.hostAction(players[0], 'pause');
  clock.advance(5000);
  assert.deepEqual(game.playerView(players[1].id).song.clip, { totalMs: 30000, remainingMs: 20000, running: false });
});

test('a video that never starts turns into a title card', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  clock.advance(TIMING.yearIntroMs);
  while (game.song.status !== 'loading') game.nextSong();
  clock.advance(TIMING.videoStartTimeoutMs);
  assert.equal(game.song.status, 'card');
});

/** Makes all three picks for a player: favourite, room prediction, number one guess. */
function pickAll(game, player, favourite, room = favourite, number1 = favourite) {
  game.vote(player, 'favourite', favourite.id);
  if (game.phase === 'vote') game.vote(player, 'room', room.id);
  if (game.phase === 'vote') game.vote(player, 'number1', number1.id);
}

const byRank = (game, rank) => game.round.songs.find((s) => s.rank === rank);

test('the reveal waits until every connected player has made all three picks', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  assert.equal(game.phase, 'vote');
  const [a, b] = game.round.songs;
  pickAll(game, players[0], a);
  pickAll(game, players[1], a);
  game.vote(players[1], 'favourite', b.id); // changed mind
  game.vote(players[2], 'favourite', a.id);
  game.vote(players[2], 'room', a.id);
  assert.equal(game.phase, 'vote', 'Cat has not guessed the number one yet');
  assert.equal(game.tvView().players[2].picked, 2);
  game.vote(players[2], 'number1', a.id);
  assert.equal(game.phase, 'reveal');
  assert.equal(game.round.picks.get(players[1].id).favourite, b.id);
});

test('crowd, maverick, mind reader and chart nerd points', () => {
  const { game, clock, players } = setup(['Ana', 'Ben', 'Cat', 'Dan']);
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  const [one, two, three] = [1, 2, 3].map((r) => byRank(game, r));
  pickAll(game, players[0], one, one, one); // with the room, read the room, knew the number one
  pickAll(game, players[1], one, two, two);
  pickAll(game, players[2], two, one, three); // lone pick
  pickAll(game, players[3], three, three, one); // lone pick
  const pts = game.round.results.points;
  assert.deepEqual(pts[players[0].id], { crowd: 1, maverick: 0, mind: 3, chart: 3, total: 7 });
  assert.deepEqual(pts[players[1].id], { crowd: 1, maverick: 0, mind: 0, chart: 0, total: 1 });
  assert.deepEqual(pts[players[2].id], { crowd: 0, maverick: 3, mind: 3, chart: 0, total: 6 });
  assert.deepEqual(pts[players[3].id], { crowd: 0, maverick: 3, mind: 0, chart: 3, total: 6 });
  assert.deepEqual(game.round.results.favourites, [one.id]);
});

test('the reveal counts up to the favourite, then the chart, then waits on the points', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  const [one, two] = [1, 2].map((r) => byRank(game, r));
  pickAll(game, players[0], one);
  pickAll(game, players[1], one);
  pickAll(game, players[2], two);
  const types = game.round.reveal.steps.map((s) => s.type);
  assert.deepEqual(types.filter((t) => t !== 'callout'), ['intro', 'nobody', 'song', 'favourite', 'tease', 'chart', 'points']);
  assert.equal(game.tvView().replay, null, 'the winner does not play until its beat');
  clock.advance(60000);
  assert.equal(game.round.reveal.step, types.length - 1, 'stops on the points');
  assert.equal(game.tvView().replay.songId, one.id);
});

test('the reveal plays the room favourite, then the real number one once the chart lands', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  const [one, three] = [1, 3].map((r) => byRank(game, r)); // both have videos in the test data
  pickAll(game, players[0], three);
  pickAll(game, players[1], three);
  pickAll(game, players[2], one);
  const stepTo = (type) => {
    while (game.round.reveal.steps[game.round.reveal.step].type !== type) clock.advance(100);
  };
  stepTo('favourite');
  assert.equal(game.tvView().replay.songId, three.id);
  stepTo('tease');
  assert.equal(game.tvView().replay.songId, three.id, 'the favourite plays on through the tease');
  stepTo('chart');
  assert.equal(game.tvView().replay.songId, one.id);
});

test('with one vote each there is no room favourite, and everyone is a maverick', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  const [one, two, three] = [1, 2, 3].map((r) => byRank(game, r));
  pickAll(game, players[0], one, two);
  pickAll(game, players[1], two, two);
  pickAll(game, players[2], three, two);
  const { favourites, points } = game.round.results;
  assert.deepEqual(favourites, []);
  assert.ok(Object.values(points).every((p) => p.maverick === 2 && p.mind === 0));
  const steps = game.round.reveal.steps;
  assert.ok(!steps.some((s) => s.type === 'favourite'));
  assert.ok(steps.some((s) => s.type === 'callout' && s.text.startsWith('No room favourite')));
  assert.equal(game.tvView().replay, null, 'no favourite to play during act one');
  clock.advance(60000);
  assert.equal(game.tvView().replay.songId, one.id, 'the number one still plays when the chart lands');
});

test('phones only learn their results when the TV gets there', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  const [one, two] = [1, 2].map((r) => byRank(game, r));
  pickAll(game, players[0], one);
  pickAll(game, players[1], one);
  pickAll(game, players[2], two);
  const mine = () => game.playerView(players[0].id).myReveal;
  assert.equal(mine().favourite, undefined);
  assert.equal(mine().points, undefined);
  clock.advance(60000);
  assert.equal(mine().favourite.others, 1);
  assert.equal(mine().number1.correct, true);
  assert.equal(mine().points.total, game.round.results.points[players[0].id].total);
});

test('the host can skip the reveal, then continue to the next year', () => {
  const { game, clock, players } = setup(['Ana']);
  game.hostAction(players[0], 'settings', { from: 1980, to: 1981 });
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  pickAll(game, players[0], byRank(game, 1));
  game.hostAction(players[0], 'continue');
  assert.equal(game.round.reveal.steps[game.round.reveal.step].type, 'points');
  game.hostAction(players[0], 'continue');
  assert.equal(game.phase, 'year');
});

test('a player who leaves does not hold up the vote', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  const [a] = game.round.songs;
  pickAll(game, players[0], a);
  pickAll(game, players[1], a);
  game.disconnect(players[2].id);
  clock.advance(TIMING.voteGraceMs);
  assert.equal(game.phase, 'reveal');
});

test('voting waits for a player whose phone drops off for a moment', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  const [a] = game.round.songs;
  pickAll(game, players[0], a);
  game.disconnect(players[2].id);
  pickAll(game, players[1], a);
  assert.equal(game.phase, 'vote', 'the last pick does not end it while they are away');
  const cat = game.tvView().players[2];
  assert.deepEqual([cat.voting, cat.connected], [true, false], 'the TV still lists them, as away');
  clock.advance(TIMING.voteGraceMs - 1000);
  game.connect(players[2].id);
  clock.advance(5000);
  assert.equal(game.phase, 'vote', 'back in time');
  pickAll(game, players[2], a);
  assert.equal(game.phase, 'reveal');
});

test('the host is never replaced, and the game waits for them to come back', () => {
  const { game, clock, players } = setup();
  const [host, ben, cat] = players;
  game.hostAction(host, 'start');
  game.disconnect(host.id);
  playThroughYear(game, clock);
  const [a] = game.round.songs;
  pickAll(game, ben, a);
  pickAll(game, cat, a);
  clock.advance(10 * 60_000);
  assert.equal(game.phase, 'vote', 'voting holds however long they are gone');
  assert.deepEqual(players.map((p) => p.isHost), [true, false, false]);
  game.connect(host.id);
  pickAll(game, host, a);
  assert.equal(game.phase, 'reveal');

  game.disconnect(host.id);
  clock.advance(10 * 60_000);
  assert.equal(game.phase, 'reveal', 'the points wait for the host too');
  game.connect(host.id);
  game.hostAction(host, 'continue');
  assert.equal(game.phase, 'year');
});

test('joining with the name of a player who is away takes their place back', () => {
  const { game, players } = setup();
  const [host] = players;
  assert.throws(() => game.join({ name: 'Ana' }), /already has that name/, 'not while they are here');
  host.scores.crowd = 4;
  const { token } = host;
  game.disconnect(host.id);
  const back = game.join({ name: ' ana ', colour: '#e86fa4', photo: Buffer.from('new') });
  assert.equal(back.id, host.id);
  assert.equal(game.players.size, 3);
  assert.deepEqual([back.isHost, back.scores.crowd, back.photo.toString()], [true, 4, 'new']);
  assert.equal(game.auth(host.id, token), null, 'the page they left is signed out');
  assert.ok(game.auth(back.id, back.token));
});

test('a player who has not connected yet cannot be replaced', () => {
  const { game } = setup();
  game.join({ name: 'Dee' });
  assert.throws(() => game.join({ name: 'Dee' }), /already has that name/);
});

test('the laptop can carry on without the host', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  playThroughYear(game, clock);
  game.disconnect(players[0].id);
  game.hostAction(null, 'closeVote');
  assert.equal(game.phase, 'reveal');
});

test('the game ends after the last year with a total board and an award per score', () => {
  const { game, clock, players } = setup(['Ana', 'Ben']);
  game.hostAction(players[0], 'settings', { from: 1980, to: 1981 });
  game.hostAction(players[0], 'start');
  for (let y = 0; y < 2; y++) {
    playThroughYear(game, clock);
    const [two, three] = [2, 3].map((r) => byRank(game, r));
    pickAll(game, players[0], two, two, three);
    pickAll(game, players[1], y === 0 ? two : three, two, three);
    game.hostAction(players[0], 'continue'); // skip the reveal
    game.hostAction(players[0], 'continue'); // next year
  }
  assert.equal(game.phase, 'final');
  const final = game.finalView();
  assert.equal(final.board[0].crowd, 1);
  assert.deepEqual(final.board.map((e) => e.rank), [1, 1], 'tied players share first place');
  assert.deepEqual(final.awards.maverick.sort(), [players[0].id, players[1].id].sort());
  assert.deepEqual(final.awards.chart, [], 'nobody gets an award for zero points');
});

test('reactions are counted per song and rate limited', () => {
  const seen = [];
  const clock = fakeClock();
  const game = new Game({ years: makeYears(), clock, onReaction: (r) => seen.push(r) });
  const p = game.join({ name: 'Ana' });
  game.hostAction(p, 'start');
  clock.advance(TIMING.yearIntroMs);
  game.react(p, 'cry');
  game.react(p, 'cry'); // too soon, ignored
  clock.advance(TIMING.reactionGapMs);
  game.react(p, 'love', 3);
  game.react(p, 'not-a-reaction');
  assert.equal(seen.length, 2);
  assert.deepEqual(seen.at(-1).counts, { love: 1, cry: 1, cringe: 0, nope: 0 });
  assert.deepEqual(seen.map((r) => r.level), [1, 3], 'holding a key makes it bigger without counting twice');
  clock.advance(TIMING.reactionGapMs);
  game.react(p, 'nope', 99);
  assert.equal(seen.at(-1).level, 1, 'a made-up level falls back to 1');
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

test('songs play for 15 seconds unless the host changes it', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  clock.advance(TIMING.yearIntroMs);
  while (game.song.status !== 'loading') game.nextSong();
  game.videoPlaying(game.song.id);
  assert.equal(game.tvView().song.clip.totalMs, 15000);
});

test('the song picture stays hidden until the title appears', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  clock.advance(TIMING.yearIntroMs);
  while (game.song.status !== 'loading') game.nextSong();
  game.videoPlaying(game.song.id);
  assert.equal(game.playerView(players[1].id).song.thumb, null);
  clock.advance(TIMING.titleDelayMs);
  assert.match(game.playerView(players[1].id).song.thumb, /ytimg/);
});

test('vote options are numbered in play order and show only your own reactions', () => {
  const { game, clock, players } = setup();
  game.hostAction(players[0], 'start');
  clock.advance(TIMING.yearIntroMs);
  const first = game.song.id;
  game.react(players[1], 'love');
  playThroughYear(game, clock);
  const options = game.playerView(players[1].id).voteOptions;
  assert.deepEqual(options.map((o) => o.number), [1, 2, 3, 4, 5]);
  assert.equal(options[0].id, first);
  assert.deepEqual(options[0].myReactions, { love: 1 });
  assert.deepEqual(options[1].myReactions, {});
  assert.deepEqual(game.playerView(players[0].id).voteOptions[0].myReactions, {});
  assert.deepEqual(game.tvView().voteSongs.map((x) => x.id), options.map((o) => o.id));
});

test('a selfie shows as an address that changes when the photo does', () => {
  const { game, players } = setup();
  const [ana] = players;
  const photo = () => game.tvView().players[0].photo;
  assert.equal(photo(), null);
  game.setPhoto(ana, Buffer.from([0xff, 0xd8, 0xff]));
  const first = photo();
  assert.match(first, new RegExp(`^/photo/${ana.id}\\?v=`));
  game.setPhoto(ana, Buffer.from([0xff, 0xd8, 0xff]));
  assert.notEqual(photo(), first);
  game.setPhoto(ana, null);
  assert.equal(photo(), null);
});

test('only small JPEGs are accepted as selfies', () => {
  const url = (bytes, type = 'image/jpeg') => `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;
  assert.equal(parsePhoto(null), null);
  assert.deepEqual([...parsePhoto(url([0xff, 0xd8, 0xff, 1]))], [0xff, 0xd8, 0xff, 1]);
  assert.throws(() => parsePhoto(url([1, 2, 3])));
  assert.throws(() => parsePhoto(url([0xff, 0xd8, 0xff], 'image/svg+xml')));
  assert.throws(() => parsePhoto({ nope: true }));
  assert.throws(() => parsePhoto(url([0xff, 0xd8, 0xff, ...new Array(200_000).fill(0)])));
});
