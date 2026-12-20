/**
 * Brings the product list up to date with the published audio files.
 * No file or network access here; pages are read through a callback.
 */
import { normalizeFileName } from '../../src/logic/names.ts';
import { DEFAULT_CATEGORY, nameMatch, titleFromFileName } from './service.mjs';

const MAX_PAGES = 20;
const MAX_PAGES_PER_FILE = 3;
const MIN_NAME_MATCH = 0.5;
const MIN_SHARE = 0.95;
/** Below this share of files even a stable decline is never accepted. */
const MIN_ACCEPTED_SHARE = 0.5;
const FILE_HOSTS = ['ravensburger.cloud', 'cdn.ravensburger.de'];
const SHOP_HOSTS = ['www.ravensburger.de'];

/** The check date is renewed within 30 days by a job that runs every 7 days. */
const MAX_CHECK_AGE_DAYS = 30;
const RUN_INTERVAL_DAYS = 7;

/** More new stand-ins than this in one run mean that the source has changed. */
const MAX_NEW_STAND_INS = 10;

/** Required likeness, both ways, if several files share an audio id. */
const RENAME_NAME_MATCH = 0.8;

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
  gameFiles: [...gameFiles],
});

const isMissing = (file) => Boolean(file.unavailableSince);

/** Files by name; a file shared by several products counts once. */
const filesOf = (products) =>
  new Map(products.flatMap((p) => p.gameFiles.map((f) => [f.fileName, f])));

export const countFiles = (products) =>
  [...filesOf(products).values()].filter((file) => !isMissing(file)).length;

/**
 * Pairs of a missing file and its new name. The audio id decides if only these
 * two files have it, otherwise the names have to be alike without a rival.
 */
const findRenamed = (listed, source, open) => {
  const alike = (a, b) =>
    Math.min(nameMatch(a, b), nameMatch(b, a)) >= RENAME_NAME_MATCH;
  const withId = (files, id) =>
    [...files.values()].filter((file) => file.id === id);

  const pairs = [];
  for (const old of listed.values()) {
    if (!isMissing(old) || !old.id) continue;
    const sameIdNow = withId(source, old.id);
    const sameIdBefore = withId(listed, old.id);
    const isOnlyPair = sameIdNow.length === 1 && sameIdBefore.length === 1;
    const matches = sameIdNow.filter(
      (file) =>
        open.has(file.fileName) &&
        (isOnlyPair || alike(old.fileName, file.fileName))
    );
    if (matches.length === 1) pairs.push([old, matches[0]]);
  }
  return pairs.filter(
    ([, file]) => pairs.filter(([, other]) => other === file).length === 1
  );
};

/**
 * Brings `products` up to date with `files`, the current audio files.
 *
 * Nothing is deleted: what the archive knew about a product exists nowhere
 * else. A file that is no longer published gets the date `unavailableSince`.
 *
 * `entries` are the article pages, `indexProblem` says why they are unusable;
 * `readPage(url)` resolves to the title and file names of a page.
 */
