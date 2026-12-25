// The game itself: players, rounds, songs, votes and points. No networking in here.
// The server calls these methods and sends the views from tvView() and playerView() to screens.
import { randomUUID, randomBytes } from 'node:crypto';

export const REACTIONS = ['love', 'cry', 'cringe', 'nope'];
export const AVATARS = ['🦊', '🐸', '🐼', '🐙', '🦉', '🐢', '🦄', '🐝', '🐧', '🦁', '🐨', '🐳', '🦖', '🐌', '🦩', '🐶'];
export const COLOURS = ['#e8604c', '#f2a93b', '#e9d45c', '#7cc66a', '#3fb8a3', '#4aa3df', '#7b7fe0', '#c173d6', '#e86fa4', '#b8a48c'];
export const CLIP_LENGTHS = [15, 20, 30, 45, 60];

/** The three picks each player makes per year. */
export const PICKS = ['favourite', 'room', 'number1'];

/**
 * The four scores. crowd: one per other player who shares your favourite. maverick: when nobody
 * else picked your favourite, one per other player who picked something. mind: you predicted the
 * room's favourite. chart: you guessed the year's real number one.
 */
export const SCORES = ['crowd', 'maverick', 'mind', 'chart'];
export const POINTS = { mind: 3, chart: 3 };

/** How long each beat of the reveal stays on screen. The last beat waits for the host. */
export const REVEAL_MS = {
  intro: 2500,
  nobody: 2500,
  song: 2200,
  favourite: 6500,
  callout: 3500,
  tease: 3000,
  chart: 6500,
};

export const TIMING = {
  yearIntroMs: 4000, // the year sits on screen before the first song
  titleDelayMs: 5000, // song title stays hidden this long after playback starts
  noVideoCardMs: 6000, // how long a song with no video shows its title card
  videoStartTimeoutMs: 15000, // give up on a video that hasn't started playing by then
  clipStartSeconds: 45, // where a clip starts when its song has no start time (see server/starts.js)
  seekSeconds: 15, // how far the skip-ahead button jumps
  voteGraceMs: 30000, // how long voting waits for a phone that dropped off
  reactionGapMs: 250, // a player can send at most one reaction this often
};

const realClock = { setTimeout, clearTimeout, now: () => Date.now() };

