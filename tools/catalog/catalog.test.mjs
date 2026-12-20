import assert from 'node:assert/strict';
import test from 'node:test';

import { checkCatalog, refreshCatalog, stampCatalog } from './catalog.mjs';

const CDN = 'https://cdn.ravensburger.de/db/applications/';
const file = (name, version = '20200101', size = 10) => ({
  fileName: `${name}.gme`,
  id: '1',
  url: `${CDN}${encodeURIComponent(name)}.gme`,
  version,
  size,
});
const product = (id, ...gameFiles) => ({
  id,
  name: `Book ${id}`,
  categories: ['Bücher'],
  ageFrom: 4,
  images: [
    {
      url: `https://ravensburger.cloud/images/produktseiten/210/${id}.jpg`,
      dimension: '210',
    },
  ],
  shopUrl: `https://www.ravensburger.de/${id}/product.html`,
  gameFiles,
});
const entry = (name, ...articleNumbers) => ({
  url: `https://service.ravensburger.de/${name}`,
  name,
  category: 'Spiele',
  articleNumbers,
});

/** Service site double: pages by address; records which ones were opened. */
const site = (pages) => {
  const opened = [];
  return {
    opened,
    readPage: async (url) => {
      opened.push(url.split('/').pop());
      const page = pages[url.split('/').pop()];
      if (!page) throw new Error('HTTP 500');
      return page;
    },
  };
};
const refresh = (products, files, entries = [], pages = {}) => {
  const double = site(pages);
  return refreshCatalog({
    products,
    files,
    entries,
    readPage: double.readPage,
  }).then((result) => ({ ...result, opened: double.opened }));
};

// Why: the main weekly case; several products share one file, some have two.
test('known files get the current version, size and address everywhere', async () => {
  const shared = file('Shared');
  const before = [
    product('00001', file('A'), shared),
    product('00002', shared),
  ];
  const { products, opened } = await refresh(before, [
    file('Shared', '20260101', 99),
    file('A'),
  ]);
  assert.deepEqual(products, [
    product('00001', file('A'), file('Shared', '20260101', 99)),
    product('00002', file('Shared', '20260101', 99)),
  ]);
  assert.deepEqual(opened, []);
});

// Why: pens and covers never had a file; they must not count as discontinued.
test('discontinued files disappear, products that never had one stay', async () => {
  const { products } = await refresh(
    [product('00001', file('Gone')), product('00002')],
    []
  );
  assert.deepEqual(products, [product('00002')]);
});

// Why: new books are the reason for the weekly run.
test('an unknown article becomes a product; known articles are not opened', async () => {
  const { products, opened } = await refresh(
    [product('00001', file('A'))],
    [file('A'), file('Neu')],
    [entry('Buch_A_00001', '00001'), entry('Neu_00237', '00237')],
    { Neu_00237: { title: 'Neues Spiel', fileNames: ['Neu.gme'] } }
  );
  assert.deepEqual(opened, ['Neu_00237']);
  assert.deepEqual(products, [
    {
      id: '00237',
      name: 'Neues Spiel',
      categories: ['Spiele'],
      images: [
        {
          url: 'https://ravensburger.cloud/images/produktseiten/210/00237.jpg',
          dimension: '210',
        },
      ],
      shopUrl: 'https://www.ravensburger.de/00237/product.html',
      gameFiles: [file('Neu')],
    },
    product('00001', file('A')),
  ]);
});

// Why: a renamed file leaves its product empty for a moment; the product and
// its age data must survive.
test('a new file is also searched on matching pages of known articles', async () => {
  const { products, opened } = await refresh(
    [product('00001', file('Bauernhof')), product('00002', file('Zoo'))],
    [file('Bauernhof_RL'), file('Zoo')],
    [entry('Zoo_00002', '00002'), entry('Bauernhof_00001', '00001')],
    {
      Bauernhof_00001: { title: 'Bauernhof', fileNames: ['Bauernhof_RL.gme'] },
    }
  );
  assert.deepEqual(opened, ['Bauernhof_00001']);
  assert.deepEqual(products, [
    product('00001', file('Bauernhof_RL')),
    product('00002', file('Zoo')),
  ]);
});

// Why: the stand-in must give way to the real entry once the page exists.
test('a file without a page gets a stand-in that is replaced later', async () => {
  const files = [file('A'), file('Mein_Spiel')];
  const first = await refresh([product('00001', file('A'))], files, [], {});
  assert.equal(first.products.length, 2);
  assert.equal(first.products[0].name, 'Mein Spiel');
  assert.deepEqual(checkCatalog(first.products, first.products), []);

  const again = await refresh(first.products, files, [], {});
  assert.deepEqual(again.products, first.products);

  const later = await refresh(
    first.products,
    files,
    [entry('Mein_Spiel_00300', '00300')],
    {
      Mein_Spiel_00300: { title: 'Mein Spiel!', fileNames: ['Mein_Spiel.gme'] },
    }
  );
  assert.deepEqual(
    later.products.map((p) => p.id),
    ['00300', '00001']
  );
});

