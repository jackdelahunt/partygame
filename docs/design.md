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
   A progress bar on the TV and on phones shows how much of the clip is left. It holds while
   paused and starts again on the next song.
5. Players send reactions while a song plays. They float up on the TV with no names attached,
   next to a running count for each reaction. Reactions don't count towards anything.
6. A song with no playable video gets a title card for a few seconds instead. It still counts in
   the vote.

## The picks

After the last song, each phone asks for three picks, one screen at a time, from the same list of
the year's songs:

1. Your favourite.
2. What the room will pick, a prediction of the room favourite.
3. Which song was the real number one that year.

Dots at the top show which pick you're on, and a back button goes to the last one. Once all three
are in, the phone shows them as a summary, and tapping one changes it. Players can change picks
until everyone is done. The host can close voting early. No timer.

The room favourite is the song with the most favourite votes, and it needs at least two. When
everyone picks something different there's no room favourite. A tie gives two or more favourites.

## The reveal

The TV plays the results out in two acts, about 30 seconds in all. The host can skip to the end.

- **Act one, the room's verdict.** Songs nobody picked come first, then the rest count up by
  votes, each with the avatars of who picked it. The room favourite comes last, big, and its clip
  plays again, blurred behind the screen.
- **Callouts,** up to two, like "Raj was the only one who picked Crazy Frog", "Unanimous", "No room
  favourite" or the year's most cringed-at song.
- **Act two, the real chart.** "But the real number one was..." then the chart drops in from the
  bottom, with the number one landing last next to the players who called it. The music switches
  to the number one and plays until the next year starts. If the number one has no video, the
  favourite keeps playing.
- **Points** for the year, per player, with what each point came from.

Phones don't show results until the TV gets there. While the TV plays out, each phone builds up
the player's own story as cards: what happened to their favourite, whether they read the room,
whether they knew the number one, then their points. Good news flashes the screen in the player's
colour and buzzes the phone on Android. Reaction buttons stay on the phone during the reveal, and
reactions float up on the TV.

## Points

Four scores:

- **Crowd.** One point for each other player who picked the same favourite as you.
- **Maverick.** When nobody else picked your favourite, one point for each other player who
  picked something.
- **Mind reader.** 3 points for predicting the room favourite. With a tie, any of them counts.
- **Chart nerd.** 3 points for guessing the year's real number one.

## End of game

An award for each score, shared between tied players, plus a leaderboard of the total with each
score broken out. Each phone shows the player's total, place and any awards they won.

## Look

One consistent visual identity across the whole game. The year is the big visual on the TV.

## Open questions

- Whether the point values feel fair. Mind reader and chart nerd are a flat 3, while crowd and
  maverick grow with the number of players.
- Which reactions players get.
- Sound effects for the reveal, like a drumroll before the number one.
- A fix-up page for songs with a wrong video or none at all.
