import {
  CATALOG_STATE,
  type Product,
  cn,
  useBookSearch,
  useBooksOnPen,
  useCatalog,
  useInstallPlan,
  useOnline,
  usePen,
} from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import appStyles from './App.module.css';
import BookTile from './BookTile.tsx';
import styles from './Books.module.css';
import Icon from './Icon.tsx';
import Note from './Note.tsx';
import PenBar from './PenBar.tsx';
import controls from './controls.module.css';

/** 'all', 'pen', 'saved' or 'category:<name>'; one at a time keeps the row easy to read. */
type Filter = string;

/** Books that can be copied without a download, because every file is kept in the browser. */
const useSavedBooks = (products: Array<Product>): Set<string> => {
  const everything = React.useMemo(() => ({ gameFiles: products.flatMap((p) => p.gameFiles) } as Product), [products]);
  const { files } = useInstallPlan(everything);
  return React.useMemo(() => {
    const plans = new Map(files.map((f) => [f.file, f]));
    const isSaved = (p: Product) => {
      const relevant = p.gameFiles.map((f) => plans.get(f)).filter((f) => f && (f.downloadable || f.saved));
      return relevant.length > 0 && relevant.every((f) => f.saved);
    };
    return new Set(products.filter(isSaved).map((p) => p.id));
  }, [files, products]);
};

const Grid = React.memo<{ products: Array<Product>; onOpen: (product: Product) => void }>(({ products, onOpen }) => (
  <ul className={styles.grid}>
    {products.map((product) => (
      <BookTile key={product.id} product={product} onOpen={onOpen} />
    ))}
  </ul>
));