// Why: robots.txt asks for restraint, and pages that never lead to a file must
// not use up the budget of real novelties.
test('at most 20 pages are opened, matching names first, errors are survived', async () => {
  const entries = Array.from({ length: 30 }, (_, i) =>
    entry(`Seite_${40000 + i}`, `${40000 + i}`)
  );
  entries.push(entry('Kronjuwelen_00238', '00238'));
  const { products, opened, log } = await refresh(
    [product('00001', file('A'))],
    [file('A'), file('SMART_Kronjuwelen')],
    entries,
    {
      Kronjuwelen_00238: {
        title: 'Kronjuwelen',
        fileNames: ['SMART_Kronjuwelen.gme'],
      },
    }
  );
  assert.equal(opened.length, 20);
  assert.equal(opened[0], 'Kronjuwelen_00238');
  assert.equal(products[0].id, '00238');
  assert.match(log.join('\n'), /HTTP 500/);
});

// Why: property over random lists: every file of the source ends up in the
// list, and refreshing twice equals refreshing once.
test('no file is lost and a second refresh changes nothing', async () => {
  let seed = 7;
  const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 100; round++) {
    const files = Array.from({ length: 1 + random(12) }, (_, i) =>
      file(`Datei${i}`, `${20200101 + random(5)}`, 1 + random(50))
    );
    const before = Array.from({ length: random(8) }, (_, i) =>
      product(
        `${10000 + i}`,
        ...Array.from({ length: random(3) }, () => random(15))
          .filter((n, at, all) => all.indexOf(n) === at)
          .map((n) => file(`Datei${n}`))
      )
    );
    const once = await refresh(before, files);
    const listed = new Set(
      once.products.flatMap((p) => p.gameFiles.map((f) => f.fileName))
    );
    assert.deepEqual([...listed].sort(), files.map((f) => f.fileName).sort());
    const twice = await refresh(once.products, files);
    assert.deepEqual(twice.products, once.products);
  }
});

// Why: the guard is the only thing between a broken source and the app.
test('the guard accepts 95 % and rejects less', () => {
  const list = (n) =>
    Array.from({ length: n }, (_, i) =>
      product(`${10000 + i}`, file(`Datei${i}`))
    );
  assert.deepEqual(checkCatalog(list(100), list(95)), []);
  assert.equal(checkCatalog(list(100), list(94)).length, 2);
  assert.notDeepEqual(checkCatalog([], []), []);
  const noFiles = list(100).map((p, i) => (i < 6 ? product(p.id) : p));
  assert.match(checkCatalog(list(100), noFiles).join(), /files/);
});

// Why: each of these would be visible or harmful in the app.
test('the guard rejects empty titles, missing sizes and foreign addresses', () => {
  const good = product('00001', file('A'));
  const withFile = (change) => ({
    ...good,
    gameFiles: [{ ...good.gameFiles[0], ...change }],
  });
  const image = (url) => ({ ...good, images: [{ url, dimension: '210' }] });
  const bad = {
    'empty title': { ...good, name: ' ' },
    'missing size': withFile({ size: undefined }),
    'zero size': withFile({ size: 0 }),
    'missing version': withFile({ version: '' }),
    'http address': withFile({ url: good.gameFiles[0].url.replace('s:', ':') }),
    'foreign host': withFile({ url: 'https://example.org/A.gme' }),
    'lookalike host': withFile({
      url: 'https://cdn.ravensburger.de.example.org/A.gme',
    }),
    'foreign image': image('https://example.org/a.jpg'),
    'script address': image('javascript:alert(1)'),
    'foreign shop': { ...good, shopUrl: 'https://example.org/' },
    'no category': { ...good, categories: [] },
  };
  assert.deepEqual(checkCatalog([good], [good]), []);
  for (const [name, entryToTest] of Object.entries(bad)) {
    assert.equal(checkCatalog([good], [entryToTest]).length, 1, name);
  }
  assert.match(checkCatalog([good], [good, good]).join(), /twice/);
});

// Why: the weekly run should only commit when something changed, but at least
// every 30 days, or GitHub switches the schedule off.
test('the check date moves on changes and before 30 days are over', () => {
  const before = {
    modifiedAt: '2026-01-01',
    checkedAt: '2026-01-05',
    products: [product('00001')],
  };
  const stamp = (products, today) => stampCatalog(before, products, today);
  const same = [product('00001')];
  assert.equal(stamp(same, '2026-01-26'), before);
  assert.deepEqual(stamp(same, '2026-02-02'), {
    ...before,
    checkedAt: '2026-02-02',
  });
  assert.deepEqual(stamp([product('00002')], '2026-01-06'), {
    modifiedAt: '2026-01-06',
    checkedAt: '2026-01-06',
    products: [product('00002')],
  });
});
