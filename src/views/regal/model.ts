import type { InstallFile, Product } from '@shared';

/** The name without the brand and series in front of it, for places with room for a few words only. */
export const shortName = (book: Product): string =>
  book.name.replace(/^tiptoi®?\s*/i, '').replace(/^Wieso\? Weshalb\? Warum\?\s*/i, '') || book.name;

/** The files of one book among those of the whole stack. */
export const filesOf = (book: Product, files: Array<InstallFile>): Array<InstallFile> => {
  const own = new Set(book.gameFiles.map((f) => f.fileName.toLowerCase()));
  return files.filter((f) => own.has(f.file.fileName.toLowerCase()));
};

/**
 * Everything that can be had for this book is on the pen. `copied` counts too,
 * because a pen pulled out right after the copy can no longer be read.
 */
export const isComplete = (book: Product, files: Array<InstallFile>, copied: Array<string> = []): boolean => {
  const obtainable = filesOf(book, files).filter((f) => f.status !== 'unavailable');
  return obtainable.length > 0 && obtainable.every((f) => f.onPen || copied.includes(f.file.fileName));
};

/** Books of the stack that need this file. */
export const ownersOf = (file: InstallFile, books: Array<Product>): Array<Product> =>
  books.filter((b) => filesOf(b, [file]).length > 0);
