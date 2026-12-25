import { type Product, cn, useInstallPlan } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import styles from './BookTile.module.css';
import Cover from './Cover.tsx';
import Icon, { type IconName } from './Icon.tsx';
import { shortName } from './display.ts';

const ICONS: Record<string, IconName> = {
  installed: 'check',
  update: 'download',
  incomplete: 'alert',
  saved: 'saved',
};

const BookTile = React.memo<{ product: Product; onOpen: (product: Product) => void }>(({ product, onOpen }) => {
  const { formatMessage } = useIntl();
  const { state, relevant } = useInstallPlan(product);
  const badge = state !== 'missing' ? state : relevant.every((f) => f.saved) ? 'saved' : null;

  return (
    <li className={styles.item}>
      <button
        type="button"
        className={cn(styles.root, { [styles.gone]: state === 'unavailable' })}
        onClick={() => onOpen(product)}
        data-product={product.id}
        data-state={state}
      >
        <span className={styles.frame}>
          <Cover product={product} className={styles.cover} lazy />
          {badge && (
            <span className={cn(styles.badge, styles[badge])}>
              {ICONS[badge] && <Icon name={ICONS[badge]} size={14} />}
              {formatMessage({ id: `aufgeraeumt.badge.${badge}` })}
            </span>
          )}
        </span>
        <span className={styles.name}>{shortName(product)}</span>
      </button>
    </li>
  );
});

export default BookTile;
