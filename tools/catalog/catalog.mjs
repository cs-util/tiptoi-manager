/**
 * Brings the product list up to date with the published audio files.
 * No file or network access here; pages are read through a callback.
 */
import { DEFAULT_CATEGORY, nameMatch, titleFromFileName } from './service.mjs';

const MAX_PAGES = 20;
const MAX_PAGES_PER_FILE = 3;
const MIN_NAME_MATCH = 0.5;
const MIN_SHARE = 0.95;
const FILE_HOSTS = ['ravensburger.cloud', 'cdn.ravensburger.de'];
const SHOP_HOSTS = ['www.ravensburger.de'];

/** The check date is renewed within 30 days by a job that runs every 7 days. */
const MAX_CHECK_AGE_DAYS = 30;
const RUN_INTERVAL_DAYS = 7;

/**
 * Products named after their file because no page was found. They are dropped
 * and looked up again in every run, so the real entry replaces them.
 */
const STAND_IN = 'file-';
const isStandIn = (product) => product.id.startsWith(STAND_IN);

const standIn = (file) => ({
  id: `${STAND_IN}${file.fileName}`,
  name: titleFromFileName(file.fileName),
  categories: [DEFAULT_CATEGORY],
  images: [],
  shopUrl: '',
  gameFiles: [file],
});

const newProduct = (id, title, category, gameFiles) => ({
  id,
  name: title,
  categories: [category],
  images: [
    {
      url: `https://ravensburger.cloud/images/produktseiten/210/${id}.jpg`,
      dimension: '210',
    },
  ],
  shopUrl: `https://www.ravensburger.de/${id}/product.html`,
  gameFiles,
});

export const refreshCatalog = async ({
  products: previous,
  files,
  entries,
  readPage,
}) => {
  const log = [];
  const source = new Map(files.map((file) => [file.fileName, file]));
  const open = new Set(source.keys());
  const hadFiles = new Set();

  const known = previous
    .filter((product) => !isStandIn(product))
    .map((product) => {
      if (product.gameFiles.length > 0) hadFiles.add(product.id);
      const gameFiles = [];
      for (const { fileName, version } of product.gameFiles) {
        const file = source.get(fileName);
        open.delete(fileName);
        if (!file) log.push(`${product.id}: ${fileName} is discontinued`);
        else if (version && version !== file.version)
          log.push(`${product.id}: ${fileName} ${version} -> ${file.version}`);
        if (file) gameFiles.push(file);
      }
      return { ...product, gameFiles };
    });
  const byId = new Map(known.map((product) => [product.id, product]));
  const added = [];

  let pagesLeft = MAX_PAGES;
  const openPage = async (entry) => {
    pagesLeft--;
    try {
      const page = await readPage(entry.url);
      const gameFiles = page.fileNames
        .filter((name) => source.has(name))
        .map((name) => source.get(name));
      return { title: page.title, gameFiles };
    } catch (error) {
      log.push(`${entry.name}: ${error.message}`);
      return { title: '', gameFiles: [] };
    }
  };
  const bestMatch = (entry) =>
    Math.max(0, ...[...open].map((name) => nameMatch(name, entry.name)));

  // Articles missing in the list; those that look like a new file come first.
  const unknown = entries
    .filter((entry) => !entry.articleNumbers.some((id) => byId.has(id)))
    .map((entry) => ({ entry, match: bestMatch(entry) }))
    .sort((a, b) => b.match - a.match)
    .slice(0, MAX_PAGES);
  for (const { entry } of unknown) {
    const { title, gameFiles } = await openPage(entry);
    if (!title || gameFiles.length === 0) {
      log.push(`${entry.name}: no title or no published file, skipped`);
      continue;
    }
    for (const id of entry.articleNumbers) {
      if (byId.has(id)) continue;
      const product = newProduct(id, title, entry.category, [...gameFiles]);
      byId.set(id, product);
      added.push(product);
      log.push(`${id}: new, "${title}"`);
    }
    for (const file of gameFiles) open.delete(file.fileName);
  }

  // Files still without a product: a known article may have got a new file.
  const visited = new Set(unknown.map(({ entry }) => entry));
  for (const fileName of [...open]) {
    const candidates = entries
      .filter((entry) => !visited.has(entry))
      .map((entry) => ({ entry, match: nameMatch(fileName, entry.name) }))
      .filter(({ match }) => match >= MIN_NAME_MATCH)
      .sort((a, b) => b.match - a.match)
      .slice(0, MAX_PAGES_PER_FILE);
    for (const { entry } of candidates) {
      if (pagesLeft === 0 || !open.has(fileName)) break;
      visited.add(entry);
      const { gameFiles } = await openPage(entry);
      for (const file of gameFiles.filter((f) => open.has(f.fileName))) {
        for (const id of entry.articleNumbers)
          byId.get(id)?.gameFiles.push(file);
        open.delete(file.fileName);
        log.push(`${entry.articleNumbers}: new file ${file.fileName}`);
      }
    }
  }
  for (const fileName of open) {
    added.push(standIn(source.get(fileName)));
    log.push(`${fileName}: no page found, title taken from the file name`);
  }

  added.sort((a, b) => (a.id < b.id ? -1 : 1));
  const kept = known.filter(
    (product) => product.gameFiles.length > 0 || !hadFiles.has(product.id)
  );
  return { products: [...added, ...kept], log };
};

