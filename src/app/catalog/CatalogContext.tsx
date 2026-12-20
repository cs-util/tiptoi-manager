import React from 'react';

import { LS_CATALOG } from '@app/storage/constants.ts';

import { loadCatalog } from '../../logic/catalog.ts';
import { normalizeFileName } from '../../logic/names.ts';
import { Product } from './types.ts';

export enum STATE {
  IDLE = 'idle',
  LOADING = 'loading',
  ERROR = 'error',
  SUCCESS = 'success',
}

interface CatalogContextValue {
  state: STATE;
  products: Array<Product>;
  productCategories: Array<string>;
  /** Normalized file name -> products that use the file. */
  productsByFile: Record<string, Array<Product>>;
  /** Why the list is missing (state ERROR). */
  errorReason?: 'empty' | 'failed';
  /** Set when the list on screen is the stored copy. */
  warning?: 'network-failed' | 'network-empty';
  modifiedAt?: string;
  reload: () => void;
}

const CatalogContext = React.createContext<CatalogContextValue>({
  state: STATE.IDLE,
  products: [],
  productCategories: [],
  productsByFile: {},
  reload: () => {},
});

/** The list lives next to the page; every language gets the German list. */
const CATALOG_URL = `${import.meta.env.BASE_URL}catalog/de_DE.json`;

const fetchCatalog = async () => {
  // no-cache: revalidate with the server, so a refreshed list arrives at once
  const response = await fetch(CATALOG_URL, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

export const CatalogContextProvider: React.FC<{
  children: React.ReactElement;
}> = ({ children }) => {
  const [value, setValue] = React.useState<Omit<CatalogContextValue, 'productCategories' | 'productsByFile' | 'reload'>>({
    state: STATE.IDLE,
    products: [],
  });

  const load = React.useCallback(async () => {
    setValue((v) => ({ ...v, state: STATE.LOADING }));
    const result = await loadCatalog({
      fetchCatalog,
      readStored: () => window.localStorage.getItem(LS_CATALOG),
      writeStored: (json) => window.localStorage.setItem(LS_CATALOG, json),
    });
    if (result.status === 'ok') {
      setValue({
        state: STATE.SUCCESS,
        products: result.products,
        warning: result.warning,
        modifiedAt: result.modifiedAt,
      });
    } else {
      setValue({ state: STATE.ERROR, products: [], errorReason: result.reason });
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const productCategories = React.useMemo(
    () => [...new Set(value.products.flatMap((p) => p.categories))],
    [value.products]
  );

  const productsByFile = React.useMemo(() => {
    const map: Record<string, Array<Product>> = {};
    for (const product of value.products) {
      for (const file of product.gameFiles) {
        const key = normalizeFileName(file.fileName);
        (map[key] ||= []).push(product);
      }
    }
    return map;
  }, [value.products]);

  return (
    <CatalogContext.Provider value={{ ...value, productCategories, productsByFile, reload: load }}>
      {children}
    </CatalogContext.Provider>
  );
};

export const useCatalog = () => React.useContext(CatalogContext);
