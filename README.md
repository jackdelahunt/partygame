# partygame

A music-through-the-years party game: the host screen plays each year's biggest songs on the TV,
players join from their phones, react live, and pick a favourite song for every year.

## Song data

The game never calls external APIs while it runs (apart from the YouTube player itself).
All song data is built ahead of time by scripts and stored as JSON in `data/`.

| Step | Command | Output |
|---|---|---|
| UK charts per year | `npm run data:charts` (or e.g. `-- 1980-1989`) | `data/charts/uk/<year>.json` |
| YouTube videos | `npm run data:youtube` | `data/youtube.json` |

- **Charts** come from Wikipedia's *List of UK top-ten singles in YYYY* pages. The game covers
  **1970 onwards**, the first year with an official UK year-end chart. Each year lists every
  single that peaked in the top 10 that year: the official year-end top 10 first, then the rest
  ordered by weeks in the top 10, weeks at #1 and peak position.
- **YouTube** video IDs come from Wikidata, and every one is checked against YouTube's public
  oEmbed endpoint to make sure it still exists and allows embedding.
- **Fixes:** put hand-picked videos in `data/youtube-overrides.json` as
  `{ "artist - title": "videoId" }` (lower-case key, as in `data/youtube.json`).
- Downloaded Wikipedia pages are cached in `data/cache/`, so re-runs are fast and polite.

Only Node.js (no npm packages) is needed.
