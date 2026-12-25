// Simulated players, so one person can test the whole flow.
// Start the server with `npm start -- --bots 4` to add four of them.
//
// Bots join with made-up names, avatars and colours, send reactions while songs play, and vote
// about a second after voting opens. Each bot has its own taste, so votes split in a believable way:
// some lean towards the big hits, some towards songs lower down the chart.
import { REACTIONS } from './game.js';

const NAMES = ['Priya', 'Tom', 'Gemma', 'Dev', 'Sian', 'Marcus', 'Lucy', 'Olly', 'Hannah', 'Raj', 'Ellie', 'Kwame', 'Zoe', 'Finn', 'Aisha', 'Callum'];
const REACTION_WEIGHTS = { love: 4, cry: 2, cringe: 1.5, nope: 1 };
const TICK_MS = 700;

function weighted(items, weightOf, random) {
  const total = items.reduce((sum, x) => sum + weightOf(x), 0);
  let r = random() * total;
  for (const x of items) {
    r -= weightOf(x);
    if (r <= 0) return x;
  }
  return items.at(-1);
}

export function addBots(game, count, { random = Math.random } = {}) {
  const taken = new Set([...game.players.values()].map((p) => p.name));
  const names = NAMES.filter((n) => !taken.has(n)).sort(() => random() - 0.5);
  const bots = [];
  for (let i = 0; i < count; i++) {
    const player = game.join({ name: names[i] ?? `Bot ${i + 1}` }, { bot: true });
    game.connect(player.id); // bots stay connected for the whole game
    bots.push({
      player,
      // Taste from -1 (loves the year's number one) to 1 (loves the songs nobody remembers).
      taste: random() * 2 - 1,
      chattiness: 0.05 + random() * 0.15, // chance of reacting on each tick
      votedRound: null,
      voteAt: 0,
    });
  }

  setInterval(() => {
    const now = Date.now();

    const playing = game.phase === 'song' && !game.song.paused && game.song.status !== 'loading';
    if (playing || game.phase === 'reveal') {
      const rate = game.phase === 'reveal' ? 0.3 : 1; // quieter during the reveal
      for (const b of bots) {
        if (random() < b.chattiness * rate) {
          game.react(b.player, weighted(REACTIONS, (r) => REACTION_WEIGHTS[r], random), weighted([1, 2, 3], (l) => 4 - l, random));
        }
      }
    }

    if (game.phase === 'vote') {
      const round = `${game.yearIndex}:${game.round.year}`;
      const songs = game.round.songs;
      const mid = (songs.length + 1) / 2;
      for (const b of bots) {
        if (game.phase !== 'vote') break; // the last pick can trigger the reveal mid-loop
        if (b.votedRound !== round) {
          b.votedRound = round;
          b.voteAt = now + 500 + random() * 1000; // about a second after voting opens
        }
        if (now < b.voteAt || game.pickCount(b.player.id) === 3) continue;
        // Favourite: chart position mapped onto the bot's taste.
        const favourite = weighted(songs, (s) => Math.max(0.5, mid + b.taste * (s.rank - mid)), random);
        // Room prediction and number one guess: bots assume the bigger hits, with plenty of doubt.
        const room = weighted(songs, (s) => songs.length + 1 - s.rank, random);
        const number1 = weighted(songs, (s) => (s.rank === 1 ? songs.length : 1), random);
        game.vote(b.player, 'favourite', favourite.id);
        if (game.phase === 'vote') game.vote(b.player, 'room', room.id);
        if (game.phase === 'vote') game.vote(b.player, 'number1', number1.id);
      }
    }
  }, TICK_MS).unref();

  return bots.map((b) => b.player);
}
