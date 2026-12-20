import type { Catalog, Product } from './types.ts';

export interface CatalogDeps {
  fetchCatalog: () => Promise<unknown>;
  readStored: () => string | null;
  writeStored: (json: string) => void;
}

export type CatalogResult =
  | {
      status: 'ok';
      source: 'network' | 'stored';
      products: Array<Product>;
      /** Set when the stored list is shown because the network failed or was empty. */
      warning?: 'network-failed' | 'network-empty';
      modifiedAt?: string;
    }
  | { status: 'error'; reason: 'empty' | 'failed' };

/** Products that have at least one audio file; the rest (pens, cases) are hidden. */
const usable = (data: unknown): Array<Product> => {
  const products = (data as Catalog)?.products;
  if (!Array.isArray(products)) return [];
  return products.filter((p) => Array.isArray(p?.gameFiles) && p.gameFiles.length > 0);
};

/**
 * Network first, the stored copy only as a fallback. An empty list is never
 * stored, so a broken refresh cannot hide the books for good.
 */
export const loadCatalog = async (deps: CatalogDeps): Promise<CatalogResult> => {
  let networkEmpty = false;
  try {
    const data = await deps.fetchCatalog();
    const products = usable(data);
    if (products.length) {
      try {
        deps.writeStored(JSON.stringify(data));
      } catch {
        // storage full: the list still shows
      }
      return { status: 'ok', source: 'network', products, modifiedAt: (data as Catalog).modifiedAt };
    }
    networkEmpty = true;
  } catch {
    // offline or server error: try the stored copy
  }
  let stored: unknown = null;
  try {
    stored = JSON.parse(deps.readStored() ?? 'null');
  } catch {
    stored = null;
  }
  const products = usable(stored);
  if (products.length) {
    return {
      status: 'ok',
      source: 'stored',
      products,
      warning: networkEmpty ? 'network-empty' : 'network-failed',
      modifiedAt: (stored as Catalog).modifiedAt,
    };
  }
  return { status: 'error', reason: networkEmpty ? 'empty' : 'failed' };
};
