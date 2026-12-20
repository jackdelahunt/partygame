// Small helpers for fetching from Wikipedia/Wikidata politely and parsing wikitext.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const USER_AGENT = 'partygame-data-builder/0.1 (personal hobby project; Node.js fetch)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastRequest = 0;

/** fetch with a minimum gap between requests and retry/backoff on rate limits. */
export async function politeFetch(url, { minGapMs = 1500, retries = 5 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const wait = lastRequest + minGapMs - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT, 'Api-User-Agent': USER_AGENT } });
    if (res.ok) return res;
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      const backoff = 10_000 * 2 ** attempt;
      console.warn(`  ${res.status} from ${new URL(url).host}, retrying in ${backoff / 1000}s`);
      await sleep(backoff);
      continue;
    }
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
}

/** Raw wikitext of an English Wikipedia page, cached on disk. Returns null if the page doesn't exist. */
export async function getWikitext(title, cachePath) {
  try {
    return await readFile(cachePath, 'utf8');
  } catch {}
  const url = 'https://en.wikipedia.org/w/index.php?' + new URLSearchParams({ title, action: 'raw' });
  let text;
  try {
    text = await (await politeFetch(url)).text();
  } catch (e) {
    if (String(e.message).includes('HTTP 404')) return null;
    throw e;
  }
  await mkdir(dirname(fileURLToPath(cachePath)), { recursive: true });
  await writeFile(cachePath, text);
  return text;
}

/** Split a string on a separator, ignoring separators inside [[...]] and {{...}}. */
export function splitTopLevel(s, sep) {
  const out = [];
  let depth = 0, cur = '';
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two === '[[' || two === '{{') { depth++; cur += two; i++; continue; }
    if ((two === ']]' || two === '}}') && depth > 0) { depth--; cur += two; i++; continue; }
    if (depth === 0 && s.startsWith(sep, i)) { out.push(cur); cur = ''; i += sep.length - 1; continue; }
    cur += s[i];
  }
  out.push(cur);
  return out;
}

/** Remove a table cell's attribute prefix, e.g. `align="left" bgcolor=x|content` -> `content`. */
export function stripCellAttrs(cell) {
  const parts = splitTopLevel(cell, '|');
  if (parts.length > 1 && /=/.test(parts[0]) && !/\[\[|\{\{|"\[\[/.test(parts[0])) return parts.slice(1).join('|');
  return cell;
}

/** First wikilink target in a string ("[[Target|Label]]" -> "Target"), without #section. */
export function firstLinkTarget(s) {
  const m = s.match(/\[\[([^\]|#]+)(#[^\]|]*)?(\|[^\]]*)?\]\]/);
  return m ? m[1].trim() : null;
}

/** Convert wikitext fragment to plain text. */
export function plain(s) {
  return s
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '')
    .replace(/<small>\s*\(#\d+\)\s*<\/small>/g, '')
    .replace(/\(#\d+\)/g, '')
    .replace(/<br\s*\/?>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\{\{sortname\|([^|}]*)\|([^|}]*)(\|[^}]*)?\}\}/gi, '$1 $2')
    .replace(/\{\{sort\|[^|}]*\|((?:[^{}]|\[\[[^\]]*\]\])*)\}\}/gi, '$1')
    .replace(/\{\{(?:nowrap|nobr)\|([^}]*)\}\}/gi, '$1')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')
    .replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/[‡♦†*]/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Parse {{dts|format=dmy|1985|01|12}} -> "1985-01-12". */
export function parseDts(s) {
  const m = s.match(/\{\{dts\|(?:[a-z]+=[^|}]*\|)*(\d{4})\|(\d{1,2})\|(\d{1,2})/i);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null;
}
