// Text helpers for matching the same song across the UK charts, US charts, Deezer, YouTube and Wikipedia.

/** Lower case, no accents, no punctuation, "&" as "and". */
export const norm = (s) =>
  (s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** The artist without featured guests: "Jessie J featuring B.o.B" -> "Jessie J". */
export const mainArtist = (a) => a.split(/\s+(?:featuring|feat\.?|ft\.?|with|vs\.?|x)\s+/i)[0];

/** The title without brackets, and only the first side of a double A-side. */
export const mainTitle = (t) => t.split(' / ')[0].replace(/\s*[([].*?[)\]]/g, '').trim();

/** Same song, same act: the key used to merge chart entries from different pages and countries. */
export const matchKey = (artist, title) => `${norm(mainArtist(artist)).replace(/^the /, '')}|${norm(mainTitle(title))}`;

/** Words of the artist's name worth matching on, without "the" and "and". */
export const artistWords = (artist) =>
  norm(mainArtist(artist))
    .split(' ')
    .filter((w) => w.length > 1 && w !== 'the' && w !== 'and');

/** Share of the artist's words found in a text, from 0 to 1. */
export function artistMatch(artist, text) {
  const words = artistWords(artist);
  if (!words.length) return 0;
  const have = ` ${norm(text)} `;
  return words.filter((w) => have.includes(` ${w} `)).length / words.length;
}

/** True when two titles name the same song, ignoring brackets like "(Remastered 2011)". */
export function titleMatch(want, got) {
  const a = norm(mainTitle(want));
  const b = norm(mainTitle(got));
  return Boolean(a && b && (a === b || b.startsWith(`${a} `) || a.startsWith(`${b} `)));
}
