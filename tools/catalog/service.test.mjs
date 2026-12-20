import assert from 'node:assert/strict';
import test from 'node:test';

import {
  nameMatch,
  parseArticlePage,
  parseIndex,
  titleFromFileName,
} from './service.mjs';

const ROOT =
  'https://service.ravensburger.de/tiptoi%C2%AE/tiptoi%C2%AE_Audiodateien';
const link = (path) => `<a href="${ROOT}/${path}" rel="internal">x</a>`;

// Why: group, article numbers and address all come from the link itself.
test('the index yields one entry per article page', () => {
  const book = `Audiodateien_tiptoi%C2%AE_B%C3%BCcher/tiptoi%C2%AE_Audiodatei_W%C3%B6rterbuch_41802_und_49285`;
  const quiz = `Audiodateien_tiptoi%C2%AE_Wieso%3F_Weshalb%3F_Warum%3F_Quiz/tiptoi%C2%AE_Insekten_49312`;
  const globe = `Audiodateien_tiptoi%C2%AE_Globen/Globus_00787%2F%2F00558_und_Puzzleball_00515`;
  const { entries, unnumbered } = parseIndex(
    [
      link('Audiodateien_tiptoi%C2%AE_B%C3%BCcher'),
      link(book),
      link(book),
      link(quiz),
      link(globe),
      '<a href="https://service.ravensburger.de/Special:Search">x</a>',
    ].join('')
  );
  assert.deepEqual(
    entries.map((e) => [e.url, e.category, e.articleNumbers]),
    [
      [`${ROOT}/${book}`, 'Bücher', ['41802', '49285']],
      [`${ROOT}/${quiz}`, 'Bücher', ['49312']],
      [`${ROOT}/${globe}`, 'Globus', ['00787', '00558', '00515']],
    ]
  );
  assert.deepEqual(unnumbered, []);
});

// Why: one broken link in the page text must not hide all other books, and
// addresses from elsewhere must never be requested.
test('broken and foreign links are skipped one by one', () => {
  const path = (name) => `Audiodateien_tiptoi%C2%AE_Spiele/${name}`;
  const { entries } = parseIndex(
    [
      link(path('Vorher_11111')),
      link(path('Kaputt%ZZ_12345')),
      link(path('Kaputt&#9999999999;_12345')),
      link(path('Kaputt&#xFFFFFFFF;_12345')),
      ...[
        'https://evil.example',
        'https://evilservice.ravensburger.de',
        'http://service.ravensburger.de',
      ].map((site) =>
        link(path('Fremd_12345')).replace(
          'https://service.ravensburger.de',
          site
        )
      ),
      link(path('Nachher_22222')).replace(
        'https://service.ravensburger.de',
        ''
      ),
    ].join('')
  );
  assert.deepEqual(
    entries.map((e) => e.url),
    [`${ROOT}/${path('Vorher_11111')}`, `${ROOT}/${path('Nachher_22222')}`]
  );
});

// Why: the three known pages without a number are covered by the archive; any
// further one has to show up in the log.
test('pages without an article number are reported unless listed as known', () => {
  const games = 'Audiodateien_tiptoi%C2%AE_Spiele/';
  const { entries, unnumbered } = parseIndex(
    [
      link(
        `${games}tiptoi%C2%AE_die_Eisk%C3%B6nigin_v%C3%B6llig_unverfroren%3A_Das_verdrehte_Wettlaufspiel_07`
      ),
      link(`${games}tiptoi%C2%AE_Smarties_-_Kunterbunte_Welt`),
      link(
        'tiptoi%C2%AE_Audiodatei_Weltkarte/tiptoi%C2%AE__Audiodatei_Weltkarte'
      ),
      link(`${games}tiptoi%C2%AE_Neues_Spiel`),
    ].join('')
  );
  assert.deepEqual(entries, []);
  assert.deepEqual(unnumbered, ['tiptoi®_Neues_Spiel']);
});

// Why: the titles shown in the app must not carry brand prefix or number.
test('an article page yields a clean title and its audio files', () => {
  const page = (title, files = '') =>
    parseArticlePage(
      `<title>${title} - Serviceportal Ravensburger</title>${files}`
    );
  const gme =
    'https://ravensburger.cloud/rvwebsite/rvDE/db/applications/WWW%20Zoo.gme';
  assert.deepEqual(
    page(
      'tiptoi® Audiodatei Abenteuer Großwerden: Smilla lernt ein gutes Miteinander 49307',
      `<a title="${gme}" href="${gme}">`
    ),
    {
      title: 'Abenteuer Großwerden: Smilla lernt ein gutes Miteinander',
      fileNames: ['WWW Zoo.gme'],
    }
  );
  assert.equal(
    page('tiptoi&reg; Lern mit mir! Mathe 1. Klasse 41803 und 49284').title,
    'Lern mit mir! Mathe 1. Klasse'
  );
  assert.equal(
    page('tiptoi® Wissen &amp; Quizzen: K&ouml;rper&nbsp;&#48;0080').title,
    'Wissen & Quizzen: Körper'
  );
  assert.equal(parseArticlePage('<p>error</p>').title, '');
  assert.equal(
    page('tiptoi® A &unknown; &#9999999999; 12345').title,
    'A &unknown; &#9999999999;'
  );
});

// Why: direction overrides and zero-width characters can disguise a title.
test('titles contain no control characters', () => {
  const title = (text) =>
    parseArticlePage(`<title>${text} - Serviceportal Ravensburger</title>`)
      .title;
  assert.equal(
    title('\u200Etiptoi® &#x202E;Zoo\u0007 im&#8203;mer\u2066 da 12345'),
    'Zoo immer da'
  );
  assert.equal(title('tiptoi® &#x202E;&#8203; 12345'), '');
  assert.equal(titleFromFileName('Zoo\u202E_da.gme'), 'Zoo da');
});

// Why: file names spell umlauts out, page names do not.
test('file names are compared with page names word by word', () => {
  assert.equal(
    nameMatch('Tiergeraeusche.gme', 'Kennst_du_diese_Tiergeräusche_49303'),
    1
  );
  assert.equal(
    nameMatch('SMART_Kronjuwelen.gme', 'tiptoi®_Mein_Lieder-Spiel_00237'),
    0
  );
  assert.equal(nameMatch('A1.gme', 'tiptoi®_A1_00237'), 0);
});

// Why: last resort when no page knows the file.
test('a title can be built from the file name', () => {
  assert.equal(
    titleFromFileName('Rolf_Zuckowskis_Liederwelt.gme'),
    'Rolf Zuckowskis Liederwelt'
  );
});
