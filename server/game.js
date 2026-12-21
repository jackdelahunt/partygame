// The game itself: players, rounds, songs, votes and points. No networking in here.
// The server calls these methods and sends the views from tvView() and playerView() to screens.
import { randomUUID, randomBytes } from 'node:crypto';

export const REACTIONS = ['fire', 'love', 'laugh', 'cringe', 'nope'];
export const AVATARS = ['🦊', '🐸', '🐼', '🐙', '🦉', '🐢', '🦄', '🐝', '🐧', '🦁', '🐨', '🐳', '🦖', '🐌', '🦩', '🐶'];
export const COLOURS = ['#e8604c', '#f2a93b', '#e9d45c', '#7cc66a', '#3fb8a3', '#4aa3df', '#7b7fe0', '#c173d6', '#e86fa4', '#b8a48c'];
export const CLIP_LENGTHS = [15, 20, 30, 45, 60];

export const TIMING = {
  yearIntroMs: 4000, // the year sits on screen before the first song
  titleDelayMs: 5000, // song title stays hidden this long after playback starts
  noVideoCardMs: 6000, // how long a song with no video shows its title card
  videoStartTimeoutMs: 15000, // give up on a video that hasn't started playing by then
  clipStartSeconds: 45, // where in the song each clip starts
  seekSeconds: 15, // how far the skip-ahead button jumps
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
    this.settings = { from: 1980, to: 1989, songsPerYear: 5, clipSeconds: 30 };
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
    for (const p of this.players.values()) p.room = p.maverick = 0;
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

  /** `bot` marks a simulated player (see bots.js). Bots never become the host. */
  join({ name, colour, avatar } = {}, { bot = false } = {}) {
    name = String(name ?? '').trim().slice(0, 16);
    if (!name) throw new GameError('Pick a name');
    const taken = [...this.players.values()];
    if (taken.some((p) => p.name.toLowerCase() === name.toLowerCase())) throw new GameError('Someone already has that name');
    const free = (list, used) => list.find((x) => !used.includes(x)) ?? list[taken.length % list.length];
    if (!COLOURS.includes(colour)) colour = free(COLOURS, taken.map((p) => p.colour));
    if (!AVATARS.includes(avatar)) avatar = free(AVATARS, taken.map((p) => p.avatar));
    const player = {
      id: randomUUID(),
      token: randomBytes(16).toString('hex'),
      name,
      colour,
      avatar,
      isHost: !bot && !taken.some((p) => p.isHost),
      isBot: bot,
      connections: 0,
      room: 0,
      maverick: 0,
      lastReaction: 0,
    };
    this.players.set(player.id, player);
    this.changed();
    return player;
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
    // If the host's phone drops for good, the next connected player takes over.
    // This timer sits outside this.timers, so phase changes don't cancel it.
    if (p.isHost && p.connections === 0) {
      this.clock.setTimeout(() => {
        if (p.connections > 0) return;
        const next = [...this.players.values()].find((q) => q.connections > 0 && !q.isBot);
        if (next) {
          p.isHost = false;
          next.isHost = true;
          this.changed();
        }
      }, 15000);
    }
    this.changed();
    if (this.phase === 'vote') this.revealIfAllVoted();
  }

  connectedPlayers() {
    return [...this.players.values()].filter((p) => p.connections > 0);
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
    if (!CLIP_LENGTHS.includes(s.clipSeconds)) s.clipSeconds = 30;
  }

  /** Every year in the range is played, oldest first. */
  start() {
    if (this.phase !== 'lobby') return;
    if (this.players.size === 0) throw new GameError('Nobody has joined yet');
    const { from, to } = this.settings;
    this.plan = [...this.years.keys()].filter((y) => y >= from && y <= to).sort((a, b) => a - b);
    for (const p of this.players.values()) p.room = p.maverick = 0;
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
      votes: new Map(),
      reactions: {},
      results: null,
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

  react(player, type) {
    if (this.phase !== 'song' || !REACTIONS.includes(type)) return;
    const now = this.clock.now();
    if (now - player.lastReaction < TIMING.reactionGapMs) return;
    player.lastReaction = now;
    const counts = this.round.reactions[this.song.id];
    counts[type]++;
    this.onReaction({ type, songId: this.song.id, counts: { ...counts } });
  }

  // ---- voting and points ----------------------------------------------------------------------

  startVote() {
    this.clearTimers();
    this.song = null;
    this.phase = 'vote';
    this.changed();
  }

  vote(player, songId) {
    if (this.phase !== 'vote') return;
    if (!this.round.songs.some((s) => s.id === songId)) throw new GameError('That song is not in this round');
    this.round.votes.set(player.id, songId);
    this.changed();
    this.revealIfAllVoted();
  }

  revealIfAllVoted() {
    const voters = this.connectedPlayers();
    if (voters.length && voters.every((p) => this.round.votes.has(p.id))) this.reveal();
  }

  /**
   * Room points: one for every other player who picked the same song as you.
   * Maverick points: if nobody else picked your song, one for every other player who voted.
   */
  reveal() {
    this.clearTimers();
    const { votes } = this.round;
    const pickers = new Map();
    for (const [pid, songId] of votes) pickers.set(songId, [...(pickers.get(songId) ?? []), pid]);
    const points = {};
    for (const [pid, songId] of votes) {
      const others = pickers.get(songId).length - 1;
      const room = others;
      const maverick = others === 0 ? votes.size - 1 : 0;
      points[pid] = { room, maverick };
      const p = this.players.get(pid);
      if (p) {
        p.room += room;
        p.maverick += maverick;
      }
    }
    const top = Math.max(0, ...[...pickers.values()].map((l) => l.length));
    this.round.results = {
      pickers: Object.fromEntries(pickers),
      favourites: top ? [...pickers].filter(([, l]) => l.length === top).map(([id]) => id) : [],
      points,
    };
    this.phase = 'reveal';
    this.changed();
  }

  continue() {
    if (this.phase !== 'reveal') return;
    if (this.yearIndex + 1 < this.plan.length) this.startYear(this.yearIndex + 1);
    else {
      this.phase = 'final';
      this.changed();
    }
  }

  // ---- views ----------------------------------------------------------------------------------

  publicPlayer(p) {
    const voted = this.phase === 'vote' ? this.round.votes.has(p.id) : undefined;
    return { id: p.id, name: p.name, colour: p.colour, avatar: p.avatar, isHost: p.isHost, isBot: p.isBot, connected: p.connections > 0, voted };
  }

  songView(s, { withTitle = true } = {}) {
    return {
      id: s.id,
      rank: s.rank,
      title: withTitle ? s.title : null,
      artist: withTitle ? s.artist : null,
    };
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
    };
  }

  resultsView() {
    const { songs, results } = this.round;
    return {
      songs: [...songs]
        .sort((a, b) => a.rank - b.rank)
        .map((s) => ({ ...this.songView(s), pickers: results.pickers[s.id] ?? [], favourite: results.favourites.includes(s.id) })),
      points: results.points,
    };
  }

  finalView() {
    const ps = [...this.players.values()];
    // Tied players share a place: two players on 5 points are both 1st.
    const board = (key) =>
      ps
        .map((p) => ({ id: p.id, score: p[key], rank: 1 + ps.filter((q) => q[key] > p[key]).length }))
        .sort((a, b) => b.score - a.score);
    const winners = (key) => {
      const top = Math.max(...ps.map((p) => p[key]));
      return top > 0 ? ps.filter((p) => p[key] === top).map((p) => p.id) : [];
    };
    return { room: board('room'), maverick: board('maverick'), awards: { room: winners('room'), maverick: winners('maverick') } };
  }

  tvView() {
    const view = { ...this.common(), song: this.currentSongView() };
    if (this.phase === 'song') {
      const s = this.currentSong();
      Object.assign(view.song, {
        videoId: this.song.status === 'card' ? null : s.videoId,
        startSeconds: TIMING.clipStartSeconds,
        seek: this.song.seek,
        reactions: this.round.reactions[s.id],
      });
    }
    return view;
  }

  playerView(id) {
    const p = this.players.get(id);
    const view = {
      ...this.common(),
      me: { ...this.publicPlayer(p), room: p.room, maverick: p.maverick },
      song: this.currentSongView(),
      reactions: REACTIONS,
    };
    if (this.phase === 'vote') {
      view.voteOptions = this.round.songs.map((s) => this.songView(s));
      view.myVote = this.round.votes.get(id) ?? null;
      view.votedCount = this.round.votes.size;
      view.voterCount = this.connectedPlayers().length;
    }
    if (this.phase === 'reveal') view.myPoints = this.round.results.points[id] ?? null;
    return view;
  }
}

export class GameError extends Error {}
