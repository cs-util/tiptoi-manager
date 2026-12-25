import { type PenFile, type Product, useBooksOnPen, usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import { Action, Quiet } from './Action.tsx';
import BookCover from './BookCover.tsx';
import styles from './PenBooks.module.css';
import { Glyph } from './Pictures.tsx';

interface RowProps {
  name: string;
  size: number;
  cover: React.ReactNode;
  /** Missing if every file of the book is also needed by another one. */
  onDelete?: () => Promise<boolean>;
}

/** 71 MB instead of 68.08 MiB: a rough size is all that helps here. */
export const megabytes = (bytes: number) => Math.max(1, Math.round(bytes / 1e6));

const Row: React.FC<RowProps> = ({ name, size, cover, onDelete }) => {
  const { formatMessage } = useIntl();
  const [state, setState] = React.useState<'idle' | 'asking' | 'deleting' | 'failed'>('idle');
  const mounted = React.useRef(true);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const remove = async () => {
    setState('deleting');
    const removed = await onDelete();
    if (mounted.current) setState(removed ? 'idle' : 'failed');
  };

  return (
    <li className={styles.item}>
      <div className={styles.row}>
        {cover}
        <span className={styles.name}>
          {name}
          <span className={styles.size}>{formatMessage({ id: 'scannen.size' }, { size: megabytes(size) })}</span>
        </span>
        {onDelete && state !== 'asking' && state !== 'deleting' && (
          <button
            type="button"
            className={styles.trash}
            onClick={() => setState('asking')}
            aria-label={formatMessage({ id: 'scannen.delete' }, { name })}
          >
            <Glyph name="trash" />
          </button>
        )}
      </div>
      {(state === 'asking' || state === 'deleting') && (
        <div className={styles.ask}>
          <p>{formatMessage({ id: 'scannen.delete.ask' })}</p>
          <Action icon="trash" pending={state === 'deleting'} onClick={remove}>
            {formatMessage({ id: 'pen.file.delete.confirmed' })}
          </Action>
          <Quiet disabled={state === 'deleting'} onClick={() => setState('idle')}>
            {formatMessage({ id: 'install.cancel' })}
          </Quiet>
        </div>
      )}
      {state === 'failed' && <p role="alert">{formatMessage({ id: 'scannen.delete.failed' })}</p>}
    </li>
  );
};

/** What is on the pen, each with a way to delete it. The files of `except` are left out. */
const PenBooks: React.FC<{ except?: Product }> = ({ except }) => {
  const { formatMessage } = useIntl();
  const { files, removeFile } = usePen();
  const { books, unknown, filesToDelete, deleteBook } = useBooksOnPen();
  const own = (except?.gameFiles ?? []).map((f) => f.fileName.toLowerCase());
  const others = unknown.filter((f) => !own.includes(f.name.toLowerCase()));
  const shown = books.filter((b) => b.product.id !== except?.id);
  const sum = (list: Array<PenFile>) => list.reduce((total, f) => total + Math.max(0, f.size), 0);
  const ofBook = (book: Product) => {
    const names = book.gameFiles.map((f) => f.fileName.toLowerCase());
    return files.filter((f) => names.includes(f.name.toLowerCase()));
  };

  if (!shown.length && !others.length) {
    return <p className={styles.empty}>{formatMessage({ id: 'scannen.pen.empty' })}</p>;
  }
  return (
    <ul className={styles.root} data-testid="pen-books">
      {shown.map(({ product }) => (
        <Row
          key={product.id}
          name={product.name}
          size={sum(ofBook(product))}
          cover={<BookCover book={product} small />}
          onDelete={filesToDelete(product).length ? () => deleteBook(product) : undefined}
        />
      ))}
      {others.map((file) => (
        <Row
          key={file.name}
          name={file.name}
          size={file.size}
          cover={
            <span className={styles.file}>
              <Glyph name="copy" />
            </span>
          }
          onDelete={() => removeFile(file.name)}
        />
      ))}
    </ul>
  );
};

export default PenBooks;
