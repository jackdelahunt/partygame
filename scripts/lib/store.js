// A JSON file of saved lookups, keyed by song or page. Once a lookup is saved it is never fetched again,
// so re-running a build only goes online for what's new. One entry per line keeps git diffs readable.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function openStore(url) {
  let data = {};
  try {
    data = JSON.parse(await readFile(url, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  let dirty = 0;
  const store = {
    has: (k) => Object.hasOwn(data, k),
    get: (k) => data[k],
    set(k, v) {
      data[k] = v;
      dirty++;
    },
    delete(k) {
      if (!Object.hasOwn(data, k)) return;
      delete data[k];
      dirty++;
    },
    keys: () => Object.keys(data),
    get size() {
      return Object.keys(data).length;
    },
    async save() {
      if (!dirty) return;
      const keys = Object.keys(data).sort();
      const body = keys.map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(data[k])}`).join(',\n');
      const path = fileURLToPath(url);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(`${path}.tmp`, `{\n${body}\n}\n`);
      await rename(`${path}.tmp`, path);
      dirty = 0;
    },
    /** Save every `n` changes, so a crash or a stop loses little. */
    async saveEvery(n) {
      if (dirty >= n) await store.save();
    },
  };
  return store;
}