const Books: React.FC<{ onOpen: (product: Product) => void; onOpenPen: () => void }> = ({ onOpen, onOpenPen }) => {
  const { formatMessage } = useIntl();
  const online = useOnline();
  const { penState } = usePen();
  const { state, products, errorReason, warning, reload } = useCatalog();
  const { term, setTerm, setCategories, allCategories, results } = useBookSearch();
  const { books } = useBooksOnPen();
  const saved = useSavedBooks(products);
  const [filter, setFilter] = React.useState<Filter>('all');
  const top = React.useRef<HTMLDivElement>(null);
  const input = React.useRef<HTMLInputElement>(null);

  // the tiles are memoized, so the handler must stay the same
  const latestOpen = React.useRef(onOpen);
  latestOpen.current = onOpen;
  const open = React.useCallback((product: Product) => latestOpen.current(product), []);

  const onPen = React.useMemo(() => new Set(books.flatMap((b) => [b.product, ...b.alsoFor]).map((p) => p.id)), [books]);
  const shown = React.useMemo(
    () =>
      filter === 'pen'
        ? results.filter((p) => onPen.has(p.id))
        : filter === 'saved'
        ? results.filter((p) => saved.has(p.id))
        : results,
    [filter, results, onPen, saved]
  );

  const choose = (next: Filter) => {
    setFilter(next);
    setCategories(next.startsWith('category:') ? [next.slice('category:'.length)] : []);
  };

  // new hits start at the top, also when the list was scrolled far down
  React.useEffect(() => {
    if (top.current?.getBoundingClientRect().top < 0) top.current.scrollIntoView();
  }, [term, filter]);

  const chips: Array<{ value: Filter; label: string; mark?: 'check' | 'saved'; count?: number }> = [
    { value: 'all', label: formatMessage({ id: 'aufgeraeumt.filter.all' }) },
    ...(penState === 'connected' || filter === 'pen'
      ? [
          {
            value: 'pen',
            label: formatMessage({ id: 'aufgeraeumt.filter.pen' }),
            mark: 'check' as const,
            count: onPen.size,
          },
        ]
      : []),
    ...(saved.size || filter === 'saved'
      ? [
          {
            value: 'saved',
            label: formatMessage({ id: 'aufgeraeumt.filter.saved' }),
            mark: 'saved' as const,
            count: saved.size,
          },
        ]
      : []),
    ...allCategories.map((c) => ({ value: `category:${c}`, label: c })),
  ];

  const loading = products.length === 0 && (state === CATALOG_STATE.IDLE || state === CATALOG_STATE.LOADING);
  const waitsForPen = filter === 'pen' && !term && !onPen.size;

  return (
    <React.Fragment>
      <div className={appStyles.bar}>
        <div className={cn(appStyles.inner, appStyles.barInner)}>
          <PenBar onOpen={onOpenPen} />
          <form
            className={styles.search}
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              // hides the keyboard, so the hits are visible
              input.current.blur();
            }}
          >
            <Icon name="search" className={styles.glass} />
            <input
              ref={input}
              className={styles.input}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder={formatMessage({ id: 'aufgeraeumt.search' })}
              aria-label={formatMessage({ id: 'aufgeraeumt.search' })}
              data-testid="search"
            />
            {term && (
              <button
                type="button"
                className={styles.clear}
                aria-label={formatMessage({ id: 'aufgeraeumt.search.clear' })}
                onClick={() => {
                  setTerm('');
                  input.current.focus();
                }}
              >
                <Icon name="close" size={20} />
              </button>
            )}
          </form>
        </div>
      </div>

      <div className={cn(appStyles.inner, styles.list)} ref={top}>
        {state === CATALOG_STATE.ERROR ? (
          <div className={styles.message} data-testid="catalog-error">
            <Note bad>{formatMessage({ id: `catalog.error.${errorReason || 'failed'}` })}</Note>
            <button type="button" className={controls.primary} onClick={reload}>
              {formatMessage({ id: 'catalog.retry' })}
            </button>
          </div>
        ) : loading ? (
          <div role="status">
            <p className={styles.count}>{formatMessage({ id: 'aufgeraeumt.loading' })}</p>
            <div className={styles.grid} aria-hidden="true">
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} className={styles.placeholder} />
              ))}
            </div>
          </div>
        ) : (
          <React.Fragment>
            {(!online || warning) && (
              <Note testId="list-note">
                {formatMessage({ id: online ? `catalog.warning.${warning}` : 'aufgeraeumt.offline' })}
              </Note>
            )}
            <div className={styles.chips} role="group" aria-label={formatMessage({ id: 'aufgeraeumt.filter' })}>
              {chips.map(({ value, label, mark, count }) => (
                <button
                  key={value}
                  type="button"
                  className={cn(styles.chip, { [styles.chosen]: filter === value })}
                  aria-pressed={filter === value}
                  onClick={(e) => {
                    choose(filter === value ? 'all' : value);
                    e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
                  }}
                >
                  {mark && <Icon name={mark} size={16} />}
                  {label}
                  {count !== undefined && <span className={styles.chipCount}>{count}</span>}
                </button>
              ))}
            </div>
            {shown.length > 0 ? (
              <React.Fragment>
                <p className={styles.count} role="status" data-testid="count">
                  {formatMessage({ id: 'aufgeraeumt.count' }, { count: shown.length })}
                </p>
                <Grid products={shown} onOpen={open} />
              </React.Fragment>
            ) : (
              <div className={styles.message} data-testid="empty">
                <h2>{formatMessage({ id: waitsForPen ? 'aufgeraeumt.empty.pen' : 'aufgeraeumt.empty' })}</h2>
                <p>{formatMessage({ id: waitsForPen ? 'aufgeraeumt.empty.pen.text' : 'aufgeraeumt.empty.text' })}</p>
                <button
                  type="button"
                  className={controls.secondary}
                  onClick={() => {
                    setTerm('');
                    choose('all');
                  }}
                >
                  {formatMessage({ id: 'aufgeraeumt.empty.reset' })}
                </button>
              </div>
            )}
          </React.Fragment>
        )}
      </div>
    </React.Fragment>
  );
};

export default Books;
