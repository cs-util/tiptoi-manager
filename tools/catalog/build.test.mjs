import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { CSV_URL, INDEX_URL, fetchFromWeb, main } from './refresh.mjs';

const CDN = 'https://cdn.ravensburger.de/db/applications/';
const names = Array.from({ length: 40 }, (_, i) => `Buch${i}`);
const csv = (list) =>
  [
    'Items._id,Items._version,Items._url,Items._fileName,Items._fileSize',
    ...list.map((n) => {
      const at = [...names, 'Neu'].indexOf(n);
      return `${at},20260101,${CDN}${n}.gme,${n},${100 + at}`;
    }),
    '"",,,,Ravensburger',
  ].join('\n');
const seed = JSON.stringify({
  products: names.map((n, i) => ({
    id: `${10000 + i}`,
    name: n,
    categories: ['Bücher'],
    images: [],
    shopUrl: `https://www.ravensburger.de/${10000 + i}/product.html`,
    ageFrom: 4,
    gameFiles: [
      {
        fileName: `${n}.gme`,
        id: `${i}`,
        url: `${CDN}${n}.gme`,
        version: '20260101',
        size: 100 + i,
      },
    ],
  })),
});
const page = `${INDEX_URL}/Audiodateien_tiptoi%C2%AE_Spiele/tiptoi%C2%AE_Neu_00237`;
const link = (url) => `<a href="${url}">x</a>`;
const index = (count) =>
  Array.from({ length: count }, (_, i) =>
    link(`${INDEX_URL}/Audiodateien_tiptoi%C2%AE_Spiele/S${i}_10000`)
  ).join('');
const responses = {
  [CSV_URL]: csv([...names, 'Neu']),
  [INDEX_URL]: index(199) + link(page),
  [page]: `<title>tiptoi® Neu 00237 - Serviceportal Ravensburger</title><a href="${CDN}Neu.gme">`,
};

const run = async (t, overrides = {}, today = '2026-12-20', path, extra = {}) => {
  if (!path) {
    const dir = mkdtempSync(join(tmpdir(), 'catalog-'));
    t.after(() => rmSync(dir, { recursive: true }));
    path = join(dir, 'de_DE.json');
    writeFileSync(path, seed);
  }
  const requests = [];
  const statePath = join(dirname(path), 'decline.json');
  const code = await main({
    path,
    statePath,
    today,
    ...extra,
    log: () => {},
    wait: async (ms) => requests.push(ms),
    fetchText: async (url) => {
      requests.push(url);
      const body = { ...responses, ...overrides }[url];
      if (body === undefined) throw new Error('HTTP 404');
      return body;
    },
  });
  const state = existsSync(statePath)
    ? JSON.parse(readFileSync(statePath, 'utf8'))
    : null;
  return { code, path, requests, state, text: readFileSync(path, 'utf8') };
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
  const complete = csv(names);
  for (const body of [
    csv(names.slice(0, 30)),
    complete.slice(0, -30),
    '<html></html>',
    undefined,
  ]) {
    const { code, text } = await run(t, { [CSV_URL]: body });
    assert.notEqual(code, 0);
    assert.equal(text, seed);
  }
});

// Why: a new file needs the service site for its title; without one the weekly
// run should neither fail nor change anything.
test('a missing or shrunken overview matters only for new files', async (t) => {
  for (const body of [undefined, '<html></html>', index(198) + link(page)]) {
    const needed = await run(t, { [INDEX_URL]: body });
    assert.notEqual(needed.code, 0);
    assert.equal(needed.text, seed);

    const idle = await run(t, { [INDEX_URL]: body, [CSV_URL]: csv(names) });
    assert.equal(idle.code, 0);
  }
});

// Why: the review found that one week without a row destroyed title and age.
test('a file that is gone for one week returns with all its data', async (t) => {
  const start = await run(t, { [CSV_URL]: csv(names) });
  const gap = { [CSV_URL]: csv(names.slice(1)) };
  const without = await run(t, gap, '2026-12-27', start.path);
  assert.equal(without.code, 0);
  assert.equal(
    JSON.parse(without.text).products[0].gameFiles[0].unavailableSince,
    '2026-12-27'
  );
  const back = await run(
    t,
    { [CSV_URL]: csv(names) },
    '2027-01-03',
    start.path
  );
  assert.equal(back.code, 0);
  assert.deepEqual(
    JSON.parse(back.text).products,
    JSON.parse(start.text).products
  );
});

// Why: 4 % less every week stays below the limit of a single week.
test('a slow decline is stopped', async (t) => {
  let { path } = await run(t, { [CSV_URL]: csv(names) });
  const codes = [];
  for (const left of [39, 38, 37, 36])
    codes.push(
      (
        await run(
          t,
          { [CSV_URL]: csv(names.slice(0, left)) },
          '2027-01-03',
          path
        )
      ).code
    );
  // 3: held back, see the tests below
  assert.deepEqual(codes, [0, 0, 3, 3]);
});

