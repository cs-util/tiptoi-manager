import { type Product, useBookSearch, useInstallPlan, usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import BookCover from './BookCover.tsx';
import Notes from './Notes.tsx';
import { Glyph } from './Pictures.tsx';
import screen from './Screen.module.css';
import styles from './Search.module.css';
import { useSystemBack } from './useSystemBack.ts';

const MAX_HITS = 8;

const Hit: React.FC<{ book: Product; onChoose: (book: Product) => void }> = ({ book, onChoose }) => {
  const { formatMessage } = useIntl();
  const { penState } = usePen();
  const { state } = useInstallPlan(book);
  // without a pen nothing is known about it, so there is nothing to say
  const known = state === 'unavailable' || (penState === 'connected' && state !== 'missing');
  return (
    <li>
      <button type="button" className={styles.hit} onClick={() => onChoose(book)} data-book={book.id}>
        <BookCover book={book} small />
        <span>
          <span className={styles.name}>{book.name}</span>
          {known && <span className={styles.state}>{formatMessage({ id: `scannen.state.${state}` })}</span>}
        </span>
      </button>
    </li>
  );
};

interface Props {
  note?: string;
  onBack?: () => void;
  onChoose: (book: Product) => void;
  footer?: React.ReactNode;
}

/** The way without a barcode: a few hits, never the whole list. */
const Search: React.FC<Props> = ({ note, onBack, onChoose, footer }) => {
  const { formatMessage } = useIntl();
  const { term, setTerm, results } = useBookSearch();
  useSystemBack(onBack);
  const typed = term.trim().length > 0;
  const more = results.length - MAX_HITS;

  return (
    <main className={`${screen.root} ${screen.go} ${styles.root}`} data-testid="search">
      <div className={styles.head}>
        <div className={styles.inner}>
          <div className={styles.top}>
            {onBack && (
              <button
                type="button"
                className={screen.round}
                onClick={onBack}
                aria-label={formatMessage({ id: 'scannen.back' })}
              >
                <Glyph name="back" />
              </button>
            )}
            <h1 className={styles.title}>{formatMessage({ id: 'scannen.search.title' })}</h1>
          </div>
          <label className={styles.field}>
            <Glyph name="search" />
            <input
              type="search"
              autoFocus={Boolean(onBack)}
              autoComplete="off"
              enterKeyHint="search"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              // closes the keyboard, which hides half of the hits
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              placeholder={formatMessage({ id: 'scannen.search.placeholder' })}
              aria-label={formatMessage({ id: 'scannen.search.placeholder' })}
            />
          </label>
        </div>
      </div>
      <div className={styles.inner}>
        {note && <p className={screen.note}>{note}</p>}
        <Notes />
        {!typed ? (
          <p className={styles.hint}>{formatMessage({ id: 'scannen.search.hint' })}</p>
        ) : results.length === 0 ? (
          <p className={styles.hint}>{formatMessage({ id: 'scannen.search.none' })}</p>
        ) : (
          <React.Fragment>
            <ul className={styles.hits}>
              {results.slice(0, MAX_HITS).map((book) => (
                <Hit key={book.id} book={book} onChoose={onChoose} />
              ))}
            </ul>
            {more > 0 && <p className={styles.hint}>{formatMessage({ id: 'scannen.search.more' }, { count: more })}</p>}
          </React.Fragment>
        )}
        {footer}
      </div>
    </main>
  );
};

export default Search;
