import { type ConfirmedSizes, type InstallState, type SavedInfo, planInstall } from './installState.ts';
import type { GameFile, NamedSize, Product } from './types.ts';

/** Files of several products; one that products share appears once. */
export const mergeGameFiles = (products: Array<Product>): Array<GameFile> => {
  const files = new Map<string, GameFile>();
  for (const file of products.flatMap((p) => p.gameFiles)) {
    const key = file.fileName.toLowerCase();
    if (!files.has(key)) files.set(key, file);
  }
  return [...files.values()];
};

export interface BookOnPen {
  product: Product;
  state: Extract<InstallState, 'installed' | 'update'>;
  /** Other products with exactly the same files (reprints). */
  alsoFor: Array<Product>;
}

/**
 * Books that are on the pen with all their files, plus the files on the pen
 * that belong to none of them (own files, half-installed books). A file shared
 * by many products does not make all of them appear.
 */
export const booksOnPen = <F extends NamedSize>(
  products: Array<Product>,
  penFiles: Array<F>,
  saved: Array<SavedInfo> = [],
  confirmed: ConfirmedSizes = {}
): { books: Array<BookOnPen>; unknown: Array<F> } => {
  const names = new Set(penFiles.map((f) => f.name.toLowerCase()));
  const byFiles = new Map<string, BookOnPen>();
  const claimed = new Set<string>();
  for (const product of products) {
    // a file nobody can get any more does not make the book incomplete
    const own = product.gameFiles
      .filter((f) => !f.unavailableSince || names.has(f.fileName.toLowerCase()))
      .map((f) => f.fileName.toLowerCase());
    if (!own.length || !own.every((n) => names.has(n))) continue;
    own.forEach((n) => claimed.add(n));
    const key = [...own].sort().join('|');
    const known = byFiles.get(key);
    if (known) {
      known.alsoFor.push(product);
      continue;
    }
    const { state } = planInstall(product.gameFiles, penFiles, saved, confirmed);
    byFiles.set(key, { product, state: state === 'update' ? 'update' : 'installed', alsoFor: [] });
  }
  return { books: [...byFiles.values()], unknown: penFiles.filter((f) => !claimed.has(f.name.toLowerCase())) };
};

/** Files on the pen that go with `book`, without those another book in `books` needs. */
export const deletableFiles = <F extends NamedSize>(
  book: Product,
  books: Array<Product>,
  penFiles: Array<F>
): Array<F> => {
  const own = new Set(book.gameFiles.map((f) => f.fileName.toLowerCase()));
  const others = new Set(
    books.filter((b) => b.id !== book.id).flatMap((b) => b.gameFiles.map((f) => f.fileName.toLowerCase()))
  );
  return penFiles.filter((f) => own.has(f.name.toLowerCase()) && !others.has(f.name.toLowerCase()));
};

/** Files copyToPen finished before it stopped; it works through them in order. */
export const completedFiles = (fileNames: Array<string>, result: { ok: boolean; fileName?: string }): Array<string> =>
  result.ok ? fileNames : fileNames.slice(0, Math.max(0, fileNames.indexOf(result.fileName)));

/** Lower case without accents; umlauts typed as "ae" or "a" compare equal. */
const plain = (s: string): string => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss');
const spelledOut = (s: string): string =>
  s.toLowerCase().normalize('NFC').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

/** Products that contain every typed word in the name or number; no categories means all. */
export const filterBooks = (products: Array<Product>, term: string, categories?: Array<string>): Array<Product> => {
  const words = term.split(/\s+/).filter(Boolean);
  return products.filter((p) => {
    if (categories?.length && !p.categories.some((c) => categories.includes(c))) return false;
    const text = `${plain(p.name)} ${spelledOut(p.name)} ${p.id}`;
    return words.every((w) => text.includes(plain(w)));
  });
};
