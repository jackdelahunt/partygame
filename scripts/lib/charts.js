// Parsers for the chart pages on Wikipedia:
//   "List of UK top-ten singles in YYYY" (every song that reached the UK top 10)
//   "Billboard Year-End Hot 100 singles of YYYY" (the US year-end top 100)
import { splitTopLevel, stripCellAttrs, firstLinkTarget, plain, parseDts } from './wiki.js';

const num = (s) => {
  const n = parseInt(plain(s ?? ''), 10);
  return Number.isFinite(n) ? n : null;
};

/** Cells of each row of a wikitable, with attributes stripped. With `headers`, header cells (!) count too. */
function tableRows(table, { headers = false } = {}) {
  const rows = [];
  for (const rawRow of table.split(/\n\|-/)) {
    const cells = [];
    for (const line of rawRow.split('\n')) {
      const cellLine = line.startsWith('|') || (headers && line.startsWith('!'));
      if (!cellLine || /^\|[-}+]/.test(line)) continue;
      for (const c of splitTopLevel(line.slice(1), line.startsWith('!') ? '!!' : '||')) cells.push(stripCellAttrs(c).trim());
    }
    if (cells.length) rows.push(cells);
  }
  return rows;
}

// ---- UK -----------------------------------------------------------------------------------------

/** The main top-ten table rows from a UK page's "Top-ten singles" section. */
export function ukRows(wikitext) {
  const start = wikitext.search(/==\s*Top-ten singles\s*==/i);
  if (start < 0) throw new Error('No "Top-ten singles" section');
  const rest = wikitext.slice(start + 5);
  const end = rest.search(/\n==[^=]/);
  const section = end < 0 ? rest : rest.slice(0, end);
  // The big table is the sortable one (the first table is just the symbol key).
  const tStart = section.search(/\{\|\s*class="wikitable sortable/i);
  if (tStart < 0) throw new Error('No sortable table in section');
  return tableRows(section.slice(tStart));
}

/** One UK row. `prevArtistCell` fills in an artist cell that spans several rows (rowspan). */
export function ukSong(cells, prevArtistCell) {
  // Title cell starts with a quote: "[[Song]]", [[Song|"Song"]], or italic ''"[[EP]]"''.
  const t = cells.findIndex((c) => /^(?:'')?("|\[\[[^\]|]*\|\s*")/.test(c));
  if (t < 0) return null;
  // Artist missing (covered by the previous row's rowspan): next cells are already peak, peak date.
  if (/^\s*\d+\s*$/.test(plain(cells[t + 1] ?? '')) && /\{\{dts/i.test(cells[t + 2] ?? '') && prevArtistCell) {
    cells = [...cells.slice(0, t + 1), prevArtistCell, ...cells.slice(t + 1)];
  }
  const titleCell = cells[t];
  const yearEnd = titleCell.match(/\(#(\d+)\)/);
  // Double A-sides look like "[[A]]"/"[[B]]": show as `A / B`, link to the first.
  const title = plain(titleCell).replace(/"\s*[\/,]\s*"/g, ' / ').replace(/"/g, '').trim();
  return {
    title,
    artist: plain(cells[t + 1] ?? ''),
    peak: num(cells[t + 2]),
    peakDate: parseDts(cells[t + 3] ?? ''),
    weeksAtPeak: num(cells[t + 4]),
    weeksInTop10: num(cells[t - 1]),
    entered: t >= 2 ? parseDts(cells[t - 2]) : null,
    yearEndRank: yearEnd ? +yearEnd[1] : null,
    wikiTitle: firstLinkTarget(titleCell),
    artistWikiTitle: firstLinkTarget(cells[t + 1] ?? ''),
    artistCell: cells[t + 1],
  };
}

/** Every song on a UK page, in page order. */
export function ukSongs(wikitext) {
  const out = [];
  let prevArtistCell = null;
  for (const cells of ukRows(wikitext)) {
    const s = ukSong(cells, prevArtistCell);
    if (!s || !s.title) continue;
    const { artistCell, ...song } = s;
    prevArtistCell = artistCell;
    out.push(song);
  }
  return out;
}

// ---- US -----------------------------------------------------------------------------------------

/** Every song on a US year-end page, with its position from 1 to 100. */
export function usSongs(wikitext) {
  const tStart = wikitext.search(/\{\|\s*class="wikitable/i);
  if (tStart < 0) throw new Error('No table');
  const tEnd = wikitext.indexOf('\n|}', tStart);
  const out = [];
  let pos = null;
  for (const cells of tableRows(wikitext.slice(tStart, tEnd < 0 ? undefined : tEnd), { headers: true })) {
    const t = cells.findIndex((c) => /^(?:'')?("|\[\[[^\]|]*\|\s*")/.test(c));
    if (t < 0) continue;
    const n = cells.slice(0, t).map((c) => num(c)).find((v) => v != null);
    if (n != null) pos = n; // a tie can leave the number out of the following row
    if (pos == null) continue;
    const title = plain(cells[t]).replace(/"\s*[\/,]\s*"/g, ' / ').replace(/"/g, '').trim();
    out.push({ pos, title, artist: plain(cells[t + 1] ?? ''), wikiTitle: firstLinkTarget(cells[t]) });
  }
  return out;
}
