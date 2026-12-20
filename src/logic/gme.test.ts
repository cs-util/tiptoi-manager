import assert from 'node:assert/strict';
import test from 'node:test';

import { checkPickedFile, readHeader, verifyChecksum } from './gme.ts';

/** A minimal valid .gme: header after tttool's GME-Format.md, additive checksum at the end. */
const makeGme = (productId: number, bodyLength = 200) => {
  const bytes = new Uint8Array(0x60 + bodyLength + 4);
  const view = new DataView(bytes.buffer);
  view.setUint32(0x08, 0x238b, true);
  view.setUint32(0x14, productId, true);
  const version = 'CHOMPTECH DATA FORMAT CopyRight 2009 Ver2.10.0901';
  bytes[0x20] = version.length;
  for (let i = 0; i < version.length; i++) bytes[0x21 + i] = version.charCodeAt(i);
  for (let i = 0x60; i < bytes.length - 4; i++) bytes[i] = (i * 7) & 0xff;
  let sum = 0;
  for (let i = 0; i < bytes.length - 4; i++) sum = (sum + bytes[i]) >>> 0;
  view.setUint32(bytes.length - 4, sum, true);
  return bytes;
};
const chunks = (bytes: Uint8Array, size: number) => {
  const out: Array<Uint8Array> = [];
  for (let i = 0; i < bytes.length; i += size) out.push(bytes.subarray(i, i + size));
  return out;
};
const picked = (bytes: Uint8Array, chunkSize = 7) => ({
  size: bytes.length,
  header: bytes.subarray(0, 0x60),
  chunks: () => chunks(bytes, chunkSize),
});

// Why: the pen checks the magic 0x238b at 0x08 and the product id at 0x14
// (tttool GME-Format.md); readHeader reads exactly these.
test('reads magic and product id from a header', () => {
  assert.deepEqual(readHeader(makeGme(14999)), { productId: 14999 });
});

// Why: an HTML error page or an image under a .gme name must never reach the pen.
test('a file without the magic value is not a .gme', () => {
  const html = new TextEncoder().encode('<!DOCTYPE html><html><body>404</body></html>'.padEnd(200));
  assert.equal(readHeader(html), null);
  assert.equal(readHeader(new Uint8Array(0)), null);
});

// Why: the checksum is read in chunks; the last 4 bytes may span two chunks.
test('checksum is right for every chunk size and wrong after a cut', async () => {
  const gme = makeGme(5, 1000);
  for (const size of [1, 3, 4, 5, 64, 5000]) {
    assert.equal(await verifyChecksum(chunks(gme, size)), true, `chunk ${size}`);
  }
  assert.equal(await verifyChecksum(chunks(gme.subarray(0, 700), 64)), false);
});

const expected = { id: '14999', size: 0 };

// Why: the normal case: right magic, id and size.
test('a matching file is ok', async () => {
  const gme = makeGme(14999);
  assert.deepEqual(await checkPickedFile(picked(gme), { ...expected, size: gme.length }), {
    kind: 'ok',
  });
});

// Why: a wrong file (no tiptoi header) is refused, not asked about.
test('a foreign file is rejected', async () => {
  const png = new Uint8Array(300).fill(0x89);
  assert.deepEqual(await checkPickedFile(picked(png), { ...expected, size: 300 }), {
    kind: 'reject',
    reason: 'not-gme',
  });
});

// Why: an interrupted download has a valid header but fewer bytes; the
// checksum then fails, so it is refused.
test('a cut-off download is rejected as damaged', async () => {
  const gme = makeGme(14999, 1000);
  const cut = gme.subarray(0, 600);
  assert.deepEqual(await checkPickedFile(picked(cut), { ...expected, size: gme.length }), {
    kind: 'reject',
    reason: 'damaged',
  });
});

// Why: Ravensburger may have replaced a file since the last list refresh:
// other size, but intact. Then the app asks.
test('a complete file of another size needs confirmation', async () => {
  const gme = makeGme(14999, 500);
  assert.deepEqual(await checkPickedFile(picked(gme), { ...expected, size: gme.length + 10 }), {
    kind: 'confirm',
    reasons: ['size'],
  });
});

// Why: a tiptoi file of another product under a matching name is suspicious;
// the app asks instead of writing silently.
test('another product id needs confirmation', async () => {
  const gme = makeGme(68);
  assert.deepEqual(await checkPickedFile(picked(gme), { ...expected, size: gme.length }), {
    kind: 'confirm',
    reasons: ['other-id'],
  });
});

// Why: the checksum rule is confirmed on two real files only (review round 2,
// 2026-12-20); a file with the size of the list but a wrong checksum may still
// be fine, so the app asks instead of refusing.
test('a file of the right size with a wrong checksum needs confirmation', async () => {
  const gme = makeGme(14999, 500);
  gme[0x100] ^= 0xff;
  assert.deepEqual(await checkPickedFile(picked(gme), { ...expected, size: gme.length }), {
    kind: 'confirm',
    reasons: ['checksum'],
  });
});

// Why: wrong checksum and another size together mean a cut or broken
// download; that stays refused.
test('a wrong checksum and another size are rejected', async () => {
  const gme = makeGme(14999, 500);
  gme[0x100] ^= 0xff;
  assert.deepEqual(await checkPickedFile(picked(gme), { ...expected, size: gme.length + 1 }), {
    kind: 'reject',
    reason: 'damaged',
  });
});
