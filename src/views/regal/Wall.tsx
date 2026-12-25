import {
  CATALOG_STATE,
  type Product,
  cn,
  useBookSearch,
  useBooksOnPen,
  useCatalog,
  useInstallPlan,
  useOnline,
} from '@shared';
import { Loader } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import Cover from './Cover.tsx';
import styles from './Wall.module.css';
import { CheckIcon, PenIcon, SearchIcon } from './icons.tsx';
import { shortName } from './model.ts';
import ui from './ui.module.css';

export type TileState = 'installed' | 'update' | 'incomplete' | 'missing' | 'unavailable';

const Tile: React.FC<{
  product: Product;
  stacked: boolean;
  /** Files on the pen that belong to no complete book, in lower case. */
  loose: Set<string>;
  onTap: (product: Product, state: TileState) => void;
}> = React.memo(({ product, stacked, loose, onTap }) => {
  const { formatMessage } = useIntl();
  const plan = useInstallPlan(product);
  // a file that a complete book brought along does not make this one half installed
  const state: TileState =
    plan.state === 'incomplete' && !product.gameFiles.some((f) => loose.has(f.fileName.toLowerCase()))
      ? 'missing'
      : plan.state;
  const badge = state === 'missing' ? null : formatMessage({ id: `regal.badge.${state}` });
  return (
    <li className={styles.cell}>
      <button
        type="button"
        className={styles.tile}
        data-book={product.id}
        data-state={state}
        aria-pressed={stacked}
        aria-label={badge ? `${product.name} (${badge})` : product.name}
        onClick={() => onTap(product, state)}
      >
        <span className={styles.stand}>
          <span className={styles.cover}>
            <Cover product={product} />
          </span>
          {stacked ? (
            <span className={styles.check}>
              <CheckIcon />
            </span>
          ) : (
            badge && (
              <span className={styles.badge}>
                {state === 'installed' && <PenIcon />}
                {badge}
              </span>
            )
          )}
        </span>
        <span className={styles.label}>
          <span>{shortName(product)}</span>
        </span>
      </button>
    </li>
  );
});

/** All books on shelf boards; a tap puts one on the stack or takes it off. */
const Wall: React.FC<{
  isStacked: (product: Product) => boolean;
  onTap: (product: Product, state: TileState) => void;
}> = ({ isStacked, onTap }) => {
  const { formatMessage } = useIntl();
  const online = useOnline();
  const { state, products, errorReason, warning, reload } = useCatalog();
  const { term, setTerm, categories, setCategories, allCategories, results } = useBookSearch();
  const { unknown } = useBooksOnPen();
  const loose = React.useMemo(() => new Set(unknown.map((f) => f.name.toLowerCase())), [unknown]);
  // the tiles are memoized, so they need a handler that stays the same
  const handler = React.useRef(onTap);
  handler.current = onTap;
  const tap = React.useCallback((p: Product, s: TileState) => handler.current(p, s), []);

  const retry = (
    <button type="button" className={ui.button} onClick={reload}>
      {formatMessage({ id: 'catalog.retry' })}
    </button>
  );

  return (
    <section className={styles.root}>
      <div className={styles.head}>
        <h2>{formatMessage({ id: 'regal.wall.title' })}</h2>
        <p>{formatMessage({ id: 'regal.wall.hint' })}</p>
      </div>
      {!online ? (
        <p className={cn(ui.note, styles.note)}>{formatMessage({ id: 'regal.offline' })}</p>
      ) : (
        warning && (
          <div className={cn(ui.note, styles.note)}>
            <p>{formatMessage({ id: `catalog.warning.${warning}` })}</p>
            {retry}
          </div>
        )
      )}

      {products.length > 0 ? (
        <React.Fragment>
          <div className={styles.tools}>
            <label className={styles.search}>
              <SearchIcon />
              <input
                type="search"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                placeholder={formatMessage({ id: 'filter.search.placeholder' })}
                aria-label={formatMessage({ id: 'filter.title' })}
              />
            </label>
            <select
              value={categories[0] ?? ''}
              onChange={(e) => setCategories(e.target.value ? [e.target.value] : [])}
              aria-label={formatMessage({ id: 'filter.search.categories.title' })}
            >
              <option value="">{formatMessage({ id: 'regal.allCategories' })}</option>
              {allCategories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          {results.length > 0 ? (
            <ul className={styles.shelves}>
              {results.map((p) => (
                <Tile key={p.id} product={p} stacked={isStacked(p)} loose={loose} onTap={tap} />
              ))}
            </ul>
          ) : (
            <p className={styles.nothing}>{formatMessage({ id: 'regal.noResults' })}</p>
          )}
        </React.Fragment>
      ) : state === CATALOG_STATE.ERROR ? (
        <div className={cn(ui.note, ui.bad, styles.note)} role="alert">
          <p>{formatMessage({ id: `catalog.error.${errorReason}` })}</p>
          {retry}
        </div>
      ) : (
        <div className={styles.loading} role="status" aria-label={formatMessage({ id: 'regal.loading' })}>
          <Loader />
        </div>
      )}
    </section>
  );
};

export default Wall;