export const refreshCatalog = async ({
  products: previous,
  files,
  entries,
  indexProblem,
  readPage,
  today,
}) => {
  const log = [];
  const source = new Map(files.map((file) => [file.fileName, file]));
  const open = new Set(source.keys());

  const oldStandIns = new Set();
  const known = [];
  for (const product of previous) {
    if (isStandIn(product) && source.has(product.gameFiles[0].fileName)) {
      oldStandIns.add(product.gameFiles[0].fileName);
      continue;
    }
    const gameFiles = product.gameFiles.map((before) => {
      const { fileName, version } = before;
      const file = source.get(fileName);
      open.delete(fileName);
      if (file) {
        if (isMissing(before)) log.push(`${product.id}: ${fileName} is back`);
        else if (version !== file.version)
          log.push(`${product.id}: ${fileName} ${version} -> ${file.version}`);
        return file;
      }
      if (isMissing(before)) return before;
      log.push(`${product.id}: ${fileName} is no longer published`);
      return { ...before, unavailableSince: today };
    });
    known.push({ ...product, gameFiles });
  }

  const replaceEverywhere = (old, file) => {
    for (const product of known)
      product.gameFiles = product.gameFiles.map((f) =>
        f.fileName === old.fileName ? file : f
      );
    open.delete(file.fileName);
    log.push(`${old.fileName} is now called ${file.fileName}`);
  };
  const articles = known.filter((product) => !isStandIn(product));
  for (const [old, file] of findRenamed(filesOf(articles), source, open))
    replaceEverywhere(old, file);

  if (indexProblem) {
    if ([...open].some((name) => !oldStandIns.has(name)))
      throw new Error(`${indexProblem}, but new files need a title`);
    log.push(`Warning: ${indexProblem}`);
  }

  const byId = new Map(articles.map((product) => [product.id, product]));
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
  const knownOn = (entry) =>
    entry.articleNumbers.map((id) => byId.get(id)).filter(Boolean);
  const unknownOn = (entry) =>
    entry.articleNumbers.filter((id) => !byId.has(id));

  /** The page confirms a new name that a shared audio id left undecided. */
  const replaceMissing = (products, file) => {
    const old = [...filesOf(products).values()].find(
      (f) => isMissing(f) && f.id === file.id
    );
    if (old) replaceEverywhere(old, file);
    return Boolean(old);
  };

  // Article numbers missing in the list; likely new files come first.
  const unknown = entries
    .filter((entry) => unknownOn(entry).length > 0)
    .map((entry) => ({ entry, match: bestMatch(entry) }))
    .sort((a, b) => b.match - a.match)
    .slice(0, MAX_PAGES);
  for (const { entry } of unknown) {
    if (unknownOn(entry).length === 0) continue;
    const { title, gameFiles } = await openPage(entry);
    const ids = unknownOn(entry);
    const others = knownOn(entry);

    // Next to known numbers this is usually a new edition with its own file.
    let own = gameFiles;
    if (others.length > 0) {
      const fresh = gameFiles.filter((file) => open.has(file.fileName));
      const unplaced = fresh.filter((file) => !replaceMissing(others, file));
      if (unplaced.length > 0) own = unplaced;
      else if (gameFiles.length > 1) own = [];
    }
    if (!title || own.length === 0) {
      log.push(`${entry.name}: ${ids} skipped, title or file unclear`);
      continue;
    }
    for (const id of ids) {
      const product = newProduct(id, title, entry.category, own);
      byId.set(id, product);
      added.push(product);
      log.push(`${id}: new, "${title}"`);
    }
    for (const file of own) open.delete(file.fileName);
  }

  /** Gives a new file to the products of a page; false if it is unclear. */
  const attach = (products, file) => {
    if (replaceMissing(products, file)) return true;
    const names = (p) => p.gameFiles.map((f) => f.fileName).join('/');
    const incomplete = products.filter((p) => p.gameFiles.some(isMissing));
    const isOneEdition = new Set(products.map(names)).size === 1;
    const targets =
      incomplete.length > 0 ? incomplete : isOneEdition ? products : [];
    for (const product of targets) {
      product.gameFiles.push(file);
      log.push(`${product.id}: additional file ${file.fileName}`);
    }
    return targets.length > 0;
  };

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
      if (pagesLeft === 0) break;
      visited.add(entry);
      const { gameFiles } = await openPage(entry);
      for (const file of gameFiles) {
        // All candidates are read, as several products can share the new file.
        if (!open.has(file.fileName) && file.fileName !== fileName) continue;
        const products = knownOn(entry).filter(
          (product) => !product.gameFiles.includes(file)
        );
        if (attach(products, file)) open.delete(file.fileName);
      }
    }
  }
  for (const fileName of open) {
    added.push(standIn(source.get(fileName)));
    log.push(`${fileName}: no page found, title taken from the file name`);
  }

  added.sort((a, b) => (a.id < b.id ? -1 : 1));
  return { products: [...added, ...known], log };
};

const isHttpsOn = (hosts, url) => {
  const { protocol, host } = URL.canParse(url) ? new URL(url) : {};
  return protocol === 'https:' && hosts.includes(host);
};

/**
 * Reasons not to publish the new list; empty if it is fine. `peakFiles`, the
 * highest number of files so far, catches a decline spread over many runs.
 * `allowFileDecline` accepts fewer files down to half (refresh.mjs sets it
 * once the same files have been missing for weeks). Half is measured against
 * `floorFiles` too, the highest count that no automatic acceptance lowers.
 */
