import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { matchSelected, normalizeFileName } from './names.ts';

const expected = [
  { fileName: 'WissenQuizzen3.gme', size: 24567555 },
  { fileName: 'WissenManage.gme', size: 18213 },
];

// Why: on the phone the download was named "WissenManage (1).gme"; without
// this the app would not find the file.
test('a download with " (1)" still matches its catalog file', () => {
  const picked = { name: 'WissenManage (1).gme', size: 18213 };
  const result = matchSelected([picked], expected);
  assert.equal(result.matches['WissenManage.gme'], picked);
  assert.deepEqual(result.unmatched, []);
});

// Why: the URL encodes spaces as %20, and some browsers keep that in the file
// name; file systems may change case or the Unicode form of umlauts.
test('%20, case and Unicode form are ignored', () => {
  assert.equal(
    normalizeFileName('Expedition%20Wissen%20-%20Musik (2).GME'),
    normalizeFileName('Expedition Wissen - Musik.gme')
  );
  assert.equal(
    normalizeFileName('Meine scho\u0308nsten Weihnachtslieder.gme'),
    normalizeFileName('Meine schönsten Weihnachtslieder.gme')
  );
});

// Why: a file that fits no entry must never go onto the pen under a wrong name.
test('a file of another product stays unmatched', () => {
  const picked = { name: 'Mein_Lieder-Spiel.gme', size: 5605040 };
  const result = matchSelected([picked], expected);
  assert.deepEqual(result.matches, {});
  assert.deepEqual(result.unmatched, [picked]);
});

// Why: picking an old and a new download of the same file at once is easy on a
// phone; the one with the expected size must win.
test('of two copies the one with the expected size wins', () => {
  const broken = { name: 'WissenManage.gme', size: 100 };
  const good = { name: 'WissenManage (1).gme', size: 18213 };
  const result = matchSelected([broken, good], expected);
  assert.equal(result.matches['WissenManage.gme'], good);
  assert.deepEqual(result.duplicates, [broken]);
});

// Why: the matching ignores a few differences; it must not merge two real
// file names of the list.
test('no two catalog file names normalize to the same key', () => {
  const catalog = JSON.parse(
    readFileSync(new URL('../../public/catalog/de_DE.json', import.meta.url), 'utf8')
  );
  const names = new Set<string>(
    catalog.products.flatMap((p: any) => p.gameFiles.map((f: any) => f.fileName))
  );
  const keys = new Set([...names].map(normalizeFileName));
  assert.equal(keys.size, names.size);
});

/** Small seeded generator so a failure can be replayed. */
const rng = (seed: number) => () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
};
const ALPHABET = 'abcXYZ09 _-.äöüßÄ&';
const randomName = (r: () => number) => {
  let s = '';
  const n = 1 + Math.floor(r() * 12);
  for (let i = 0; i < n; i++) s += ALPHABET[Math.floor(r() * ALPHABET.length)];
  return `${s.trim() || 'x'}.gme`;
};
/** What a browser or phone may do to a name while downloading it. */
const mangle = (name: string, r: () => number) => {
  let s = name;
  if (r() < 0.5) s = s.replace(/\.gme$/, ` (${1 + Math.floor(r() * 9)}).gme`);
  if (r() < 0.5) s = s.toUpperCase();
  if (r() < 0.5) s = s.replace(/ /g, '%20');
  if (r() < 0.5) s = s.normalize('NFD');
  return s;
};

// Why: property over many names: every download mangling of a name matches
// it, and never another name that differs in more than these manglings.
test('property: mangled names match their original and nothing else', () => {
  const r = rng(20261220);
  for (let i = 0; i < 2000; i++) {
    const a = randomName(r);
    const b = randomName(r);
    const picked = { name: mangle(a, r), size: 1 };
    const result = matchSelected([picked], [
      { fileName: a, size: 1 },
      ...(normalizeFileName(a) === normalizeFileName(b) ? [] : [{ fileName: b, size: 1 }]),
    ]);
    assert.equal(result.matches[a], picked, `case ${i}: ${picked.name} -> ${a}`);
    if (normalizeFileName(a) !== normalizeFileName(b)) {
      assert.equal(result.matches[b], undefined, `case ${i}: ${picked.name} !-> ${b}`);
    }
  }
});
