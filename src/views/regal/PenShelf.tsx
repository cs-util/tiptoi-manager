import { type PenFile, type Product, cn, formatBytes, useBooksOnPen, usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import Cover from './Cover.tsx';
import PenConnect from './PenConnect.tsx';
import PenDrawing from './PenDrawing.tsx';
import styles from './PenShelf.module.css';
import Sheet from './Sheet.tsx';
import ui from './ui.module.css';

type Chosen = { book: Product } | { file: PenFile };

/** The books on the pen as a shelf of their own, with delete. */
const PenShelf: React.FC<{
  /** Puts a book whose files are out of date on the stack. */
  onUpdate?: (book: Product) => void;
  onDeleted?: (book: Product) => void;
}> = ({ onUpdate, onDeleted }) => {
  const { formatMessage } = useIntl();
  const { files, penState, removeFile } = usePen();
  const { books, unknown, filesToDelete, deleteBook } = useBooksOnPen();
  const [chosen, setChosen] = React.useState<Chosen | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const connected = penState === 'connected';

  const open = (what: Chosen) => {
    setFailed(false);
    setChosen(what);
  };
  const remove = async () => {
    setDeleting(true);
    const removed = 'book' in chosen ? await deleteBook(chosen.book) : await removeFile(chosen.file.name);
    setDeleting(false);
    if (!removed) return setFailed(true);
    if ('book' in chosen) onDeleted?.(chosen.book);
    setChosen(null);
  };

  const bookDetails = (book: Product) => {
    const entry = books.find((b) => b.product.id === book.id);
    const going = filesToDelete(book).map((f) => f.name);
    const own = new Set(book.gameFiles.map((f) => f.fileName.toLowerCase()));
    const staying = files.filter((f) => own.has(f.name.toLowerCase()) && !going.includes(f.name)).map((f) => f.name);
    const needing = books
      .map((b) => b.product)
      .filter(
        (b) =>
          b.id !== book.id && b.gameFiles.some((f) => staying.some((s) => s.toLowerCase() === f.fileName.toLowerCase()))
      );
    return (
      <React.Fragment>
        <div className={styles.portrait}>
          <Cover product={book} />
        </div>
        {entry?.alsoFor.length > 0 && (
          <p className={styles.small}>
            {formatMessage({ id: 'regal.pen.alsoFor' }, { names: entry.alsoFor.map((b) => b.name).join(', ') })}
          </p>
        )}
        {entry?.state === 'update' && onUpdate && (
          <button
            type="button"
            className={cn(ui.button, ui.primary)}
            onClick={() => {
              onUpdate(book);
              setChosen(null);
            }}
          >
            {formatMessage({ id: 'regal.pen.update' })}
          </button>
        )}
        {going.length > 0 && <p>{formatMessage({ id: 'regal.delete.going' }, { names: going.join(', ') })}</p>}
        {staying.length > 0 && (
          <p className={ui.note} data-testid="staying">
            {formatMessage(
              { id: 'regal.delete.staying' },
              { files: staying.join(', '), books: needing.map((b) => b.name).join(', ') }
            )}
          </p>
        )}
        {going.length > 0 && deleteButton}
      </React.Fragment>
    );
  };

  const deleteButton = (
    <button
      type="button"
      data-testid="delete"
      className={cn(ui.button, ui.danger)}
      onClick={remove}
      disabled={deleting}
    >
      {formatMessage({ id: deleting ? 'regal.delete.running' : 'regal.delete.confirm' })}
    </button>
  );

  return (
    <section className={styles.root} data-testid="pen-shelf">
      <header className={styles.header}>
        <h2>{formatMessage({ id: 'regal.pen.title' })}</h2>
        {connected && <span>{formatMessage({ id: 'regal.books' }, { n: books.length })}</span>}
      </header>

      {connected && books.length > 0 ? (
        <ul className={styles.books}>
          {books.map(({ product, state }) => (
            <li key={product.id}>
              <button
                type="button"
                className={styles.book}
                data-pen-book={product.id}
                aria-label={product.name}
                onClick={() => open({ book: product })}
              >
                <Cover product={product} />
                {state === 'update' && (
                  <span className={styles.badge}>{formatMessage({ id: 'regal.badge.update' })}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.lying}>
          <PenDrawing className={styles.pen} percent={connected ? 100 : 0} />
          <p>{formatMessage({ id: connected ? 'regal.pen.empty' : `regal.pen.${penState}` })}</p>
        </div>
      )}
      <div className={styles.board} />
      {!connected && (
        <div className={styles.connect}>
          <PenConnect />
        </div>
      )}

      {connected && unknown.length > 0 && (
        <details className={styles.unknown}>
          <summary>{formatMessage({ id: 'regal.pen.unknown' }, { n: unknown.length })}</summary>
          <p className={styles.small}>{formatMessage({ id: 'regal.pen.unknown.hint' })}</p>
          <ul className={styles.files}>
            {unknown.map((file) => (
              <li key={file.name}>
                <span>
                  {file.name}
                  {file.size >= 0 && <small> {formatBytes(file.size, 0)}</small>}
                </span>
                <button type="button" className={cn(ui.button, ui.quiet)} onClick={() => open({ file })}>
                  {formatMessage({ id: 'regal.delete' })}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {chosen && (
        <Sheet
          title={'book' in chosen ? chosen.book.name : formatMessage({ id: 'pen.file.delete' })}
          onClose={() => setChosen(null)}
          locked={deleting}
        >
          {'book' in chosen ? (
            bookDetails(chosen.book)
          ) : (
            <React.Fragment>
              <p>{formatMessage({ id: 'regal.delete.going' }, { names: chosen.file.name })}</p>
              {deleteButton}
            </React.Fragment>
          )}
          {failed && (
            <p className={cn(ui.note, ui.bad)} role="alert">
              {formatMessage({ id: 'regal.delete.failed' })}
            </p>
          )}
        </Sheet>
      )}
    </section>
  );
};

export default PenShelf;
