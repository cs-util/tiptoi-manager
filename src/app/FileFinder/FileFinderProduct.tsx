import { Button } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import { usePenFiles } from '@app/FilesContext.tsx';
import { useOpenInstall } from '@app/Install/InstallContext.tsx';
import { Product } from '@app/catalog/types.ts';

import cn from '@utils/classnames.ts';

import { installState } from '../../logic/installState.ts';
import styles from './FileFinderProduct.module.css';

const FileFinderProduct: React.FC<{
  className?: string;
  product: Product;
}> = ({ className = '', product }) => {
  const { files } = usePenFiles();
  const openInstall = useOpenInstall();
  const { formatMessage } = useIntl();
  const state = React.useMemo(() => installState(product.gameFiles, files), [product.gameFiles, files]);

  return (
    <div className={cn(className, styles.root)} data-product={product.id} data-state={state}>
      {product.images.length !== 0 && (
        <img
          className={styles.img}
          src={product.images[product.images.length - 1].url}
          alt={product.name}
          loading="lazy"
        />
      )}
      <p className={styles.title}>{product.name}</p>
      <Button
        className={styles.download}
        icon={state === 'installed' ? null : 'download'}
        size="small"
        layout={state === 'installed' ? 'ghost' : 'solid'}
        onClick={() => openInstall(product)}
        disabled={state === 'unavailable'}
      >
        {formatMessage({ id: `product.state.${state}` })}
      </Button>
    </div>
  );
};

export default FileFinderProduct;
