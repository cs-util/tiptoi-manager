import assert from 'node:assert/strict';
import test from 'node:test';

import { loadCatalog } from './catalog.ts';

const product = (id: string, files = 1) => ({
  id,
  name: `Buch ${id}`,
  categories: ['Bücher'],
  images: [] as Array<{ url: string }>,
  gameFiles: Array.from({ length: files }, (_, i) => ({
    fileName: `${id}-${i}.gme`,
    id,
    url: `https://cdn.ravensburger.de/db/applications/${id}-${i}.gme`,
    version: '1',
    size: 10,
  })),
});
const good = { modifiedAt: '2026-12-20', products: [product('1'), product('2', 0)] };

const deps = (network: () => Promise<unknown>, stored: string | null = null) => {
  const writes: Array<string> = [];
  return {
    writes,
    deps: {
      fetchCatalog: network,
      readStored: () => stored,
      writeStored: (s: string): void => void writes.push(s),
    },
  };
};

// Why: network first, so a refreshed list reaches the phone.
test('network first, stored list is ignored and replaced', async () => {
  const old = JSON.stringify({ products: [product('9')] });
  const { deps: d, writes } = deps(async () => good, old);
  const result = await loadCatalog(d);
  assert.equal(result.status, 'ok');
  assert.equal(result.status === 'ok' && result.source, 'network');
  assert.deepEqual(result.status === 'ok' && result.products.map((p) => p.id), ['1']);
  assert.equal(writes.length, 1);
});

// Why: offline, the stored list helps, with a notice.
test('network failure falls back to the stored list', async () => {
  const stored = JSON.stringify(good);
  const { deps: d } = deps(async () => {
    throw new Error('offline');
  }, stored);
  const result = await loadCatalog(d);
  assert.equal(result.status, 'ok');
  assert.equal(result.status === 'ok' && result.source, 'stored');
  assert.equal(result.status === 'ok' && result.warning, 'network-failed');
});

// Why: this broke the old app: an empty list was stored for good and nothing
// was shown.
test('an empty list is never stored and gives a visible error', async () => {
  const { deps: d, writes } = deps(async () => ({ products: [product('3', 0)] }));
  assert.deepEqual(await loadCatalog(d), { status: 'error', reason: 'empty' });
  assert.equal(writes.length, 0);
});

// Why: empty from the network but a good stored list: show the stored one.
test('an empty network list falls back to the stored one', async () => {
  const { deps: d, writes } = deps(async () => ({ products: [] }), JSON.stringify(good));
  const result = await loadCatalog(d);
  assert.equal(result.status === 'ok' && result.warning, 'network-empty');
  assert.equal(writes.length, 0);
});

// Why: no network and nothing usable stored: an error, not a crash.
test('no network and nothing usable stored: error failed', async () => {
  const fail = async () => {
    throw new Error('x');
  };
  assert.deepEqual(await loadCatalog(deps(fail).deps), { status: 'error', reason: 'failed' });
  assert.deepEqual(await loadCatalog(deps(fail, '{kaputt').deps), {
    status: 'error',
    reason: 'failed',
  });
});

// Why: full storage while keeping the list must not hide it.
test('a failing write does not hide the list', async () => {
  const result = await loadCatalog({
    fetchCatalog: async () => good,
    readStored: () => null,
    writeStored: () => {
      throw new Error('QuotaExceededError');
    },
  });
  assert.equal(result.status, 'ok');
});
