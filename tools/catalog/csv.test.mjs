import assert from 'node:assert/strict';
import test from 'node:test';

import { fileNameFromUrl, parseAudioFiles } from './csv.mjs';

const BASE = 'https://cdn.ravensburger.de/db/applications/';
const HEAD = [
  'CSV file version,Firmware version,Firmware checksum,Firmware download address,Firmware size',
  '26092403,7GE026,1364532509,https://cdn.ravensburger.de/db/Update7GE.upd,13804282',
  'Items._id,Items._version,Items._url,Items._fileName,Items._fileSize',
  '0,220209.7,https://cdn.ravensburger.de/db/zc-p20217_ota.bin,zc-p20217_ota,1778465',
].join('\n');
const csv = (...rows) => `${HEAD}\n${rows.join('\n')}\n"",,,,Ravensburger\n`;

// Why: the archive encodes some names twice; both spellings must link up.
test('file names are decoded completely and never throw', () => {
  for (const name of ['WWW Zoo.gme', 'Mein großer Kalender.gme', 'A_b-1.gme']) {
    const once = encodeURIComponent(name);
    assert.equal(fileNameFromUrl(BASE + once), name);
    assert.equal(fileNameFromUrl(BASE + encodeURIComponent(once)), name);
  }
  assert.equal(fileNameFromUrl(BASE + '100%.gme'), '100%.gme');
  assert.equal(fileNameFromUrl(BASE + 'Wo%CC%88rter.gme'), 'W\u00f6rter.gme');
});

// Why: firmware rows and the trailer are no audio files, and the name column is
// not UTF-8, so the name has to come from the address.
test('only .gme rows are returned, named after their address', () => {
  const files = parseAudioFiles(
    csv(
      `105,20260327,${BASE}WWW%20Zoo.gme,WWW Zoo,47620821`,
      `7,20200101,${BASE}Gro%C3%9F.gme,Gro\uFFFD,12`
    )
  );
  assert.deepEqual(files, [
    {
      fileName: 'WWW Zoo.gme',
      id: '105',
      url: `${BASE}WWW%20Zoo.gme`,
      version: '20260327',
      size: 47620821,
    },
    {
      fileName: 'Groß.gme',
      id: '7',
      url: `${BASE}Gro%C3%9F.gme`,
      version: '20200101',
      size: 12,
    },
  ]);
});

// Why: a file cut in the middle of a row or an error page must stop the run.
test('damaged input is rejected', () => {
  const row = `105,20260327,${BASE}WWW%20Zoo.gme,WWW Zoo,47620821`;
  assert.throws(() => parseAudioFiles('<html>Not found</html>'), /header/);
  assert.throws(() => parseAudioFiles(`${HEAD}\n105,2026,https://cdn`), /row/);
  assert.throws(() => parseAudioFiles(csv('105,2026,https://cdn')), /row/);
  assert.throws(
    () => parseAudioFiles(csv(row.replace('47620821', ''))),
    /size/
  );
});

// Why: a cut at a line end, or inside the last size, leaves only valid rows;
// the trailer is the one sign that the list is complete.
test('a list without its trailer is incomplete', () => {
  const text = csv(`105,20260327,${BASE}WWW%20Zoo.gme,WWW Zoo,47620821`);
  const trailer = '"",,,,Ravensburger\n';
  assert.ok(text.endsWith(trailer));
  assert.equal(parseAudioFiles(text.replaceAll('\n', '\r\n')).length, 1);
  for (const cut of [1, 2, 4]) {
    const end = text.length - trailer.length - cut;
    assert.throws(() => parseAudioFiles(text.slice(0, end)), /incomplete/);
  }
});

// Why: two rows for one file would otherwise depend on the row order.
test('the newest version of a repeated file wins in any order', () => {
  const row = (v) => `1,${v},${BASE}A.gme,A,5`;
  for (const rows of [
    [row(20200101), row(20250101)],
    [row(20250101), row(20200101)],
  ]) {
    const files = parseAudioFiles(csv(...rows));
    assert.deepEqual(
      files.map((f) => f.version),
      ['20250101']
    );
  }
});
