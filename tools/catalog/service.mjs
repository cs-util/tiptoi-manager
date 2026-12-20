/**
 * Readers for the audio file pages of Ravensburger's service site. They supply
 * what the CSV lacks: title, article number and category of a product.
 */
import { fileNameFromUrl } from './csv.mjs';

/** Page group on the service site -> category name used in the catalog. */
const CATEGORIES = {
  Adventskalender: 'Adventskalender',
  Bücher: 'Bücher',
  Globen: 'Globus',
  Puzzles: 'Puzzle',
  Spiele: 'Spiele',
  Spielfiguren: 'Spielfiguren',
  Spielwelten: 'Spielwelten',
  'Wieso?_Weshalb?_Warum?_Quiz': 'Bücher',
};
export const DEFAULT_CATEGORY = 'Bücher';

/**
 * Pages without a five-digit article number whose products are in the catalog
 * already (00007, 80011 and 223007).
 */
const KNOWN_UNNUMBERED = new Set([
  'tiptoi®_die_Eiskönigin_völlig_unverfroren:_Das_verdrehte_Wettlaufspiel_07',
  'tiptoi®_Smarties_-_Kunterbunte_Welt',
  'tiptoi®__Audiodatei_Weltkarte',
]);

const ENTITIES = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
  reg: '®',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß',
  eacute: 'é',
  ndash: '–',
  bdquo: '„',
  ldquo: '“',
  rdquo: '”',
};
const decodeEntities = (html) =>
  html.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => {
    if (name) return ENTITIES[name] ?? all;
    return String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16));
  });

/** All article pages linked from the overview, with what their address tells. */
export const parseIndex = (html) => {
  const entries = new Map();
  const unnumbered = new Set();
  for (const [, href] of html.matchAll(
    /href="([^"]*_Audiodateien\/[^"/]+\/[^"/]+)"/g
  )) {
    const url = decodeEntities(href);
    const [group, name] = url
      .split('/')
      .slice(-2)
      .map((part) => decodeURIComponent(part));
    const articleNumbers = name.match(/(?<!\d)\d{5}(?!\d)/g);
    if (articleNumbers) {
      const category =
        CATEGORIES[group.replace('Audiodateien_tiptoi®_', '')] ??
        DEFAULT_CATEGORY;
      entries.set(url, { url, name, category, articleNumbers });
    } else if (!KNOWN_UNNUMBERED.has(name)) {
      unnumbered.add(name);
    }
  }
  return { entries: [...entries.values()], unnumbered: [...unnumbered] };
};

export const parseArticlePage = (html) => {
  const [, heading = ''] = html.match(/<title>([^<]*)/) ?? [];
  const title = decodeEntities(heading)
    .replace(/ - Serviceportal Ravensburger\s*$/, '')
    .replace(/(?<!\d)\d{5}(?!\d)(\s*(\/+|,|und)\s*\d{5}(?!\d))*/g, '')
    .replace(/^\s*tiptoi®?\s*/, '')
    .replace(/^Audiodatei\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const links = html.matchAll(/href="([^"]+\.gme)"/gi);
  const fileNames = [...links].map(([, href]) =>
    fileNameFromUrl(decodeEntities(href))
  );
  return { title, fileNames: [...new Set(fileNames)] };
};

const words = (text) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .split(/[^a-z\d]+/)
    .filter((word) => word.length >= 4);

/** Share (0 to 1) of the longer words of a file name found in a page name. */
export const nameMatch = (fileName, pageName) => {
  const wanted = words(fileName.replace(/\.gme$/i, ''));
  const present = new Set(words(pageName));
  if (wanted.length === 0) return 0;
  return wanted.filter((word) => present.has(word)).length / wanted.length;
};

export const titleFromFileName = (fileName) =>
  fileName
    .replace(/\.gme$/i, '')
    .replace(/[_\s]+/g, ' ')
    .trim();
