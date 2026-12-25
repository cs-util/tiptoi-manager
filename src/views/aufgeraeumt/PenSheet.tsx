import { type Product, cn, formatBytes, useBooksOnPen, usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import Cover from './Cover.tsx';
import Icon from './Icon.tsx';
import Note from './Note.tsx';
import styles from './PenSheet.module.css';
import Sheet from './Sheet.tsx';
import controls from './controls.module.css';
import { shortName } from './display.ts';
import usePenActions from './usePenActions.tsx';

interface Row {
  key: string;
  name: string;
  size: number;
  product?: Product;
  update?: boolean;
  /** False if other books need all of its files. */
  deletable: boolean;
  remove: () => Promise<boolean>;
}

/** What is on the pen, with deleting; without a pen the way to connect it. */
const PenSheet: React.FC<{
  onClose: () => void;
  /** Left out while a book is being installed. */
  onUpdate?: (product: Product) => void;
}> = ({ onClose, onUpdate }) => {
  const { formatMessage } = useIntl();
  const { penState, penError, pending, files, removeFile, connect } = usePen();
  const { books, unknown, filesToDelete, deleteBook } = useBooksOnPen();
  const actions = usePenActions();
  const [asking, setAsking] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<boolean>(false);
  const [failed, setFailed] = React.useState<boolean>(false);

  const remove = async (row: Row) => {
    setDeleting(true);
    setFailed(false);
    const removed = await row.remove().catch(() => false);
    setDeleting(false);
    setAsking(null);
    setFailed(!removed);
  };

  if (penState !== 'connected')
    return (
      <Sheet
        title={formatMessage({ id: `aufgeraeumt.pen.${penState}` })}
        onClose={onClose}
        testId="pen-sheet"
        actions={actions.buttons}
      >
        <div className={styles.connect}>
          {failed && <Note bad>{formatMessage({ id: 'aufgeraeumt.pen.delete.failed' })}</Note>}
          {actions.explanation}
        </div>
      </Sheet>
    );

  const sizeOf = (product: Product) => {
    const names = product.gameFiles.map((f) => f.fileName.toLowerCase());
    return files.filter((f) => names.includes(f.name.toLowerCase())).reduce((sum, f) => sum + f.size, 0);
  };

  const bookRows = books.map(
    ({ product, state }): Row => ({
      key: `book:${product.id}`,
      name: shortName(product),
      size: sizeOf(product),
      product,
      update: state === 'update',
      deletable: filesToDelete(product).length > 0,
      remove: () => deleteBook(product),
    })
  );
  const fileRows = unknown.map(
    (file): Row => ({
      key: `file:${file.name}`,
      name: file.name,
      size: file.size,
      deletable: true,
      remove: () => removeFile(file.name),
    })
  );

  const line = (row: Row) => (
    <li key={row.key} className={styles.row} data-row={row.key}>
      <div className={styles.main}>
        {row.product && <Cover product={row.product} className={styles.cover} />}
        <span className={styles.text}>
          <span className={styles.name}>{row.name}</span>
          <span className={styles.size}>{formatBytes(Math.max(0, row.size), 0)}</span>
        </span>
        <button
          type="button"
          className={styles.delete}
          disabled={deleting}
          aria-expanded={asking === row.key}
          aria-label={formatMessage({ id: 'aufgeraeumt.pen.delete' }, { name: row.name })}
          onClick={() => setAsking(asking === row.key ? null : row.key)}
        >
          <Icon name="trash" />
        </button>
      </div>
      {row.update && onUpdate && asking !== row.key && (
        <button type="button" className={controls.secondary} onClick={() => onUpdate(row.product)}>
          <Icon name="download" size={18} />
          {formatMessage({ id: 'aufgeraeumt.pen.update' })}
        </button>
      )}
      {asking === row.key &&
        (row.deletable ? (
          <div className={styles.question}>
            <p>{formatMessage({ id: 'aufgeraeumt.pen.delete.question' })}</p>
            <div className={styles.answers}>
              <button type="button" className={controls.secondary} disabled={deleting} onClick={() => setAsking(null)}>
                {formatMessage({ id: 'aufgeraeumt.pen.delete.keep' })}
              </button>
              <button
                type="button"
                className={cn(controls.secondary, controls.danger)}
                disabled={deleting}
                onClick={() => remove(row)}
                data-testid="delete-confirm"
              >
                {deleting && <span className={controls.spinner} />}
                {formatMessage({ id: 'pen.file.delete.confirmed' })}
              </button>
            </div>
          </div>
        ) : (
          <p className={styles.question}>{formatMessage({ id: 'aufgeraeumt.pen.delete.shared' })}</p>
        ))}
    </li>
  );

  return (
    <Sheet
      title={formatMessage({ id: 'aufgeraeumt.pen.title' })}
      onClose={onClose}
      locked={deleting}
      testId="pen-sheet"
      actions={
        <button type="button" className={controls.secondary} onClick={connect} disabled={pending || deleting}>
          {formatMessage({ id: 'aufgeraeumt.pen.other' })}
        </button>
      }
    >
      {failed && <Note bad>{formatMessage({ id: 'aufgeraeumt.pen.delete.failed' })}</Note>}
      {penError && <Note bad>{formatMessage({ id: `pen.error.${penError}` })}</Note>}
      {bookRows.length > 0 ? (
        <ul className={styles.rows}>{bookRows.map(line)}</ul>
      ) : (
        <p className={styles.hint}>{formatMessage({ id: 'aufgeraeumt.pen.empty' })}</p>
      )}
      {fileRows.length > 0 && (
        <React.Fragment>
          <h3 className={styles.heading}>{formatMessage({ id: 'aufgeraeumt.pen.others' })}</h3>
          <p className={styles.hint}>{formatMessage({ id: 'aufgeraeumt.pen.others.text' })}</p>
          <ul className={styles.rows}>{fileRows.map(line)}</ul>
        </React.Fragment>
      )}
      <p className={styles.eject}>{formatMessage({ id: 'aufgeraeumt.pen.eject' })}</p>
    </Sheet>
  );
};

export default PenSheet;
