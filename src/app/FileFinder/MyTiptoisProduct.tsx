import { Button } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import { usePenFiles } from '@app/FilesContext.tsx';
import { useOpenInstall } from '@app/Install/InstallContext.tsx';
import { Product } from '@app/catalog/types.ts';
import { useGmeFileStore } from '@app/storage/StorageContext.tsx';

import cn from '@utils/classnames.ts';

import { installState } from '../../logic/installState.ts';
import styles from './MyTiptoisProduct.module.css';

const MyTiptoisProduct: React.FC<{
  className?: string;
  product: Product;
}> = ({ className = '', product }) => {
  const { files } = usePenFiles();
  const { savedFiles, deleteFile } = useGmeFileStore();
  const openInstall = useOpenInstall();
  const { formatMessage } = useIntl();
  const state = installState(product.gameFiles, files);
  const kept = product.gameFiles.filter((f) => savedFiles.some((s) => s.fileName === f.fileName));

  return (
    <div className={cn(className, styles.root)} data-product={product.id}>
      {product.images.length !== 0 && (
        <img
          className={styles.img}
          src={product.images[product.images.length - 1].url}
          alt={product.name}
          loading="lazy"
        />
      )}
      <p className={styles.title}>{product.name}</p>
      <span className={styles.installWrapper}>
        <Button
          className={styles.install}
          icon="save"
          size="small"
          onClick={() => openInstall(product)}
          layout={state === 'installed' ? 'ghost' : 'solid'}
        >
          {state === 'installed'
            ? formatMessage({ id: 'product.state.installed' })
            : formatMessage({ id: 'my.install' })}
        </Button>
        <Button
          size="small"
          layout="ghost"
          color="black"
          onClick={() => Promise.all(kept.map((f) => deleteFile(f.fileName))).catch(() => {})}
        >
          {formatMessage({ id: 'my.delete' })}
        </Button>
      </span>
    </div>
  );
};

export default MyTiptoisProduct;
