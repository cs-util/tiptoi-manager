import React from 'react';

import { useCatalog } from '@app/catalog/CatalogContext.tsx';
import type { Product } from '@app/catalog/types.ts';
import { LS_SELECTION } from '@app/storage/constants.ts';

import { readJson, writeJson } from './localJson.ts';

/**
 * The products chosen in a view. Kept in localStorage, because Android may end
 * the tab while a download or the file picker runs; after a reload they are
 * back as soon as the list is loaded.
 */
export const useSelection = (view: string) => {
  const { products } = useCatalog();
  const [ids, setIds] = React.useState<Array<string>>(() => {
    const stored = readJson<unknown>(LS_SELECTION + view, []);
    return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : [];
  });
  React.useEffect(() => writeJson(LS_SELECTION + view, ids), [view, ids]);

  const selected = React.useMemo<Array<Product>>(
    () => ids.map((id) => products.find((p) => p.id === id)).filter(Boolean),
    [ids, products]
  );

  return {
    selected,
    isSelected: (product: Product) => ids.includes(product.id),
    /** Only this product, or none. */
    select: (product: Product | null) => setIds(product ? [product.id] : []),
    toggle: (product: Product) =>
      setIds((before) =>
        before.includes(product.id) ? before.filter((id) => id !== product.id) : [...before, product.id]
      ),
    clear: () => setIds([]),
  };
};
