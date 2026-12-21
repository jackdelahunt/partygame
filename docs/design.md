# Game design

Decisions so far. Nothing here is final. Change it when playing the game shows a better way.

## The idea

Each round is one year. The TV plays that year's UK top 10, players react on their phones while
songs play, then everyone picks a favourite. The fun is arguing about taste. Chart position and
stats show up at the reveal as ammunition, never as the thing you're scored on.

## Screens

The laptop runs the host screen and shows it on the TV. Players join from their phone's browser
with a room code or QR code. The host joins on their phone too, as a player with extra controls.

## Setting up

- The host picks a year range, and the game plays every year in it, oldest first.
- The host picks how many songs each year plays, from the top 1 to the top 10. The default is
  the top 5.
- Players join with a name, a colour and an avatar. The colour and avatar mark them on the TV.

## A round

1. The TV shows the year.
2. The 10 songs play in shuffled order. Chart position stays hidden until the reveal.
3. Each clip starts about 45 seconds in. The host's phone has buttons to skip ahead in the song,
   skip to the next song, and pause.
4. The title and artist stay hidden for the first 5 seconds of each song, then appear.
5. Players send reactions while a song plays. They float up on the TV with no names attached,
   next to a running count for each reaction. Reactions don't count towards anything.
6. A song with no playable video gets a title card for a few seconds instead. It still counts in
   the vote.

## The vote

- After the last song, each phone lists the year's 10 songs and each player picks one favourite.
- Players can change their pick until everyone has voted. The host can close voting early. No timer.

## The reveal

- For now, one results screen shows everything at once: votes per song, who picked what, and the
  real chart positions. Later we'll animate the results coming in.
- Each player sees the points they earned this round. The full leaderboard stays hidden until
  the end of the game.

## Points

Two scores, both earned from the favourite vote:

- **Room score.** Points for picking the song the most people picked.
- **Maverick score.** Points for picking a song few or no other players picked.

Exact numbers to be decided. A first guess is that each player earns room points equal to the
number of other players who picked the same song, and maverick points when nobody else did.

## End of game

The full leaderboard for both scores, plus awards built from them, like the player most in tune
with the room and the biggest maverick.

## Look

One consistent visual identity across the whole game. The year is the big visual on the TV.

## Open questions

- Exact point values for the room and maverick scores, and how ties work.
- Which reactions players get.
- How the reveal animations work.
- Filling the songs that have no video. About half are missing, mostly from the 1970s and 80s.
