import { type Install, type InstallPhase, type Product, cn } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import styles from './Copying.module.css';
import Cover from './Cover.tsx';
import PenDrawing from './PenDrawing.tsx';
import ui from './ui.module.css';

/** Fills the whole view while the pen is being written: nothing else can be tapped. */
const Copying: React.FC<{
  phase: Extract<InstallPhase, { kind: 'copying' }>;
  books: Array<Product>;
  install: Install;
}> = ({ phase, books, install }) => {
  const { formatMessage } = useIntl();
  const written = phase.totalPercent >= 100;
  return (
    <section className={styles.root} data-testid="copying">
      <h2>{formatMessage({ id: 'regal.copying.title' })}</h2>
      <ul className={styles.books} aria-hidden="true">
        {books.slice(0, 6).map((b) => (
          <li key={b.id}>
            <Cover product={b} />
          </li>
        ))}
      </ul>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={phase.totalPercent}
        aria-label={formatMessage({ id: 'regal.copying.title' })}
      >
        <PenDrawing percent={phase.totalPercent} />
      </div>
      <p className={styles.percent}>{phase.totalPercent} %</p>
      <p className={styles.file}>{written ? formatMessage({ id: 'regal.copying.finishing' }) : phase.fileName}</p>
      <p className={cn(ui.note, ui.bad, styles.warning)} role="status">
        {formatMessage({ id: 'regal.copying.warning' })}
      </p>
      {/* stays at 100 %: the pen may hang while the file is being closed */}
      <button type="button" data-testid="cancel" className={ui.button} onClick={install.cancel}>
        {formatMessage({ id: 'install.cancel' })}
      </button>
    </section>
  );
};

export default Copying;
