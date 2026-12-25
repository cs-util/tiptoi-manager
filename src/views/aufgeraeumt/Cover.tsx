import { type Product, cn } from '@shared';
import React from 'react';

import styles from './Cover.module.css';
import { coverUrl, shortName } from './display.ts';

/** Book cover; a missing or broken picture is replaced by the first letter. */
const Cover: React.FC<{ product: Product; className?: string; lazy?: boolean }> = ({
  product,
  className = '',
  lazy = false,
}) => {
  const [broken, setBroken] = React.useState<boolean>(false);
  const url = coverUrl(product);
  return (
    <span className={cn(styles.root, className)}>
      {url && !broken ? (
        <img
          className={styles.image}
          src={url}
          alt=""
          loading={lazy ? 'lazy' : 'eager'}
          decoding="async"
          onError={() => setBroken(true)}
        />
      ) : (
        <span className={styles.letter} aria-hidden="true">
          {shortName(product).charAt(0)}
        </span>
      )}
    </span>
  );
};

export default Cover;
