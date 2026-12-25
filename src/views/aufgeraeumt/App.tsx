import { AboutPage, type Product, useSelection } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import styles from './App.module.css';
import Books from './Books.tsx';
import InstallSheet from './InstallSheet.tsx';
import PenSheet from './PenSheet.tsx';

const App: React.FC = () => {
  const { formatMessage } = useIntl();
  const { selected, select, clear } = useSelection('aufgeraeumt');
  /** Copied book whose result is still on screen; a reload must not offer it again. */
  const [finished, setFinished] = React.useState<Product | null>(null);
  const [penOpen, setPenOpen] = React.useState<boolean>(false);
  const book = finished ?? selected[0] ?? null;

  const openPen = React.useCallback(() => setPenOpen(true), []);
  const openBook = (product: Product) => {
    setPenOpen(false);
    setFinished(null);
    select(product);
  };

  return (
    <main className={styles.root}>
      <div className={styles.inner}>
        <h1 className={styles.title}>{formatMessage({ id: 'aufgeraeumt.title' })}</h1>
      </div>
      <Books onOpen={openBook} onOpenPen={openPen} />
      <div className={styles.inner}>
        <p className={styles.footer}>{formatMessage({ id: 'aufgeraeumt.footer' })}</p>
        <AboutPage />
      </div>
      {book && (
        <InstallSheet
          key={book.id}
          product={book}
          onOpenPen={openPen}
          onFinished={() => {
            setFinished(book);
            clear();
          }}
          onClose={() => {
            setFinished(null);
            clear();
          }}
        />
      )}
      {/* after the install sheet: opened from there it has to lie on top */}
      {penOpen && <PenSheet onClose={() => setPenOpen(false)} onUpdate={book ? undefined : openBook} />}
    </main>
  );
};

export default App;
