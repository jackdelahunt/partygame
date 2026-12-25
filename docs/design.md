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
- Players join with a name, a colour and a picture, either a selfie or an emoji. The colour and
  picture mark them on the TV. They can take or swap a selfie in the lobby too. Selfies stay in
  the server's memory and are gone when it stops.
- Clips last 15 seconds. The host can change that.

## A round

1. The TV shows the year.
2. The 10 songs play in shuffled order. Chart position stays hidden until the reveal.
3. Each clip starts about 45 seconds in. The host's phone has buttons to skip ahead in the song,
   skip to the next song, and pause.
4. The title and artist stay hidden for the first 5 seconds of each song, then appear.
   A progress bar on the TV and on phones shows how much of the clip is left. It holds while
   paused and starts again on the next song.
5. Players send reactions while a song plays. They float up on the TV with no names attached,
   next to a running count for each reaction. The four are ❤️ 😭 😬 👎. Holding a key for up to a
   second makes the reaction bigger on the TV, but it still counts once. Reactions don't count
   towards anything.
6. A song with no playable video gets a title card for a few seconds instead. It still counts in
   the vote.

## The picks

After the last song, each phone asks for three picks, one screen at a time, from the same list of
the year's songs:

1. Your favourite.
2. What the room will pick, a prediction of the room favourite.
3. Which song was the real number one that year.

Each song shows a still from its video, the number it played as, and the reactions you gave it, so
people who don't know the songs can tell them apart. The TV shows the same numbered pictures.

The first press on a song pops its key up and the second locks it in. Three slots at the top show
the picks made so far, and pressing one goes back to it. Once all three are in, the phone shows them as a summary, and tapping one changes it. Players can change picks
until everyone is done. The host can close voting early. No timer.

A phone that drops off, because it locked or lost the wifi, shows as away on the TV. Voting waits 30
seconds for it to come back before carrying on without that player.

The host is different. Nobody takes over from them. If their phone is away, songs keep playing, but
voting and the points screen wait until they're back, and the TV says who it's waiting for. Pressing
Enter on the laptop carries on without them.

Anyone who changes browser or clears it can get back in by joining with the same name while their
old phone shows as away. They keep their points, picks and host controls.

The room favourite is the song with the most favourite votes, and it needs at least two. When
everyone picks something different there's no room favourite. A tie gives two or more favourites.

## The reveal

The TV plays the results out in two acts, about 30 seconds in all. The host can skip to the end.

- **Act one, the room's verdict.** A bar chart of the votes. Songs stand up one at a time as
  blocks, as tall as their votes, with the pictures of who picked them. Songs nobody picked come
  first. The room favourite comes last, big, and its clip
  plays again, blurred behind the screen.
- **Callouts,** up to two, like "Raj was the only one who picked Crazy Frog", "Unanimous", "No room
  favourite" or the year's most cringed-at song.
- **Act two, the real chart.** "But the real number one was..." then the chart drops in from the
  bottom, with the number one landing last next to the players who called it. The music switches
  to the number one and plays until the next year starts. If the number one has no video, the
  favourite keeps playing.
- **Points** for the year, per player, with what each point came from.

Phones don't show results until the TV gets there. While the TV plays out, each phone builds up
the player's own story as three keys that flip over: what happened to their favourite, whether they read the room,
whether they knew the number one, then their points on a counter. Good news lights
the key up and buzzes the phone on Android. Reaction buttons stay on the phone during the reveal, and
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

Each phone is one glossy plastic toy in the player's colour, and the TV is a bigger version of the
same machine. Keys are thick and sink when pressed. Songs and reactions are big blocks of bold
colour, points and years are mechanical counters, and 15 bulbs count down the clip. The parts are
in `public/toy.css`, and the demo it came from is `docs/design-proposals/6-toy.html`.

Phones make tap sounds, except while a song plays. Each player can turn them off in the lobby.

## Open questions

- Whether the point values feel fair. Mind reader and chart nerd are a flat 3, while crowd and
  maverick grow with the number of players.
- Sound effects for the reveal, like a drumroll before the number one.
- A fix-up page for songs with a wrong video or none at all.