export const checkCatalog = (
  previous,
  next,
  peakFiles = 0,
  { allowFileDecline = false, floorFiles = 0 } = {}
) => {
  const problems = [];
  const compare = (what, before, after, share = MIN_SHARE) => {
    if (after === 0 || after < before * share)
      problems.push(`only ${after} ${what}, previously ${before}`);
  };
  compare('products', previous.length, next.length);
  const before = Math.max(countFiles(previous), peakFiles);
  if (allowFileDecline)
    compare('files', Math.max(before, floorFiles), countFiles(next), MIN_ACCEPTED_SHARE);
  else compare('files', before, countFiles(next));

  // The app finds a downloaded file by its normalized name (names.ts).
  const keys = new Map();
  for (const fileName of filesOf(next).keys()) {
    const key = normalizeFileName(fileName);
    if (keys.has(key))
      problems.push(`${fileName}: same name as ${keys.get(key)} for the app`);
    else keys.set(key, fileName);
  }

  const known = new Set(previous.map((product) => product.id));
  const newStandIns = next.filter((p) => isStandIn(p) && !known.has(p.id));
  if (newStandIns.length > MAX_NEW_STAND_INS)
    problems.push(`${newStandIns.length} new files without a page`);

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
      if (!/^[^\\/:*?"<>|\p{Cc}\p{Cf}]+\.gme$/iu.test(fileName))
        complain(`unusable file name ${fileName}`);
      if (!version) complain(`no version for ${fileName}`);
      if (!Number.isInteger(size) || size <= 0)
        complain(`no size for ${fileName}`);
    }
  }
  return problems;
};

/**
 * The list with its dates, or `previous` itself if nothing is to be saved.
 * `resetPeak` starts the peak again from this list (accepted decline);
 * `resetFloor` lowers the 50 % floor too (only by hand, --accept-decline).
 */
export const stampCatalog = (
  previous,
  products,
  today,
  { resetPeak = false, resetFloor = false } = {}
) => {
  const count = countFiles(products);
  const peakFiles = resetPeak
    ? count
    : Math.max(previous.peakFiles ?? 0, count);
  const floorFiles = resetFloor
    ? count
    : Math.max(previous.floorFiles ?? previous.peakFiles ?? 0, count);
  const changed =
    previous.peakFiles !== peakFiles ||
    (previous.floorFiles ?? previous.peakFiles ?? 0) !== floorFiles ||
    JSON.stringify(previous.products) !== JSON.stringify(products);
  if (changed)
    return { modifiedAt: today, checkedAt: today, peakFiles, floorFiles, products };
  const age = (Date.parse(today) - Date.parse(previous.checkedAt)) / 86400000;
  return age + RUN_INTERVAL_DAYS > MAX_CHECK_AGE_DAYS
    ? { ...previous, checkedAt: today }
    : previous;
};

/** Available files of `previous` that are no longer available in `next`. */
export const goneFiles = (previous, next) => {
  const now = filesOf(next);
  return [...filesOf(previous).values()]
    .filter((file) => !isMissing(file))
    .map((file) => file.fileName)
    .filter((name) => !now.has(name) || isMissing(now.get(name)))
    .sort();
};

/** Runs and days a decline must last before it is accepted. */
const DECLINE_RUNS = 4;
const DECLINE_DAYS = 21;
/** A run counts only this many days after the last counted one. */
const DECLINE_GAP_DAYS = 5;
export const NO_DECLINE = Object.freeze({
  gone: [],
  runs: 0,
  since: null,
  last: null,
});

/**
 * Next state of a held-back decline: counts runs in which exactly the same
 * files are missing; another set starts again. A run counts only
 * DECLINE_GAP_DAYS after the last counted one, so runs by hand do not add up.
 * `accept` is true once the decline has lasted DECLINE_RUNS counted runs over
 * at least DECLINE_DAYS days.
 */
export const trackDecline = (state, gone, today) => {
  const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
  const same =
    state?.since &&
    state.gone.length === gone.length &&
    state.gone.every((name, i) => name === gone[i]);
  const last = state?.last ?? state?.since;
  let next;
  if (!same) next = { gone, runs: 1, since: today, last: today };
  else if (daysBetween(last, today) >= DECLINE_GAP_DAYS)
    next = { gone, runs: state.runs + 1, since: state.since, last: today };
  else next = { gone, runs: state.runs, since: state.since, last };
  const days = (Date.parse(today) - Date.parse(next.since)) / 86400000;
  return {
    state: next,
    accept: next.runs >= DECLINE_RUNS && days >= DECLINE_DAYS,
  };
};
