/**
 * Refreshes public/catalog/de_DE.json. The file itself is the starting point of
 * every run; on any problem it stays as it is and the exit code is 1.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

import {
  checkCatalog,
  countFiles,
  refreshCatalog,
  stampCatalog,
} from './catalog.mjs';
import { parseAudioFiles } from './csv.mjs';
import { INDEX_URL, parseArticlePage, parseIndex } from './service.mjs';

export { INDEX_URL };

export const CSV_URL = 'https://cdn.ravensburger.de/db/tiptoi2.csv';
const CATALOG = fileURLToPath(
  new URL('../../public/catalog/de_DE.json', import.meta.url)
);

/** Crawl-delay in the robots.txt of the service site. */
const PAUSE_MS = 5000;

/** The overview had 270 article pages in December 2026. */
const MIN_INDEX_ENTRIES = 200;

export const fetchFromWeb = async (url, timeout = 60_000) => {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'tiptoi-manager-catalog' },
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  return response.text();
};

/** The article pages and, if they cannot be relied on, the reason why. */
const readIndex = async (fetchText, log) => {
  try {
    const { entries, unnumbered } = parseIndex(await fetchText(INDEX_URL));
    for (const name of unnumbered)
      log(`Warning: page without article number: ${name}`);
    const indexProblem =
      entries.length < MIN_INDEX_ENTRIES
        ? `the service site lists only ${entries.length} article pages`
        : null;
    return { entries, indexProblem };
  } catch (error) {
    return {
      entries: [],
      indexProblem: `overview of the service site: ${error.message}`,
    };
  }
};

export const main = async ({
  path = CATALOG,
  today = new Date().toISOString().slice(0, 10),
  fetchText = fetchFromWeb,
  wait = sleep,
  log = console.log,
} = {}) => {
  try {
    const previous = JSON.parse(readFileSync(path, 'utf8'));
    const files = parseAudioFiles(await fetchText(CSV_URL));
    const result = await refreshCatalog({
      products: previous.products,
      files,
      ...(await readIndex(fetchText, log)),
      today,
      readPage: async (url) => {
        await wait(PAUSE_MS);
        return parseArticlePage(await fetchText(url));
      },
    });
    result.log.forEach((line) => log(line));

    const { products } = result;
    const problems = checkCatalog(
      previous.products,
      products,
      previous.peakFiles
    );
    if (problems.length > 0) throw new Error(problems.join('\n'));

    const catalog = stampCatalog(previous, products, today);
    if (catalog !== previous)
      writeFileSync(path, `${JSON.stringify(catalog, null, 2)}\n`);
    log(
      `${products.length} products, ${countFiles(products)} files, ` +
        (catalog === previous ? 'nothing to save' : 'saved')
    );
    return 0;
  } catch (error) {
    log(`Catalog not updated: ${error.message}`);
    return 1;
  }
};
