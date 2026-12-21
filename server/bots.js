// Simulated players, so one person can test the whole flow.
// Start the server with `npm start -- --bots 4` to add four of them.
//
// Bots join with made-up names, avatars and colours, send reactions while songs play, and vote
// about a second after voting opens. Each bot has its own taste, so votes split in a believable way:
// some lean towards the big hits, some towards songs lower down the chart.
import { REACTIONS } from './game.js';

const NAMES = ['Priya', 'Tom', 'Gemma', 'Dev', 'Sian', 'Marcus', 'Lucy', 'Olly', 'Hannah', 'Raj', 'Ellie', 'Kwame', 'Zoe', 'Finn', 'Aisha', 'Callum'];
const REACTION_WEIGHTS = { fire: 3, love: 3, laugh: 1, cringe: 1.5, nope: 1 };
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

    if (game.phase === 'song' && !game.song.paused && game.song.status !== 'loading') {
      for (const b of bots) {
        if (random() < b.chattiness) game.react(b.player, weighted(REACTIONS, (r) => REACTION_WEIGHTS[r], random));
      }
    }

    if (game.phase === 'vote') {
      const round = `${game.yearIndex}:${game.round.year}`;
      for (const b of bots) {
        if (game.phase !== 'vote') break; // the last vote can trigger the reveal mid-loop
        if (b.votedRound !== round) {
          b.votedRound = round;
          b.voteAt = now + 500 + random() * 1000; // about a second after voting opens
        }
        if (now >= b.voteAt && !game.round.votes.has(b.player.id)) {
          // Rank 1 to 10 mapped onto the bot's taste: a weight between 1 and 10.
          const song = weighted(game.round.songs, (s) => Math.max(0.5, 5.5 + b.taste * (s.rank - 5.5)), random);
          game.vote(b.player, song.id);
        }
      }
    }
  }, TICK_MS).unref();

  return bots.map((b) => b.player);
}