export const countFiles = (products) =>
  new Set(products.flatMap((p) => p.gameFiles.map((f) => f.fileName))).size;

const isHttpsOn = (hosts, url) => {
  const { protocol, host } = URL.canParse(url) ? new URL(url) : {};
  return protocol === 'https:' && hosts.includes(host);
};

/** Reasons not to publish the new list; empty if it is fine. */
export const checkCatalog = (previous, next) => {
  const problems = [];
  const compare = (what, before, after) => {
    if (after === 0 || after < before * MIN_SHARE)
      problems.push(`only ${after} ${what}, previously ${before}`);
  };
  compare('products', previous.length, next.length);
  compare('files', countFiles(previous), countFiles(next));

  const ids = new Set();
  for (const product of next) {
    const complain = (text) => problems.push(`${product.id}: ${text}`);
    if (ids.has(product.id)) complain('listed twice');
    ids.add(product.id);
    if (!product.name?.trim()) complain('empty title');
    if (!product.categories?.length) complain('no category');
    if (
      !(isStandIn(product) && product.shopUrl === '') &&
      !isHttpsOn(SHOP_HOSTS, product.shopUrl)
    )
      complain(`unexpected shop address ${product.shopUrl}`);
    for (const { url } of product.images)
      if (!isHttpsOn(FILE_HOSTS, url))
        complain(`unexpected image address ${url}`);
    for (const { fileName, url, version, size } of product.gameFiles) {
      if (!isHttpsOn(FILE_HOSTS, url))
        complain(`unexpected file address ${url}`);
      if (!/^[^\\/:*?"<>|]+\.gme$/i.test(fileName))
        complain(`unusable file name ${fileName}`);
      if (!version) complain(`no version for ${fileName}`);
      if (!Number.isInteger(size) || size <= 0)
        complain(`no size for ${fileName}`);
    }
  }
  return problems;
};

/** The list with its dates, or `previous` itself if nothing is to be saved. */
export const stampCatalog = (previous, products, today) => {
  const changed =
    JSON.stringify(previous.products) !== JSON.stringify(products);
  if (changed) return { modifiedAt: today, checkedAt: today, products };
  const age = (Date.parse(today) - Date.parse(previous.checkedAt)) / 86400000;
  return age + RUN_INTERVAL_DAYS > MAX_CHECK_AGE_DAYS
    ? { ...previous, checkedAt: today }
    : previous;
};
