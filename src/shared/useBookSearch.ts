import React from 'react';

import { useCatalog } from '@app/catalog/CatalogContext.tsx';

import { filterBooks } from '../logic/batch.ts';

/** Search field and categories over the book list; no category means all. */
export const useBookSearch = () => {
  const { products, productCategories } = useCatalog();
  const [term, setTerm] = React.useState<string>('');
  const [categories, setCategories] = React.useState<Array<string>>([]);
  const typed = React.useDeferredValue(term);
  const results = React.useMemo(() => filterBooks(products, typed, categories), [products, typed, categories]);
  return { term, setTerm, categories, setCategories, allCategories: productCategories, results };
};
