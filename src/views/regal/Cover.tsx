import { type Product } from '@shared';
import React from 'react';

import styles from './Cover.module.css';
import { shortName } from './model.ts';

const COLOURS = 5;

/** The cover picture; without one a drawn book that carries the title. */
const Cover: React.FC<{ product: Product; className?: string }> = ({ product, className = '' }) => {
  const url = product.images[0]?.url;
  const [broken, setBroken] = React.useState<string | null>(null);
  if (!url || broken === url)
    return (
      <span className={`${styles.drawn} ${className}`} data-colour={Number(product.id) % COLOURS || 0} data-drawn>
        <span className={styles.title}>{shortName(product)}</span>
      </span>
    );
  return (
    <img
      className={`${styles.image} ${className}`}
      src={url}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setBroken(url)}
    />
  );
};

export default Cover;