// Why: an error page must not be read as a list, and a hanging server must not
// block the job; the default limit has to leave room for a slow answer.
test('web requests fail on error status and timeout', async (t) => {
  const server = createServer((request, response) => {
    if (request.url === '/slow') setTimeout(() => response.end('late'), 200);
    else response.writeHead(request.url === '/ok' ? 200 : 500).end('body');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  assert.equal(await fetchFromWeb(`${base}/ok`), 'body');
  await assert.rejects(fetchFromWeb(`${base}/error`), /HTTP 500/);
  await assert.rejects(fetchFromWeb(`${base}/slow`, 20));
  assert.equal(await fetchFromWeb(`${base}/slow`), 'late');
});

// Why: a start script that silently does nothing looks like a successful run.
test('the start script really runs and reports failure', () => {
  const offline =
    'data:text/javascript,globalThis.fetch=async()=>{throw new Error("offline")}';
  const { status, stdout } = spawnSync(
    process.execPath,
    [
      '--import',
      offline,
      fileURLToPath(new URL('./build.mjs', import.meta.url)),
    ],
    { encoding: 'utf8' }
  );
  assert.equal(status, 1);
  assert.match(stdout, /not updated: offline/);
});

/** Runs the job weekly with the given lists; returns every result. */
const weekly = async (t, lists, start = '2026-12-20', step = 7) => {
  const first = await run(t, { [CSV_URL]: csv(names) }, start);
  const results = [];
  let day = Date.parse(start);
  for (const list of lists) {
    day += step * 86400000;
    const today = new Date(day).toISOString().slice(0, 10);
    results.push(await run(t, { [CSV_URL]: csv(list) }, today, first.path));
  }
  return { first, results };
};

// Why: Ravensburger may really withdraw more than 5 % of the files; the same
// files missing in four weekly runs (three weeks) is accepted, otherwise the
// guard would block every later run and the schedule would die after 60 days.
test('a stable decline is accepted in the fourth weekly run', async (t) => {
  const fewer = names.slice(0, 30);
  const { first, results } = await weekly(t, [fewer, fewer, fewer, fewer]);
  assert.deepEqual(results.map((r) => r.code), [3, 3, 3, 0]);
  assert.equal(results[2].text, first.text);
  assert.deepEqual(results[2].state.runs, 3);
  assert.equal(results[2].state.gone.length, 10);
  const accepted = JSON.parse(results[3].text);
  assert.equal(accepted.peakFiles, 30);
  assert.equal(
    accepted.products.filter((p) => p.gameFiles[0].unavailableSince).length,
    10
  );
  assert.deepEqual(results[3].state, { gone: [], runs: 0, since: null, last: null });
});

// Why: a broken CSV that comes back fine the week after must never reach the
// app, and the count must start again.
test('a one-off collapse is held back and forgotten', async (t) => {
  const { first, results } = await weekly(t, [names.slice(0, 30), names]);
  assert.deepEqual(results.map((r) => r.code), [3, 0]);
  assert.equal(results[0].text, first.text);
  assert.equal(results[1].text, first.text);
  assert.deepEqual(results[1].state, { gone: [], runs: 0, since: null, last: null });
});

// Why: "the same files" is the condition; another set restarts the count.
test('a changing decline restarts the count', async (t) => {
  const a = names.slice(0, 30);
  const b = names.slice(0, 29);
  const { results } = await weekly(t, [a, a, b, b, b, b]);
  assert.deepEqual(results.map((r) => r.code), [3, 3, 3, 3, 3, 0]);
});

// Why: four manual runs on one day are not three weeks of evidence.
test('runs on the same day do not add up to acceptance', async (t) => {
  const fewer = names.slice(0, 30);
  const { results } = await weekly(t, [fewer, fewer, fewer, fewer, fewer], '2026-12-20', 0);
  assert.deepEqual(results.map((r) => r.code), [3, 3, 3, 3, 3]);
});

// Why: losing more than half of the files is never accepted automatically.
test('a collapse below half is never accepted', async (t) => {
  const few = names.slice(0, 15);
  const { first, results } = await weekly(t, [few, few, few, few, few]);
  assert.deepEqual(results.map((r) => r.code), [1, 1, 1, 1, 1]);
  assert.equal(results[4].text, first.text);
});

// Why: when the owner knows the decline is real, waiting three weeks is not
// needed; the manual switch accepts it at once, but not a collapse.
test('acceptDecline publishes a decline at once, but not below half', async (t) => {
  const start = await run(t, { [CSV_URL]: csv(names) });
  const few = await run(t, { [CSV_URL]: csv(names.slice(0, 15)) }, '2026-12-27', start.path, { acceptDecline: true });
  assert.equal(few.code, 1);
  const fewer = await run(t, { [CSV_URL]: csv(names.slice(0, 30)) }, '2026-12-27', start.path, { acceptDecline: true });
  assert.equal(fewer.code, 0);
  assert.equal(JSON.parse(fewer.text).peakFiles, 30);
});

// Why: each accepted decline lowered the yardstick, so the 50 % floor could
// walk down step by step; the floor stays at the highest count ever, and only
// --accept-decline lowers it (review round 2, 2026-12-20).
test('the 50 % floor does not move with accepted declines', async (t) => {
  const steps = [
    ...Array(4).fill(names.slice(0, 30)),
    ...Array(4).fill(names.slice(0, 21)),
    ...Array(5).fill(names.slice(0, 15)),
  ];
  const { results } = await weekly(t, steps);
  assert.deepEqual(
    results.map((r) => r.code),
    [3, 3, 3, 0, 3, 3, 3, 0, 1, 1, 1, 1, 1]
  );
  const after = JSON.parse(results[7].text);
  assert.equal(after.peakFiles, 21);
  assert.equal(after.floorFiles, 40);

  // by hand the floor follows
  const hand = await run(t, { [CSV_URL]: csv(names.slice(0, 15)) }, '2027-06-01', results[0].path, { acceptDecline: true });
  assert.equal(hand.code, 0);
  assert.equal(JSON.parse(hand.text).floorFiles, 15);
});
