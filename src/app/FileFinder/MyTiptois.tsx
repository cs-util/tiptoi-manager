import { Notification } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import MyTiptoisProduct from '@app/FileFinder/MyTiptoisProduct.tsx';
import { useCatalog } from '@app/catalog/CatalogContext.tsx';
import { Product } from '@app/catalog/types.ts';
import { useGmeFileStore } from '@app/storage/StorageContext.tsx';
import AvailableSpace from '@app/storage/components/AvailableSpace.tsx';

import cn from '@utils/classnames.ts';

import { normalizeFileName } from '../../logic/names.ts';
import styles from './MyTiptois.module.css';

/**
 * Products with at least one file kept in the browser. A kept file the list
 * does not know (list missing or changed) appears as its own entry.
 */
const MyTiptois: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { savedFiles } = useGmeFileStore();
  const { productsByFile } = useCatalog();
  const { formatMessage } = useIntl();

  const products = React.useMemo<Array<Product>>(() => {
    const out = new Map<string, Product>();
    for (const saved of savedFiles) {
      const known = productsByFile[normalizeFileName(saved.fileName)];
      if (known?.length) {
        known.forEach((p) => out.set(p.id, p));
      } else {
        out.set(`saved:${saved.fileName}`, {
          id: `saved:${saved.fileName}`,
          name: saved.fileName.replace(/\.gme$/i, ''),
          categories: [],
          images: [],
          gameFiles: [{ fileName: saved.fileName, id: '', url: '', version: saved.version, size: saved.size }],
        });
      }
    }
    return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [savedFiles, productsByFile]);

  return (
    <div className={cn(className, styles.root)}>
      {products.length === 0 ? (
        <Notification type="message">{formatMessage({ id: 'my.empty' })}</Notification>
      ) : (
        <div className={styles.list}>
          {products.map((product) => (
            <MyTiptoisProduct product={product} key={product.id} />
          ))}
        </div>
      )}
      <AvailableSpace className={styles.space} />
    </div>
  );
};

export default MyTiptois;
