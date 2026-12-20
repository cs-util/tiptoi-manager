import type { NamedSize } from './types.ts';

/** Turns %XX escapes back into characters; leaves invalid escapes as they are. */
const decodeEscapes = (name: string): string => {
  try {
    return decodeURIComponent(name);
  } catch {
    return name.replace(/%20/gi, ' ');
  }
};

/**
 * Key for comparing a downloaded file name with a catalog file name. Ignores
 * what browsers and phones add or change while saving a download: a counter
 * like " (1)" before the extension, upper/lower case, %20 instead of spaces and
 * the Unicode form of umlauts. Case folding goes through upper case so that
 * "ß" and "SS" compare equal.
 */
export const normalizeFileName = (name: string): string =>
  decodeEscapes(name)
    .normalize('NFC')
    .trim()
    .replace(/\s*\(\d+\)(?=\.[^.]*$)/, '')
    .toUpperCase()
    .toLowerCase();

export interface MatchResult<C extends NamedSize> {
  /** Catalog file name -> picked file. */
  matches: Record<string, C>;
  /** Picked files that belong to no file of this product. */
  unmatched: Array<C>;
  /** Further copies of a file that already has a match. */
  duplicates: Array<C>;
}

/**
 * Assigns picked files to the expected catalog files by name. Of several
 * copies the one with the expected size wins, otherwise the last picked.
 */
export const matchSelected = <C extends NamedSize>(
  selected: Array<C>,
  expected: Array<{ fileName: string; size: number }>
): MatchResult<C> => {
  const byKey = new Map(expected.map((e) => [normalizeFileName(e.fileName), e]));
  const matches: Record<string, C> = {};
  const unmatched: Array<C> = [];
  const duplicates: Array<C> = [];
  for (const file of selected) {
    const target = byKey.get(normalizeFileName(file.name));
    if (!target) {
      unmatched.push(file);
      continue;
    }
    const previous = matches[target.fileName];
    if (!previous) {
      matches[target.fileName] = file;
    } else if (previous.size === target.size && file.size !== target.size) {
      duplicates.push(file);
    } else {
      duplicates.push(previous);
      matches[target.fileName] = file;
    }
  }
  return { matches, unmatched, duplicates };
};
