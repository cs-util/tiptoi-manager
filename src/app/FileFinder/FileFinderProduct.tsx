import { Button } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import { useOpenInstall } from '@app/Install/InstallContext.tsx';
import { useInstallPlan } from '@app/Install/useInstallPlan.ts';
import { Product } from '@app/catalog/types.ts';

import cn from '@utils/classnames.ts';

import styles from './FileFinderProduct.module.css';

const FileFinderProduct: React.FC<{
  className?: string;
  product: Product;
}> = ({ className = '', product }) => {
  const openInstall = useOpenInstall();
  const { formatMessage } = useIntl();
  // a kept copy makes a book Ravensburger no longer offers installable again
  const { state } = useInstallPlan(product);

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
