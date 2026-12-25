import assert from 'node:assert/strict';
import test from 'node:test';

import { booksOnPen, completedFiles, deletableFiles, filterBooks, mergeGameFiles } from './batch.ts';
import type { GameFile, Product } from './types.ts';

const file = (fileName: string, size = 100): GameFile => ({
  fileName,
  id: '1',
  url: `https://x/${fileName}`,
  version: '1',
  size,
});
const book = (id: string, files: Array<GameFile>, name = id, categories = ['Bücher']): Product => ({
  id,
  name,
  categories,
  images: [],
  gameFiles: files,
});
const shared = file('Manage.gme', 5);

// Why: 12 quiz products share one file; it must be downloaded and copied once.
test('a file used by several products appears once', () => {
  const merged = mergeGameFiles([
    book('a', [file('A.gme'), shared]),
    book('b', [file('B.gme'), { ...shared, fileName: 'manage.gme' }]),
  ]);
  assert.deepEqual(
    merged.map((f) => f.fileName),
    ['A.gme', 'Manage.gme', 'B.gme']
  );
});

// Why: the shared file alone must not make 11 other quizzes look like they are on the pen.
test('only books whose own files are on the pen are shown', () => {
  const products = [book('a', [file('A.gme'), shared]), book('b', [file('B.gme'), shared])];
  const { books, unknown } = booksOnPen(products, [
    { name: 'A.GME', size: 100 },
    { name: 'Manage.gme', size: 5 },
  ]);
  assert.deepEqual(
    books.map((b) => [b.product.id, b.state]),
    [['a', 'installed']]
  );
  assert.deepEqual(unknown, []);
});

// Why: reprints share exactly the same file; the pen has one book, not two.
test('products with identical files are one entry', () => {
  const products = [book('a', [file('A.gme')], 'Old'), book('b', [file('A.gme')], 'New')];
  const { books } = booksOnPen(products, [{ name: 'A.gme', size: 100 }]);
  assert.equal(books.length, 1);
  assert.deepEqual(
    books[0].alsoFor.map((p) => p.id),
    ['b']
  );
});

// Why: own recordings and half-installed books must stay visible, otherwise they cannot be deleted.
test('files outside every shown book are listed', () => {
  const products = [book('a', [file('A.gme'), shared])];
  const { books, unknown } = booksOnPen(products, [
    { name: 'Mine.gme', size: 1 },
    { name: 'Manage.gme', size: 5 },
  ]);
  assert.equal(books.length, 0);
  assert.deepEqual(
    unknown.map((f) => f.name),
    ['Mine.gme', 'Manage.gme']
  );
});

// Why: another edition of a file is on the pen: the book is there, but can be updated.
test('an outdated file still counts as a book on the pen', () => {
  const { books } = booksOnPen([book('a', [file('A.gme')])], [{ name: 'A.gme', size: 99 }]);
  assert.equal(books[0].state, 'update');
});

// Why: if the pen is full after four of six books, those four are done and must be recorded.
test('files before the failed one are complete', () => {
  const names = ['a', 'b', 'c'];
  assert.deepEqual(completedFiles(names, { ok: true }), names);
  assert.deepEqual(completedFiles(names, { ok: false, fileName: 'c' }), ['a', 'b']);
  assert.deepEqual(completedFiles(names, { ok: false, fileName: 'a' }), []);
  assert.deepEqual(completedFiles(names, { ok: false, fileName: 'unknown' }), []);
});

// Why: on a phone people type single words in any order and without umlauts or signs.
test('search finds words in any order, by umlaut spelling and by number', () => {
  const products = [
    book('49228', [file('A.gme')], 'Wieso? Weshalb? Warum? Alles über den Körper'),
    book('00124', [file('B.gme')], 'Schatzsuche', ['Spiele']),
  ];
  const ids = (term: string, cats?: Array<string>) => filterBooks(products, term, cats).map((p) => p.id);
  assert.deepEqual(ids('körper wieso'), ['49228']);
  assert.deepEqual(ids('koerper'), ['49228']);
  assert.deepEqual(ids('korper'), ['49228']);
  assert.deepEqual(ids('00124'), ['00124']);
  assert.deepEqual(ids('  '), ['49228', '00124']);
  assert.deepEqual(ids('', ['Spiele']), ['00124']);
  assert.deepEqual(ids('körper', ['Spiele']), []);
});

// Why: books share files; deleting one book must not break another one on the pen.
test('deletableFiles keeps files another book on the pen needs', () => {
  const a = book('a', [file('Own.gme'), file('Shared.gme')]);
  const b = book('b', [file('Other.gme'), file('shared.GME')]);
  const pen = ['own.gme', 'Shared.gme', 'Other.gme'].map((name) => ({ name, size: 1 }));
  const names = (books: Array<Product>) => deletableFiles(a, books, pen).map((f) => f.name);
  assert.deepEqual(names([a, b]), ['own.gme']);
  assert.deepEqual(names([a]), ['own.gme', 'Shared.gme']);
});

// Why: planInstall calls such a book installed; it must not vanish from the pen's list.
test('booksOnPen shows a book whose only missing file is no longer offered', () => {
  const b = book('a', [file('Own.gme'), { ...file('Gone.gme'), unavailableSince: '2026-01-01' }]);
  const pen = [{ name: 'Own.gme', size: 100 }];
  assert.deepEqual(
    booksOnPen([b], pen).books.map((x) => x.product.id),
    ['a']
  );
  const onlyGone = book('b', [{ ...file('Gone.gme'), unavailableSince: '2026-01-01' }]);
  assert.equal(booksOnPen([onlyGone], pen).books.length, 0);
});
