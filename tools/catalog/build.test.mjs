import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { CSV_URL, INDEX_URL, main } from './build.mjs';

const CDN = 'https://cdn.ravensburger.de/db/applications/';
const names = Array.from({ length: 40 }, (_, i) => `Buch${i}`);
const csv = (list) =>
  [
    'Items._id,Items._version,Items._url,Items._fileName,Items._fileSize',
    ...list.map((n, i) => `${i},20260101,${CDN}${n}.gme,${n},${100 + i}`),
  ].join('\n');
const seed = JSON.stringify({
  products: names.map((n, i) => ({
    id: `${10000 + i}`,
    name: n,
    categories: ['Bücher'],
    images: [],
    shopUrl: `https://www.ravensburger.de/${10000 + i}/product.html`,
    gameFiles: [{ fileName: `${n}.gme`, url: `${CDN}${n}.gme` }],
  })),
});
const page = `${INDEX_URL}/Audiodateien_tiptoi%C2%AE_Spiele/tiptoi%C2%AE_Neu_00237`;
const responses = {
  [CSV_URL]: csv([...names, 'Neu']),
  [INDEX_URL]: `<a href="${page}">x</a>`,
  [page]: `<title>tiptoi® Neu 00237 - Serviceportal Ravensburger</title><a href="${CDN}Neu.gme">`,
};

const run = async (t, overrides = {}, today = '2026-12-20', path) => {
  if (!path) {
    const dir = mkdtempSync(join(tmpdir(), 'catalog-'));
    t.after(() => rmSync(dir, { recursive: true }));
    path = join(dir, 'de_DE.json');
    writeFileSync(path, seed);
  }
  const requests = [];
  const code = await main({
    path,
    today,
    log: () => {},
    wait: async (ms) => requests.push(ms),
    fetchText: async (url) => {
      requests.push(url);
      const body = { ...responses, ...overrides }[url];
      if (body === undefined) throw new Error('HTTP 404');
      return body;
    },
  });
  return { code, path, requests, text: readFileSync(path, 'utf8') };
};

// Why: the whole run, including the pause robots.txt asks for.
test('a run writes the new list, a second one leaves it untouched', async (t) => {
  const first = await run(t);
  assert.equal(first.code, 0);
  const catalog = JSON.parse(first.text);
  assert.equal(catalog.checkedAt, '2026-12-20');
  assert.equal(catalog.products[0].name, 'Neu');
  assert.equal(catalog.products[1].gameFiles[0].size, 100);
  assert.deepEqual(first.requests, [CSV_URL, INDEX_URL, 5000, page]);

  const second = await run(t, {}, '2026-12-27', first.path);
  assert.equal(second.code, 0);
  assert.equal(second.text, first.text);
});

// Why: whatever breaks at the source, the published list has to survive.
test('a broken source ends with an error and keeps the old list', async (t) => {
  for (const body of [csv(names.slice(0, 30)), '<html></html>', undefined]) {
    const { code, text } = await run(t, { [CSV_URL]: body });
    assert.notEqual(code, 0);
    assert.equal(text, seed);
  }
});

// Why: the service site only supplies titles; updates must not depend on it.
test('without the service site new files still appear', async (t) => {
  const { code, text } = await run(t, { [INDEX_URL]: undefined });
  assert.equal(code, 0);
  assert.equal(JSON.parse(text).products[0].name, 'Neu');
});
