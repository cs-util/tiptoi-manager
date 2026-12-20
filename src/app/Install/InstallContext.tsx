import React from 'react';

import { STATE, useCatalog } from '@app/catalog/CatalogContext.tsx';
import { Product } from '@app/catalog/types.ts';
import { LS_OPEN_PRODUCT } from '@app/storage/constants.ts';

import InstallDialog from './InstallDialog.tsx';

const InstallContext = React.createContext<(product: Product) => void>(() => {});

/**
 * Holds the open install dialog. The product id is kept in localStorage,
 * because Android may end the tab while the download or file picker runs;
 * after a reload the dialog opens again.
 */
export const InstallContextProvider: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const [product, setProduct] = React.useState<Product>(null);
  const { state, products } = useCatalog();
  const restored = React.useRef(false);

  React.useEffect(() => {
    if (restored.current || state !== STATE.SUCCESS) return;
    restored.current = true;
    const id = window.localStorage.getItem(LS_OPEN_PRODUCT);
    const found = id && products.find((p) => p.id === id);
    if (found) setProduct(found);
    else if (id) window.localStorage.removeItem(LS_OPEN_PRODUCT);
  }, [state, products]);

  const open = React.useCallback((p: Product) => {
    // products made up from saved files (no catalog) are not restored
    if (!p.id.startsWith('saved:')) window.localStorage.setItem(LS_OPEN_PRODUCT, p.id);
    setProduct(p);
  }, []);

  const close = React.useCallback(() => {
    window.localStorage.removeItem(LS_OPEN_PRODUCT);
    setProduct(null);
  }, []);

  return (
    <InstallContext.Provider value={open}>
      {children}
      {product && <InstallDialog product={product} onClose={close} key={product.id} />}
    </InstallContext.Provider>
  );
};

export const useOpenInstall = () => React.useContext(InstallContext);
