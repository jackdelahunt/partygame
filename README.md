# partygame

A party game about music through the years. The host screen plays each year's biggest UK songs on
the TV. Players join from their phones and react while songs play. For every year they pick a
favourite, predict the room's favourite and guess the real number one, then the TV reveals it all.

## Running a game

1. Install the one npm package with `npm install`, then start the server with `npm start`.
2. The TV page opens in your browser by itself. If it doesn't, go to `http://localhost:3000/tv`.
   Click the button so the browser allows sound, and put that window on the TV.
3. Phones on the same wifi scan the QR code on the TV. The first player to join is the host and
   gets the settings and the controls on their phone.

The first time the server starts, Windows asks whether Node.js can use the network. Allow it on
private networks, or phones won't be able to connect.

The TV also takes keyboard shortcuts, in case the host's phone dies. Space pauses and resumes,
the right arrow skips 15 seconds, N skips to the next song, and Enter does the obvious next thing
on each screen.

To test on your own, start the server with simulated players: `npm start -- --bots 4`. Bots join
with made-up names, react while songs play and make their picks about a second after voting opens. They never
become the host, so the first real phone to join still runs the game. You can also open the phone
page in extra tabs with `?slot=2`, `?slot=3` and so on to play more than one real player.

If a video can't play, the TV shows a title card instead and the server terminal says why.

Run the tests with `npm test`.

## Song data

Scripts build all the song data ahead of time and save it as JSON in `data/`. While the game runs,
only the YouTube player and the song pictures, which come from YouTube too, go online.

| Step | Command | Output |
|---|---|---|
| UK charts per year | `npm run data:charts` | `data/charts/uk/<year>.json` |
| YouTube videos from Wikidata | `npm run data:youtube` | `data/youtube.json` |
| YouTube videos from search, for the rest | `npm run data:search` | `data/youtube.json` |
| Check the chart data | `npm run data:check` | report in the terminal |

To build only some years, pass them after `--`, like `npm run data:charts -- 1980-1989 2001`.

Charts come from Wikipedia's *List of UK top-ten singles in YYYY* pages. The game starts at 1970,
the first year with an official UK year-end chart. Each year file holds that year's official top 10,
which is one round of the game. A few Wikipedia pages are missing a year-end rank. For those years
the script fills the gap with the next biggest hit, judged by weeks in the top 10, weeks at number
one and peak position.

YouTube video IDs come from Wikidata first. The script asks YouTube's public oEmbed endpoint about
each one and drops any video that's gone or blocks embedding.

For songs Wikidata doesn't cover, `npm run data:search` reads YouTube's search results page, with
no API key. It prefers official uploads over live versions, covers and lyric videos, and saves
the video's title and channel so wrong matches are easy to spot. This goes against YouTube's terms
and can break whenever they change the page, so it only runs at build time. After about 80 quick
searches YouTube shows a bot check, so the script waits 6 to 10 seconds between searches. If it
gets blocked anyway it stops, keeps what it found, and carries on from there next time. Add
`--top 5` to search only each year's top 5, or `--limit 20` for a trial run.

To fix a wrong or missing video, add it to `data/youtube-overrides.json` as
`{ "artist - title": "videoId" }`. Use the lower-case key from `data/youtube.json`.

The chart script caches downloaded Wikipedia pages in `data/cache/`, so a re-run reads them from
disk instead of hitting Wikipedia again.

You need Node.js and nothing else. The only npm package is `qrcode`, for the join code on the TV.
