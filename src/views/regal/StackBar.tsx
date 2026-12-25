import { type Install, type Product, cn, formatBytes } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import Cover from './Cover.tsx';
import styles from './StackBar.module.css';
import { NextIcon } from './icons.tsx';
import ui from './ui.module.css';

const SHOWN = 4;

/** The stack at the bottom edge: what was collected, how much there is to load, and on to packing. */
const StackBar: React.FC<{ books: Array<Product>; install: Install; onNext: () => void }> = ({
  books,
  install,
  onNext,
}) => {
  const { formatMessage } = useIntl();
  // the newest are always in sight
  const shown = books.slice(-SHOWN);
  return (
    <div className={styles.root} data-testid="stack-bar">
      <div className={styles.pile} aria-hidden="true">
        {shown.map((b) => (
          <span key={b.id} className={styles.cover}>
            <Cover product={b} />
          </span>
        ))}
      </div>
      <p className={styles.sum}>
        <strong>{formatMessage({ id: 'regal.books' }, { n: books.length })}</strong>
        <span>
          {install.missingBytes > 0
            ? formatMessage({ id: 'regal.stack.size' }, { size: formatBytes(install.missingBytes, 0) })
            : formatMessage({ id: 'regal.stack.ready' })}
        </span>
      </p>
      <button type="button" data-testid="next" className={cn(ui.button, ui.primary)} onClick={onNext}>
        {formatMessage({ id: 'regal.stack.next' })}
        <NextIcon />
      </button>
    </div>
  );
};

export default StackBar;
