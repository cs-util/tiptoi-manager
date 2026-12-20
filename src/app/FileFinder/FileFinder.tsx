import { Button, Loader, Notification } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import FileFinderForm from '@app/FileFinder/FileFinderForm.tsx';
import FileFinderProduct from '@app/FileFinder/FileFinderProduct.tsx';
import { STATE as CATALOG_STATE, useCatalog } from '@app/catalog/CatalogContext.tsx';
import { Product } from '@app/catalog/types.ts';

import cn from '@utils/classnames.ts';
import useOnline from '@utils/useOnline.ts';

import styles from './FileFinder.module.css';

const FileFinder: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [searchTerm, setSearchTerm] = React.useState<string>('');
  const { state, products, productCategories, errorReason, warning, reload } = useCatalog();
  const [checkedCategories, setCheckedCategories] = React.useState<Array<string>>(productCategories);
  const online = useOnline();

  React.useEffect(() => {
    setCheckedCategories(productCategories);
  }, [productCategories]);

  const { formatMessage } = useIntl();

  const results = React.useMemo<Array<Product>>(
    () =>
      products.filter(
        (product) =>
          product.categories.some((item) => checkedCategories.includes(item)) &&
          product.name.toLowerCase().includes(searchTerm.toLowerCase())
      ),
    [products, searchTerm, checkedCategories]
  );

  return (
    <div className={cn(className, styles.root)}>
      {!online && <Notification type="message">{formatMessage({ id: 'products.offline' })}</Notification>}
      <h2 className={styles.title}>{formatMessage({ id: 'filter.title' })}</h2>
      <FileFinderForm
        setSearchTerm={setSearchTerm}
        checkedCategories={checkedCategories}
        setCheckedCategories={setCheckedCategories}
      />
      <h2 className={cn(styles.title, styles.titleProducts)}>{formatMessage({ id: 'products.title' })}</h2>
      {state === CATALOG_STATE.LOADING || state === CATALOG_STATE.IDLE ? (
        <div className={styles.loaderContainer}>
          <Loader className={styles.loader} />
        </div>
      ) : state === CATALOG_STATE.ERROR ? (
        <div data-testid="catalog-error">
          <Notification type="error" className={styles.error}>
            {formatMessage({ id: `catalog.error.${errorReason || 'failed'}` })}
          </Notification>
          <Button layout="ghost" color="black" onClick={reload}>
            {formatMessage({ id: 'catalog.retry' })}
          </Button>
        </div>
      ) : (
        <React.Fragment>
          {warning && (
            <Notification type="message" className={styles.error}>
              {formatMessage({ id: `catalog.warning.${warning}` })}
            </Notification>
          )}
          <div className={styles.list}>
            {results.map((product) => (
              <FileFinderProduct className={styles.listItem} product={product} key={product.id} />
            ))}
          </div>
        </React.Fragment>
      )}
    </div>
  );
};

export default FileFinder;
