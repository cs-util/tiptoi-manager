import assert from 'node:assert/strict';
import test from 'node:test';

import {
  checkCatalog,
  refreshCatalog,
  stampCatalog,
  trackDecline,
} from './catalog.mjs';

const CDN = 'https://cdn.ravensburger.de/db/applications/';
const TODAY = '2026-12-20';
/** The audio id is the name unless a test needs files that share one. */
const file = (name, version = '20200101', size = 10, id = name) => ({
  fileName: `${name}.gme`,
  id,
  url: `${CDN}${encodeURIComponent(name)}.gme`,
  version,
  size,
});
const gone = (gameFile, unavailableSince = TODAY) => ({
  ...gameFile,
  unavailableSince,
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
const refresh = (products, files, entries = [], pages = {}, more = {}) => {
  const double = site(pages);
  return refreshCatalog({
    products,
    files,
    entries,
    readPage: double.readPage,
    today: TODAY,
    ...more,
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

// Why: age, category and title exist nowhere else; a gap of one week at the
// source must not cost them.
test('a file that is missing for a while is marked and comes back unmarked', async () => {
  const before = [product('00001', file('A'), file('B')), product('00002')];
  const missing = await refresh(before, [file('B')]);
  const marked = [product('00001', gone(file('A')), file('B')), before[1]];
  assert.deepEqual(missing.products, marked);

  const later = await refresh(
    marked,
    [file('B')],
    [],
    {},
    { today: '2027-01-03' }
  );
  assert.deepEqual(later.products, marked);

  const back = await refresh(marked, [file('A', '20270101'), file('B')]);
  assert.deepEqual(back.products, [
    product('00001', file('A', '20270101'), file('B')),
    before[1],
  ]);
});

// Why: WissenManage.gme belongs to 12 products; no page would name them all.
test('a renamed file is recognised by its audio id in every product', async () => {
  const before = [
    product('00001', file('Q1'), file('Alt', '1', 10, '7')),
    product('00002', file('Alt', '1', 10, '7')),
  ];
  const renamed = file('Voellig anders', '2', 11, '7');
  const { products, opened } = await refresh(
    before,
    [file('Q1'), renamed],
    [],
    {},
    { indexProblem: 'HTTP 503' }
  );
  assert.deepEqual(products, [
    product('00001', file('Q1'), renamed),
    product('00002', renamed),
  ]);
  assert.deepEqual(opened, []);

  // also when the new name arrives some weeks later
  const marked = [
    product('00001', gone(file('Alt', '1', 10, '7'), '2026-11-01')),
  ];
  const later = await refresh(marked, [renamed]);
  assert.deepEqual(later.products, [product('00001', renamed)]);
});

// Why: twelve quizzes share audio id 68; a new quiz must not replace another.
test('with a shared audio id only a clear name match counts as renamed', async () => {
  const quiz = (name) => file(name, '1', 10, '68');
  const before = [
    product('00001', quiz('WissenQuizzenPferde')),
    product('00002', quiz('WissenQuizzenHunde')),
    product('00003', quiz('mini Spielwelt Polizei Einsatz')),
  ];
  const { products } = await refresh(before, [
    quiz('WissenQuizzenPferde_RL'),
    quiz('WissenQuizzenMusik'),
    quiz('mini_Spielwelt_Polizei_Verkehr'),
  ]);
  assert.deepEqual(products.slice(2), [
    product('00001', quiz('WissenQuizzenPferde_RL')),
    product('00002', gone(quiz('WissenQuizzenHunde'))),
    product('00003', gone(quiz('mini Spielwelt Polizei Einsatz'))),
  ]);
  assert.deepEqual(
    products.slice(0, 2).map((p) => p.name),
    ['WissenQuizzenMusik', 'mini Spielwelt Polizei Verkehr']
  );

  // a shorter name is not the same name
  const police = product('00003', quiz('mini Spielwelt Polizei Einsatz'));
  const zoo = product('00004', quiz('Zoo'));
  const shorter = await refresh(
    [police, zoo],
    [quiz('Spielwelt Polizei'), quiz('Zoo')]
  );
  assert.equal(shorter.products.length, 3);

  // two missing files that fit one new name: no guess either
  const pair = [
    product('00001', quiz('WissenQuizzenPferde')),
    product('00002', quiz('WissenQuizzenPferde_RL')),
  ];
  const rivals = await refresh(pair, [quiz('WissenQuizzenPferde_2')]);
  assert.equal(rivals.products.length, 3);

  // two equally good candidates: no guess
  const twice = await refresh(before.slice(0, 1), [
    quiz('WissenQuizzenPferde_RL'),
    quiz('WissenQuizzenPferde_2'),
  ]);
  assert.deepEqual(
    twice.products.at(-1),
    product('00001', gone(quiz('WissenQuizzenPferde')))
  );
});

// Why: without names for the new files the list would fill with stand-ins.
test('an unusable overview stops the run only if a new file needs it', async () => {
  const before = [product('00001', file('A'))];
  const broken = { indexProblem: 'HTTP 503' };
  await assert.rejects(
    refresh(before, [file('A'), file('Neu')], [], {}, broken),
    /HTTP 503/
  );
  assert.deepEqual(
    (await refresh(before, [file('A')], [], {}, broken)).products,
    before
  );
  const withStandIn = await refresh(before, [file('A'), file('Neu')]);
  const again = await refresh(
    withStandIn.products,
    [file('A'), file('Neu')],
    [],
    {},
    broken
  );
  assert.deepEqual(again.products, withStandIn.products);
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

// Why: if name and audio id both change, the article page is the only link.
test('a new file is also searched on matching pages of known articles', async () => {
  const { products, opened } = await refresh(
    [product('00001', file('Bauernhof')), product('00002', file('Zoo'))],
    [file('Bauernhof_RL'), file('Zoo')],
    [entry('Zoo_00002', '00002'), entry('Bauernhof_00001', '00001')],
    {
      Bauernhof_00001: {
        title: 'Bauernhof',
        fileNames: ['Bauernhof_RL.gme', 'Zoo.gme'],
      },
    }
  );
  assert.deepEqual(opened, ['Bauernhof_00001']);
  assert.deepEqual(products, [
    product('00001', gone(file('Bauernhof')), file('Bauernhof_RL')),
    product('00002', file('Zoo')),
  ]);
});

// Why: the page settles what a shared audio id leaves open, and then for all
// products with the old file; several pages can also share one new file.
test('a new file found on a page reaches every product it belongs to', async () => {
  const old = file('Quiz_Alt', '1', 10, '68');
  const other = file('Quiz_Rest', '1', 10, '68');
  const fresh = file('Quiz_Frisch', '1', 10, '68');
  const renamed = await refresh(
    [product('00001', old), product('00002', old), product('00003', other)],
    [fresh, other],
    [entry('Quiz_Frisch_00001', '00001')],
    { Quiz_Frisch_00001: { title: 'x', fileNames: ['Quiz_Frisch.gme'] } }
  );
  assert.deepEqual(renamed.products, [
    product('00001', fresh),
    product('00002', fresh),
    product('00003', other),
  ]);

  const page = { title: 'x', fileNames: ['Verwaltung.gme'] };
  const shared = await refresh(
    [product('00001', file('A')), product('00002', file('B'))],
    [file('A'), file('B'), file('Verwaltung')],
    [
      entry('Verwaltung_00001', '00001'),
      entry('Verwaltung_00002', '00002'),
      entry('Verwaltung_neu_00002', '00002'),
    ],
    {
      Verwaltung_00001: page,
      Verwaltung_00002: page,
      Verwaltung_neu_00002: page,
    }
  );
  assert.deepEqual(shared.products, [
    product('00001', file('A'), file('Verwaltung')),
    product('00002', file('B'), file('Verwaltung')),
  ]);
});

// Why: most pages with several numbers describe an old and a new edition with
// different audio files; the old edition must not get the new file.
test('a new number next to a known one becomes its own product', async () => {
  const before = [product('41802', file('Englisch'))];
  const pages = (...names) => ({
    Englisch_41802_49999: {
      title: 'Englisch',
      fileNames: names.map((name) => `${name}.gme`),
    },
  });
  const entries = [entry('Englisch_41802_49999', '41802', '49999')];

  const edition = await refresh(
    before,
    [file('Englisch'), file('Englisch_RL')],
    entries,
    pages('Englisch', 'Englisch_RL')
  );
  assert.deepEqual(
    edition.products.map((p) => [p.id, p.gameFiles]),
    [
      ['49999', [file('Englisch_RL')]],
      ['41802', [file('Englisch')]],
    ]
  );

  const sameFile = await refresh(
    before,
    [file('Englisch')],
    entries,
    pages('Englisch')
  );
  assert.deepEqual(sameFile.products[0].gameFiles, [file('Englisch')]);

  const unclear = await refresh(
    [...before, product('00009', file('Zoo'))],
    [file('Englisch'), file('Zoo')],
    entries,
    pages('Englisch', 'Zoo')
  );
  assert.equal(unclear.products.length, 2);
  assert.match(unclear.log.join('\n'), /49999/);
});

// Why: same reason, for a page whose numbers are all known already.
test('a new file is not handed to editions that keep their own file', async () => {
  const entries = [entry('Uhrzeit_00001_00002', '00001', '00002')];
  const pages = {
    Uhrzeit_00001_00002: { title: 'x', fileNames: ['Uhrzeit_Neu.gme'] },
  };
  const fileNames = async (before, files) =>
    (await refresh(before, files, entries, pages)).products.map((p) => [
      p.id,
      p.gameFiles.map((f) => f.fileName).join(),
    ]);
  assert.deepEqual(
    await fileNames(
      [product('00001', file('Uhrzeit')), product('00002', file('Uhrzeit_RL'))],
      [file('Uhrzeit'), file('Uhrzeit_Neu')]
    ),
    [
      ['00001', 'Uhrzeit.gme'],
      ['00002', 'Uhrzeit_RL.gme,Uhrzeit_Neu.gme'],
    ]
  );
  assert.deepEqual(
    await fileNames(
      [product('00001', file('Uhrzeit')), product('00002', file('Uhrzeit'))],
      [file('Uhrzeit'), file('Uhrzeit_Neu')]
    ),
    [
      ['00001', 'Uhrzeit.gme,Uhrzeit_Neu.gme'],
      ['00002', 'Uhrzeit.gme,Uhrzeit_Neu.gme'],
    ]
  );
  assert.deepEqual(
    await fileNames(
      [product('00001', file('Uhrzeit')), product('00002', file('Uhrzeit_RL'))],
      [file('Uhrzeit'), file('Uhrzeit_RL'), file('Uhrzeit_Neu')]
    ),
    [
      ['file-Uhrzeit_Neu.gme', 'Uhrzeit_Neu.gme'],
      ['00001', 'Uhrzeit.gme'],
      ['00002', 'Uhrzeit_RL.gme'],
    ]
  );
});

// Why: these pages would otherwise yield nameless or empty products.
test('pages without title or published file are skipped, doubles merged', async () => {
  const { products, opened } = await refresh(
    [product('00001', file('A'))],
    [file('A'), file('Neu')],
    [
      entry('Neu_Leer_10001', '10001'),
      entry('Neu_Alt_10002', '10002'),
      entry('Neu_Eins_10003', '10003'),
      entry('Neu_Zwei_10003', '10003'),
    ],
    {
      Neu_Leer_10001: { title: '', fileNames: ['Neu.gme'] },
      Neu_Alt_10002: { title: 'Alt', fileNames: ['Weg.gme'] },
      Neu_Eins_10003: { title: 'Neu', fileNames: ['Neu.gme'] },
      Neu_Zwei_10003: { title: 'Neu 2', fileNames: ['Neu.gme'] },
    }
  );
  assert.deepEqual(
    products.map((p) => [p.id, p.name]),
    [
      ['10003', 'Neu'],
      ['00001', 'Book 00001'],
    ]
  );
  assert.deepEqual(opened.length, 3);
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

// Why: the search on known pages is a guess and must stay just as modest.
test('the search on known pages keeps to its limits', async () => {
  const numbered = (count, name) =>
    Array.from({ length: count }, (_, i) =>
      entry(`${name(i)}_${40000 + i}`, `${40000 + i}`)
    );
  const known = (entries) =>
    entries.map((e) => product(e.articleNumbers[0], file('A')));

  const similar = numbered(6, () => 'Dinosaurier');
  const one = await refresh(
    known(similar),
    [file('A'), file('Dinosaurier_RL')],
    similar
  );
  assert.equal(one.opened.length, 3);

  const many = numbered(25, (i) => `Thema${i}`);
  const files = many.map((_, i) => file(`Thema${i}_RL`));
  const all = await refresh(known(many), [file('A'), ...files], many);
  assert.equal(all.opened.length, 20);

  const vague = [entry('Tiere_im_Garten_40000', '40000')];
  const third = await refresh(
    known(vague),
    [file('A'), file('Tiere_unter_Wasser')],
    vague
  );
  assert.deepEqual(third.opened, []);

  // a page of an unknown article is not read a second time
  const fruitless = await refresh(
    [product('00001', file('A'))],
    [file('A'), file('Neu_Spiel')],
    [entry('Neu_Spiel_00002', '00002')],
    { Neu_Spiel_00002: { title: 'x', fileNames: [] } }
  );
  assert.equal(fruitless.opened.length, 1);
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
      once.products.flatMap((p) =>
        p.gameFiles.filter((f) => !f.unavailableSince).map((f) => f.fileName)
      )
    );
    for (const { id } of before)
      assert.ok(once.products.some((p) => p.id === id));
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
  assert.equal(checkCatalog([], []).length, 2);
  const noFiles = list(100).map((p, i) => (i < 6 ? product(p.id) : p));
  assert.match(checkCatalog(list(100), noFiles).join(), /files/);
});

// Why: files only get marked, so the loss shows in the available ones; against
// the previous week alone, 4 % less every week would never be noticed.
test('the guard counts available files against the highest number so far', () => {
  const list = (total, available) =>
    Array.from({ length: total }, (_, i) => {
      const gameFile = file(`Datei${i}`);
      return product(`${10000 + i}`, i < available ? gameFile : gone(gameFile));
    });
  assert.deepEqual(checkCatalog(list(100, 100), list(100, 95), 100), []);
  assert.match(
    checkCatalog(list(100, 95), list(100, 94), 100).join(),
    /only 94 files/
  );
});

// Why: a few new books without a page are normal, a flood means that the names
// at the source have changed.
test('the guard accepts 10 new stand-ins per run, not 11', async () => {
  const before = Array.from({ length: 50 }, (_, i) =>
    product(`${10000 + i}`, file(`Datei${i}`))
  );
  const source = (count) => [
    ...before.flatMap((p) => p.gameFiles),
    ...Array.from({ length: count }, (_, i) => file(`Neu${i}`)),
  ];
  const ten = await refresh(before, source(10));
  assert.deepEqual(checkCatalog(before, ten.products), []);
  const eleven = await refresh(before, source(11));
  assert.match(checkCatalog(before, eleven.products).join(), /11 new/);
  assert.deepEqual(checkCatalog(ten.products, eleven.products), []);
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
    'lookalike ending': withFile({
      url: 'https://evilcdn.ravensburger.de/A.gme',
    }),
    'path in file name': withFile({ fileName: '../A.gme' }),
    'control character in file name': withFile({ fileName: 'A\u202E.gme' }),
    'other file type': withFile({ fileName: 'A.exe' }),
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
    peakFiles: 1,
    products: [product('00001', file('A'))],
  };
  const stamp = (products, today) => stampCatalog(before, products, today);
  const same = [product('00001', file('A'))];
  assert.equal(stamp(same, '2026-01-26'), before);
  assert.deepEqual(stamp(same, '2026-02-02'), {
    ...before,
    checkedAt: '2026-02-02',
  });
  assert.deepEqual(stamp([product('00002')], '2026-01-06'), {
    modifiedAt: '2026-01-06',
    checkedAt: '2026-01-06',
    peakFiles: 1,
    floorFiles: 1,
    products: [product('00002')],
  });
  const more = [product('00001', file('A'), file('B'))];
  assert.equal(stamp(more, '2026-01-06').peakFiles, 2);
});

// Why: the app matches a downloaded file by its normalized name; two list
// files with the same key would let one book's file land under the other's
// name. Such a list must not be published (review 2026-12-20).
test('the guard rejects file names that differ only in case or form', () => {
  const a = product('00001', file('Buch'));
  const b = product('00002', file('BUCH'));
  assert.match(checkCatalog([a, b], [a, b]).join(), /same name as Buch\.gme/);
  const shared = product('00003', file('Buch'));
  assert.deepEqual(checkCatalog([a, shared], [a, shared]), []);
});

// Why: a stable decline must be acceptable after several weeks, but a
// collapse to less than half or to nothing never.
test('with allowFileDecline only a collapse of the files is a problem', () => {
  const list = (n) =>
    Array.from({ length: 100 }, (_, i) =>
      product(`${10000 + i}`, i < n ? file(`Datei${i}`) : gone(file(`Datei${i}`)))
    );
  const allow = { allowFileDecline: true };
  assert.match(checkCatalog(list(100), list(80)).join(), /only 80 files/);
  assert.deepEqual(checkCatalog(list(100), list(80), 100, allow), []);
  assert.match(checkCatalog(list(100), list(49), 100, allow).join(), /only 49 files/);
  assert.match(checkCatalog(list(100), list(0), 100, allow).join(), /only 0 files/);
});

// Why: after an accepted decline the old peak must no longer block every run.
test('stampCatalog can reset the peak', () => {
  const before = {
    modifiedAt: '2026-01-01',
    checkedAt: '2026-01-05',
    peakFiles: 2,
    products: [product('00001', file('A'), file('B'))],
  };
  const fewer = [product('00001', file('A'), gone(file('B')))];
  assert.equal(stampCatalog(before, fewer, '2026-01-06').peakFiles, 2);
  assert.equal(stampCatalog(before, fewer, '2026-01-06', { resetPeak: true }).peakFiles, 1);
});

// Why: three runs by hand on day 0 and one on day 21 are not four weekly
// observations; a run counts only 5 days or more after the last counted one
// (review round 2, 2026-12-20).
test('trackDecline counts only runs at least 5 days apart', () => {
  const gone = ['A.gme'];
  let state = null;
  let accept = false;
  for (const day of ['2027-01-01', '2027-01-01', '2027-01-02', '2027-01-22']) {
    ({ state, accept } = trackDecline(state, gone, day));
  }
  assert.equal(state.runs, 2);
  assert.equal(accept, false);
  for (const day of ['2027-01-27', '2027-02-01']) {
    ({ state, accept } = trackDecline(state, gone, day));
  }
  assert.equal(state.runs, 4);
  assert.equal(accept, true);
});
