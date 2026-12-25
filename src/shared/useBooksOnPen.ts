import React from 'react';

import { usePen } from '@app/FilesContext.tsx';
import { useCatalog } from '@app/catalog/CatalogContext.tsx';
import type { Product } from '@app/catalog/types.ts';
import { useGmeFileStore } from '@app/storage/StorageContext.tsx';

import { booksOnPen, deletableFiles } from '../logic/batch.ts';

/** Books that are complete on the pen, and files that belong to none of them. */
export const useBooksOnPen = () => {
  const { files, removeFile } = usePen();
  const { products } = useCatalog();
  const { savedFiles, confirmedSizes } = useGmeFileStore();
  const { books, unknown } = React.useMemo(
    () => booksOnPen(products, files, savedFiles, confirmedSizes),
    [products, files, savedFiles, confirmedSizes]
  );
  /** Files that go when the book is deleted; those another book needs stay. */
  const filesToDelete = (book: Product) =>
    deletableFiles(
      book,
      books.map((b) => b.product),
      files
    );
  return {
    books,
    unknown,
    filesToDelete,
    /** Deletes the book from the pen; false if a file is still there. */
    deleteBook: async (book: Product): Promise<boolean> => {
      let removed = true;
      for (const file of filesToDelete(book)) removed = (await removeFile(file.name)) && removed;
      return removed;
    },
  };
};