function shuffle(list, random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export class Game {
  /**
   * @param {object} opts
   * @param {Map<number, object[]>} opts.years  year -> songs (from songs.js)
   * @param {() => void} opts.onChange          called whenever the views change
   * @param {(r: object) => void} opts.onReaction called for each reaction, for the TV animation
   */
  constructor({ years, onChange = () => {}, onReaction = () => {}, log = () => {}, clock = realClock, random = Math.random }) {
    this.years = years;
    this.log = log;
    this.onChange = onChange;
    this.onReaction = onReaction;
    this.clock = clock;
    this.random = random;
    this.players = new Map();
    const all = [...years.keys()].sort((a, b) => a - b);
    this.bounds = { from: all[0], to: all.at(-1) };
    this.maxSongsPerYear = Math.min(...[...years.values()].map((songs) => songs.length));
    this.settings = { from: 1980, to: 1989, songsPerYear: 5, clipSeconds: 15 };
    this.clampSettings();
    this.timers = new Set();
    this.reset();
  }

  reset() {
    this.clearTimers();
    this.phase = 'lobby';
    this.plan = [];
    this.yearIndex = -1;
    this.round = null;
    this.song = null;
    this.resetScores();
  }

  resetScores() {
    for (const p of this.players.values()) p.scores = Object.fromEntries(SCORES.map((k) => [k, 0]));
  }

  // ---- timers ---------------------------------------------------------------------------------

  after(ms, fn) {
    const t = this.clock.setTimeout(() => {
      this.timers.delete(t);
      fn();
    }, ms);
    this.timers.add(t);
    return t;
  }

  clearTimers() {
    for (const t of this.timers) this.clock.clearTimeout(t);
    this.timers.clear();
  }

  changed() {
    this.onChange();
  }

  // ---- players --------------------------------------------------------------------------------

  /**
   * `photo` is an optional selfie as JPEG bytes (see photos.js), shown instead of the avatar.
   * `bot` marks a simulated player (see bots.js). Bots never become the host.
   *
   * Joining with the name of a player who is away takes their place back, for someone who changed
   * browser or cleared it. They keep their points, picks, look and host controls. A new selfie
   * replaces the old one. The token changes, so the page they left can't come back as them too.
   */
  join({ name, colour, avatar, photo = null } = {}, { bot = false } = {}) {
    name = String(name ?? '').trim().slice(0, 16);
    if (!name) throw new GameError('Pick a name');
    const taken = [...this.players.values()];
    const same = taken.find((p) => p.name.toLowerCase() === name.toLowerCase());
    if (same) {
      // leftAt is only set once they've been connected, so a player still joining isn't "away".
      const away = !same.isBot && same.connections === 0 && same.leftAt != null;
      if (!away || bot) throw new GameError('Someone already has that name');
      same.token = randomBytes(16).toString('hex');
      if (photo) this.setPhoto(same, photo);
      return same;
    }
    const free = (list, used) => list.find((x) => !used.includes(x)) ?? list[taken.length % list.length];
    if (!COLOURS.includes(colour)) colour = free(COLOURS, taken.map((p) => p.colour));
    if (!AVATARS.includes(avatar)) avatar = free(AVATARS, taken.map((p) => p.avatar));
    const player = {
      id: randomUUID(),
      token: randomBytes(16).toString('hex'),
      name,
      colour,
      avatar,
      photo,
      photoVersion: 1,
      isHost: !bot && !taken.some((p) => p.isHost),
      isBot: bot,
      connections: 0,
      scores: Object.fromEntries(SCORES.map((k) => [k, 0])),
      lastReaction: 0,
    };
    this.players.set(player.id, player);
    this.changed();
    return player;
  }

  /** Changes a player's selfie, or with null goes back to their emoji. */
  setPhoto(player, photo) {
    player.photo = photo;
    player.photoVersion++; // a new address, so screens don't show the old one from their cache
    this.changed();
  }

  auth(id, token) {
    const p = this.players.get(id);
    return p && p.token === token ? p : null;
  }

  connect(id) {
    const p = this.players.get(id);
    if (!p) return;
    p.connections++;
    this.changed();
  }

  disconnect(id) {
    const p = this.players.get(id);
    if (!p) return;
    p.connections = Math.max(0, p.connections - 1);
    p.leftAt = this.clock.now();
    this.changed();
    // A locked screen or a wifi blip drops the connection too, so voting waits a while for them.
    this.clock.setTimeout(() => {
      if (this.phase !== 'vote' || p.connections > 0) return;
      this.changed();
      this.revealIfAllVoted();
    }, TIMING.voteGraceMs);
  }

  /**
   * Voting waits for everyone connected, and anyone who dropped off a moment ago. It waits for the
   * host however long they're gone. Nobody takes over from them, so the game holds until they're
   * back, or someone presses Enter on the laptop.
   */
  isVoting(p) {
    return p.isHost || p.connections > 0 || (p.leftAt != null && this.clock.now() - p.leftAt < TIMING.voteGraceMs);
  }

  voters() {
    return [...this.players.values()].filter((p) => this.isVoting(p));
  }

  // ---- host actions ---------------------------------------------------------------------------

  /** Runs a host action. `from` is the player, or null for the TV's keyboard shortcuts. */
  hostAction(from, action, payload = {}) {
    if (from && !from.isHost) throw new GameError('Only the host can do that');
    const actions = {
      settings: () => this.updateSettings(payload),
      start: () => this.start(),
      pause: () => this.pause(),
      resume: () => this.resume(),
      seek: () => this.seek(),
      next: () => this.nextSong(),
      closeVote: () => this.phase === 'vote' && this.reveal(),
      skipReveal: () => this.skipReveal(),
      continue: () => this.continue(),
      restart: () => {
        this.reset();
        this.changed();
      },
    };
    if (!actions[action]) throw new GameError(`Unknown action: ${action}`);
    actions[action]();
  }

  updateSettings(s) {
    if (this.phase !== 'lobby') return;
    for (const k of ['from', 'to', 'songsPerYear', 'clipSeconds']) if (s[k] != null) this.settings[k] = Number(s[k]);
    this.clampSettings();
    this.changed();
  }

  clampSettings() {
    const s = this.settings;
    const { from, to } = this.bounds;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? Math.round(v) : lo));
    s.from = clamp(s.from, from, to);
    s.to = clamp(s.to, s.from, to);
    s.songsPerYear = clamp(s.songsPerYear, 1, this.maxSongsPerYear);
    if (!CLIP_LENGTHS.includes(s.clipSeconds)) s.clipSeconds = 15;
  }

  /** Every year in the range is played, oldest first. */
  start() {
    if (this.phase !== 'lobby') return;
    if (this.players.size === 0) throw new GameError('Nobody has joined yet');
    const { from, to } = this.settings;
    this.plan = [...this.years.keys()].filter((y) => y >= from && y <= to).sort((a, b) => a - b);
    this.resetScores();
    this.startYear(0);
  }

  startYear(index) {
    this.clearTimers();
    this.yearIndex = index;
    const year = this.plan[index];
    // The year's top N by chart position, where N is the songs-per-year setting.
    const songs = [...this.years.get(year)]
      .sort((a, b) => a.rank - b.rank)
      .slice(0, this.settings.songsPerYear)
      .map((s) => ({ ...s }));
    this.round = {
      year,
      songs: shuffle(songs, this.random), // play order; chart order stays in song.rank
      pos: -1,
      picks: new Map(), // player id -> { favourite, room, number1 }, each a song id or null
      reactions: {},
      reactionsBy: new Map(), // player id -> { song id: { reaction: count } }, to jog their memory when voting
      results: null,
      reveal: null, // { steps, step } while the results play out
    };
    this.song = null;
    this.phase = 'year';
    this.after(TIMING.yearIntroMs, () => this.startSong(0));
    this.changed();
  }

  currentSong() {
    return this.round?.songs[this.round.pos];
  }

  startSong(pos) {
    this.clearTimers();
    this.round.pos = pos;
    const s = this.currentSong();
    this.phase = 'song';
    this.song = {
      id: s.id,
      status: s.videoId ? 'loading' : 'card',
      titleShown: !s.videoId,
      paused: false,
      seek: { n: 0, by: TIMING.seekSeconds },
      remainingMs: this.settings.clipSeconds * 1000,
      startedAt: null,
    };
    this.round.reactions[s.id] ??= Object.fromEntries(REACTIONS.map((r) => [r, 0]));
    if (s.videoId) {
      this.after(TIMING.videoStartTimeoutMs, () => {
        this.log(`"${s.title}" by ${s.artist} didn't start playing within ${TIMING.videoStartTimeoutMs / 1000}s, showing a title card. Is the TV page open?`);
        this.videoFailed(s.id);
      });
    }
    else this.after(TIMING.noVideoCardMs, () => this.nextSong());
    this.changed();
  }

  /** The TV reports that the video has started playing. */
  videoPlaying(songId) {
    if (this.phase !== 'song' || this.song.id !== songId || this.song.status !== 'loading') return;
    this.clearTimers();
    this.song.status = 'playing';
    this.startClipTimer();
    this.after(TIMING.titleDelayMs, () => {
      this.song.titleShown = true;
      this.changed();
    });
    this.changed();
  }

  /** The TV reports that the video can't play (removed, blocked from embedding, or never started). */
  videoFailed(songId) {
    if (this.phase !== 'song' || this.song.id !== songId || this.song.status === 'card') return;
    this.clearTimers();
    this.currentSong().videoBroken = true;
    this.song.status = 'card';
    this.song.titleShown = true;
    this.song.paused = false;
    this.after(TIMING.noVideoCardMs, () => this.nextSong());
    this.changed();
  }

  startClipTimer() {
    this.song.startedAt = this.clock.now();
    this.after(this.song.remainingMs, () => this.nextSong());
  }

  pause() {
    if (this.phase !== 'song' || this.song.status !== 'playing' || this.song.paused) return;
    this.clearTimers();
    this.song.remainingMs -= this.clock.now() - this.song.startedAt;
    this.song.paused = true;
    this.song.titleShown = true; // the title timer was cleared, so show it now
    this.changed();
  }

  resume() {
    if (this.phase !== 'song' || !this.song.paused) return;
    this.song.paused = false;
    this.startClipTimer();
    this.changed();
  }

  seek() {
    if (this.phase !== 'song' || this.song.status !== 'playing') return;
    this.song.seek = { n: this.song.seek.n + 1, by: TIMING.seekSeconds };
    this.changed();
  }

  nextSong() {
    if (this.phase === 'year') return this.startSong(0);
    if (this.phase !== 'song') return;
    if (this.round.pos + 1 < this.round.songs.length) this.startSong(this.round.pos + 1);
    else this.startVote();
  }

  // ---- reactions ------------------------------------------------------------------------------

  /**
   * Reactions count towards a song while it plays. During the reveal they just float on the TV.
   * Level 1 to 3 is how long the player held the key. It makes the reaction bigger on the TV, but
   * it still counts once.
   */
  react(player, type, level = 1) {
    if (!['song', 'reveal'].includes(this.phase) || !REACTIONS.includes(type)) return;
    if (![1, 2, 3].includes(level)) level = 1;
    const now = this.clock.now();
    if (now - player.lastReaction < TIMING.reactionGapMs) return;
    player.lastReaction = now;
    if (this.phase === 'reveal') return this.onReaction({ type, level, songId: null });
    const counts = this.round.reactions[this.song.id];
    counts[type]++;
    if (!this.round.reactionsBy.has(player.id)) this.round.reactionsBy.set(player.id, {});
    const mine = (this.round.reactionsBy.get(player.id)[this.song.id] ??= {});
    mine[type] = (mine[type] ?? 0) + 1;
    this.onReaction({ type, level, songId: this.song.id, counts: { ...counts } });
  }

  // ---- voting and points ----------------------------------------------------------------------

  startVote() {
    this.clearTimers();
    this.song = null;
    this.phase = 'vote';
    this.changed();
  }

  /** Sets one of a player's three picks. They can change any of them until everyone is done. */
  vote(player, kind, songId) {
    if (this.phase !== 'vote') return;
    if (!PICKS.includes(kind)) throw new GameError(`Unknown pick: ${kind}`);
    if (!this.round.songs.some((s) => s.id === songId)) throw new GameError('That song is not in this round');
    const picks = this.round.picks.get(player.id) ?? { favourite: null, room: null, number1: null };
    picks[kind] = songId;
    this.round.picks.set(player.id, picks);
    this.changed();
    this.revealIfAllVoted();
  }

  /** How many of their three picks a player has made this round. */
  pickCount(id) {
    const picks = this.round?.picks.get(id);
    return picks ? PICKS.filter((k) => picks[k]).length : 0;
  }

  revealIfAllVoted() {
    const voters = this.voters();
    if (voters.length && voters.every((p) => this.pickCount(p.id) === PICKS.length)) this.reveal();
  }

  /** Scores the round, then plays the reveal one beat at a time. */
  reveal() {
    this.clearTimers();
    const { songs, picks } = this.round;
    const numberOne = songs.reduce((a, b) => (b.rank < a.rank ? b : a)).id;

    const pickers = new Map(); // song id -> ids of players whose favourite it is
    for (const [pid, p] of picks) if (p.favourite) pickers.set(p.favourite, [...(pickers.get(p.favourite) ?? []), pid]);
    const favVoters = [...picks.values()].filter((p) => p.favourite).length;
    const top = Math.max(0, ...[...pickers.values()].map((l) => l.length));
    // A favourite needs two votes. When everyone picks something different there's no room
    // favourite at all, unless one person is playing alone.
    const hasFavourite = top >= 2 || (top === 1 && favVoters === 1);
    const favourites = hasFavourite ? [...pickers].filter(([, l]) => l.length === top).map(([id]) => id) : [];

    const points = {};
    for (const [pid, p] of picks) {
      const others = p.favourite ? pickers.get(p.favourite).length - 1 : 0;
      const pts = {
        crowd: others,
        maverick: p.favourite && others === 0 ? favVoters - 1 : 0,
        mind: p.room && favourites.includes(p.room) ? POINTS.mind : 0,
        chart: p.number1 === numberOne ? POINTS.chart : 0,
      };
      pts.total = SCORES.reduce((sum, k) => sum + pts[k], 0);
      points[pid] = pts;
      const player = this.players.get(pid);
      if (player) for (const k of SCORES) player.scores[k] += pts[k];
    }

    this.round.results = {
      pickers: Object.fromEntries(pickers),
      favourites,
      numberOne,
      picks: Object.fromEntries(picks),
      points,
    };
    this.round.reveal = { steps: this.revealSteps(), step: 0 };
    this.phase = 'reveal';
    this.runRevealStep();
  }

  /**
   * The reveal as a list of beats. Act one counts up the room's votes, from the songs nobody
   * picked to the room favourite. Callouts follow. Act two reveals the real chart.
   */
  revealSteps() {
    const { songs, results } = this.round;
    const votes = (id) => results.pickers[id]?.length ?? 0;
    const steps = [{ type: 'intro' }];
    const nobody = songs.filter((s) => !votes(s.id)).sort((a, b) => b.rank - a.rank);
    const anyVotes = Object.keys(results.pickers).length > 0;
    if (nobody.length && anyVotes) steps.push({ type: 'nobody', songIds: nobody.map((s) => s.id) });
    const middle = songs
      .filter((s) => votes(s.id) && !results.favourites.includes(s.id))
      .sort((a, b) => votes(a.id) - votes(b.id) || b.rank - a.rank);
    for (const s of middle) steps.push({ type: 'song', songIds: [s.id] });
    if (results.favourites.length) steps.push({ type: 'favourite', songIds: results.favourites });
    for (const text of this.callouts()) steps.push({ type: 'callout', text });
    steps.push({ type: 'tease' }, { type: 'chart' }, { type: 'points' });
    return steps;
  }

  /** Up to two lines about how the room voted, most interesting first. */
  callouts() {
    const { songs, results, reactions } = this.round;
    const byId = new Map(songs.map((s) => [s.id, s]));
    const name = (pid) => this.players.get(pid)?.name ?? 'Someone';
    const voters = Object.values(results.pickers).flat();
    const lines = [];

    if (voters.length > 2 && results.favourites.length === 1 && results.pickers[results.favourites[0]].length === voters.length) {
      lines.push(`Unanimous. Everyone picked ${byId.get(results.favourites[0]).title}`);
    }
    if (voters.length > 1 && !results.favourites.length) lines.push('No room favourite. Everyone went their own way');
    if (results.favourites.length > 1) lines.push(`A split room. ${results.favourites.length} songs tied for the favourite`);
    const lone = Object.entries(results.pickers).filter(([, l]) => l.length === 1 && voters.length > 2);
    if (lone.length && results.favourites.length === 1) {
      const [songId, [pid]] = lone[Math.floor(this.random() * lone.length)];
      lines.push(`${name(pid)} was the only one who picked ${byId.get(songId).title}`);
    }
    const cringe = songs.map((s) => ({ s, n: reactions[s.id]?.cringe ?? 0 })).sort((a, b) => b.n - a.n)[0];
    if (cringe?.n >= 3) lines.push(`Most cringe of the year: ${cringe.s.title}, with ${cringe.n} cringes`);
    const mindReaders = Object.values(results.points).filter((p) => p.mind).length;
    if (voters.length > 2 && mindReaders === 0) lines.push('Nobody saw the room favourite coming');
    return lines.slice(0, 2);
  }

  runRevealStep() {
    const r = this.round.reveal;
    const ms = REVEAL_MS[r.steps[r.step].type];
    if (ms && r.step < r.steps.length - 1) {
      this.after(ms, () => {
        r.step++;
        this.runRevealStep();
      });
    }
    this.changed();
  }

  /** The host's skip button: jump straight to the round's points. */
  skipReveal() {
    if (this.phase !== 'reveal') return;
    this.clearTimers();
    this.round.reveal.step = this.round.reveal.steps.length - 1;
    this.changed();
  }

  /** Index of the first reveal beat of a given type, or Infinity if there isn't one. */
  stepIndex(type, songId) {
    const i = this.round.reveal.steps.findIndex((s) => s.type === type && (!songId || s.songIds?.includes(songId)));
    return i < 0 ? Infinity : i;
  }

  continue() {
    if (this.phase !== 'reveal') return;
    if (this.round.reveal.step < this.round.reveal.steps.length - 1) return this.skipReveal();
    if (this.yearIndex + 1 < this.plan.length) this.startYear(this.yearIndex + 1);
    else {
      this.phase = 'final';
      this.changed();
    }
  }

  // ---- views ----------------------------------------------------------------------------------

  publicPlayer(p) {
    const picked = this.phase === 'vote' ? this.pickCount(p.id) : undefined;
    const voted = this.phase === 'vote' ? picked === PICKS.length : undefined;
    return { id: p.id, name: p.name, colour: p.colour, avatar: p.avatar, photo: p.photo ? `/photo/${p.id}?v=${p.photoVersion}` : null, isHost: p.isHost, isBot: p.isBot, connected: p.connections > 0, picked, voted, voting: this.phase === 'vote' ? this.isVoting(p) : undefined };
  }

  songView(s, { withTitle = true } = {}) {
    return {
      id: s.id,
      rank: s.rank,
      title: withTitle ? s.title : null,
      artist: withTitle ? s.artist : null,
      // The video's picture often has the title written on it, so it stays hidden along with it.
      thumb: withTitle && s.videoId ? `https://i.ytimg.com/vi/${s.videoId}/mqdefault.jpg` : null,
    };
  }

  /** The year's songs in the order they played, numbered to match "Song 3 of 5" while they played. */
  voteSongs() {
    return this.round.songs.map((s, i) => ({ ...this.songView(s), number: i + 1 }));
  }

  common() {
    const r = this.round;
    return {
      phase: this.phase,
      players: [...this.players.values()].map((p) => this.publicPlayer(p)),
      settings: this.settings,
      bounds: this.bounds,
      clipLengths: CLIP_LENGTHS,
      maxSongsPerYear: this.maxSongsPerYear,
      yearNumber: this.yearIndex + 1,
      yearCount: this.plan.length,
      year: r?.year ?? null,
      songNumber: r ? r.pos + 1 : 0,
      songCount: r?.songs.length ?? 0,
      results: this.phase === 'reveal' ? this.resultsView() : null,
      final: this.phase === 'final' ? this.finalView() : null,
    };
  }

  currentSongView() {
    if (this.phase !== 'song') return null;
    const s = this.currentSong();
    return {
      ...this.songView(s, { withTitle: this.song.titleShown }),
      status: this.song.status,
      paused: this.song.paused,
      titleShown: this.song.titleShown,
      clip: this.clipView(),
    };
  }

  /**
   * How much of the clip is left, for the progress bar. Screens animate the bar down from
   * remainingMs themselves while running is true. Null until the video actually starts.
   */
  clipView() {
    if (this.song.status !== 'playing') return null;
    const running = !this.song.paused;
    const elapsed = running ? this.clock.now() - this.song.startedAt : 0;
    return {
      totalMs: this.settings.clipSeconds * 1000,
      remainingMs: Math.max(0, this.song.remainingMs - elapsed),
      running,
    };
  }

  /** Everything the TV needs to draw any beat of the reveal. */
  resultsView() {
    const { songs, results, reveal } = this.round;
    const guessers = (id) => Object.entries(results.picks).filter(([, p]) => p.number1 === id).map(([pid]) => pid);
    return {
      songs: [...songs]
        .sort((a, b) => a.rank - b.rank)
        .map((s) => ({
          ...this.songView(s),
          score: s.score ?? null,
          pickers: results.pickers[s.id] ?? [],
          favourite: results.favourites.includes(s.id),
          numberOne: s.id === results.numberOne,
          guessers: guessers(s.id),
        })),
      points: results.points,
      steps: reveal.steps,
      step: reveal.step,
    };
  }

  finalView() {
    const ps = [...this.players.values()];
    const score = (p, key) => (key === 'total' ? SCORES.reduce((sum, k) => sum + p.scores[k], 0) : p.scores[key]);
    // Tied players share a place: two players on 5 points are both 1st.
    const board = ps
      .map((p) => ({ id: p.id, ...p.scores, total: score(p, 'total'), rank: 1 + ps.filter((q) => score(q, 'total') > score(p, 'total')).length }))
      .sort((a, b) => b.total - a.total);
    const winners = (key) => {
      const top = Math.max(...ps.map((p) => score(p, key)));
      return top > 0 ? ps.filter((p) => score(p, key) === top).map((p) => p.id) : [];
    };
    return { board, awards: Object.fromEntries(SCORES.map((k) => [k, winners(k)])) };
  }

  /**
   * The music under the reveal: the room favourite from its beat, then the real number one once
   * the chart reveals it. If the number one has no playable video, the favourite carries on.
   */
  replayView() {
    if (this.phase !== 'reveal') return null;
    const { songs, results, reveal } = this.round;
    const playable = (x) => x.videoId && !x.videoBroken;
    const favourite = songs.find((x) => results.favourites.includes(x.id) && playable(x));
    const numberOne = songs.find((x) => x.id === results.numberOne && playable(x));
    let s = null;
    if (reveal.step >= this.stepIndex('chart')) s = numberOne ?? favourite;
    else if (reveal.step >= this.stepIndex('favourite')) s = favourite;
    return s ? { songId: s.id, videoId: s.videoId, startSeconds: s.start ?? TIMING.clipStartSeconds } : null;
  }

  /**
   * A player's own story of the reveal, unlocked beat by beat as the TV gets there, so the phone
   * never gets ahead of the TV.
   */
  myRevealView(id) {
    const { songs, results, reveal } = this.round;
    const picks = results.picks[id];
    if (!picks) return { step: reveal.step, stepType: reveal.steps[reveal.step].type };
    const byId = new Map(songs.map((s) => [s.id, s]));
    const title = (sid) => byId.get(sid)?.title ?? null;
    const thumb = (sid) => (byId.has(sid) ? this.songView(byId.get(sid)).thumb : null);
    const at = reveal.step;
    const view = { step: at, stepType: reveal.steps[at].type };
    const favouriteAt = picks.favourite ? Math.min(...['nobody', 'song', 'favourite'].map((t) => this.stepIndex(t, picks.favourite))) : Infinity;
    if (at >= favouriteAt) {
      const others = (results.pickers[picks.favourite]?.length ?? 1) - 1;
      view.favourite = { title: title(picks.favourite), thumb: thumb(picks.favourite), others, isFavourite: results.favourites.includes(picks.favourite) };
    }
    if (at >= Math.min(this.stepIndex('favourite'), this.stepIndex('tease'))) {
      view.room = { title: title(picks.room), thumb: thumb(picks.room), correct: results.favourites.includes(picks.room), answer: results.favourites.map(title) };
    }
    if (at >= this.stepIndex('chart')) view.number1 = { title: title(picks.number1), thumb: thumb(picks.number1), correct: picks.number1 === results.numberOne, answer: title(results.numberOne) };
    if (at >= this.stepIndex('points')) view.points = results.points[id];
    return view;
  }

  tvView() {
    const view = { ...this.common(), song: this.currentSongView(), replay: this.replayView() };
    if (this.phase === 'song') {
      const s = this.currentSong();
      Object.assign(view.song, {
        videoId: this.song.status === 'card' ? null : s.videoId,
        startSeconds: s.start ?? TIMING.clipStartSeconds,
        seek: this.song.seek,
        reactions: this.round.reactions[s.id],
      });
    }
    if (this.phase === 'vote') view.voteSongs = this.voteSongs();
    return view;
  }

  playerView(id) {
    const p = this.players.get(id);
    const view = {
      ...this.common(),
      me: this.publicPlayer(p),
      song: this.currentSongView(),
      reactions: REACTIONS,
    };
    if (this.phase === 'vote') {
      const mine = this.round.reactionsBy.get(id) ?? {};
      view.voteOptions = this.voteSongs().map((s) => ({ ...s, myReactions: mine[s.id] ?? {} }));
      view.myPicks = this.round.picks.get(id) ?? { favourite: null, room: null, number1: null };
      view.votedCount = this.voters().filter((q) => this.pickCount(q.id) === PICKS.length).length;
      view.voterCount = this.voters().length;
    }
    if (this.phase === 'reveal') view.myReveal = this.myRevealView(id);
    return view;
  }
}

export class GameError extends Error {}
