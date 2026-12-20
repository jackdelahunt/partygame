# partygame

A party game about music through the years. The host screen plays each year's biggest UK songs on
the TV. Players join from their phones, react while songs play, and pick a favourite for every year.

## Song data

Scripts build all the song data ahead of time and save it as JSON in `data/`. While the game runs,
the YouTube player is the only thing that goes online.

| Step | Command | Output |
|---|---|---|
| UK charts per year | `npm run data:charts` | `data/charts/uk/<year>.json` |
| YouTube videos | `npm run data:youtube` | `data/youtube.json` |
| Check the chart data | `npm run data:check` | report in the terminal |

To build only some years, pass them after `--`, like `npm run data:charts -- 1980-1989 2001`.

Charts come from Wikipedia's *List of UK top-ten singles in YYYY* pages. The game starts at 1970,
the first year with an official UK year-end chart. Each year file holds that year's official top 10,
which is one round of the game. A few Wikipedia pages are missing a year-end rank. For those years
the script fills the gap with the next biggest hit, judged by weeks in the top 10, weeks at number
one and peak position.

YouTube video IDs come from Wikidata. The script asks YouTube's public oEmbed endpoint about each
one and drops any video that's gone or blocks embedding.

To fix a wrong or missing video, add it to `data/youtube-overrides.json` as
`{ "artist - title": "videoId" }`. Use the lower-case key from `data/youtube.json`.

The chart script caches downloaded Wikipedia pages in `data/cache/`, so a re-run reads them from
disk instead of hitting Wikipedia again.

You need Node.js and nothing else. There are no npm packages to install.
