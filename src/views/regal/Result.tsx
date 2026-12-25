import { type Install, type InstallPhase, type Product, cn, usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import Cover from './Cover.tsx';
import PenConnect from './PenConnect.tsx';
import PenShelf from './PenShelf.tsx';
import styles from './Result.module.css';
import { CheckIcon, FolderIcon } from './icons.tsx';
import { filesOf, isComplete } from './model.ts';
import ui from './ui.module.css';

/** After the copy: which books are complete now, and how the rest gets there. */
const Result: React.FC<{
  phase: Extract<InstallPhase, { kind: 'done' | 'failed' }>;
  books: Array<Product>;
  install: Install;
  onRetry: () => void;
  onPick: () => void;
  /** To the checklist with the books that are not finished. */
  onRest: () => void;
  onBack: () => void;
  /** A book was deleted to make room. */
  onDeleted: (book: Product) => void;
}> = ({ phase, books, install, onRetry, onPick, onRest, onBack, onDeleted }) => {
  const { formatMessage } = useIntl();
  const { dirHandle } = usePen();
  const reason = phase.kind === 'failed' ? phase.result.reason : null;
  const complete = books.filter((b) => isComplete(b, install.files, phase.copied));
  const rest = books.length - complete.length;

  const openFiles = (book: Product) => {
    const files = filesOf(book, install.files).filter((f) => f.status !== 'unavailable');
    return formatMessage(
      { id: 'regal.result.open' },
      { n: files.filter((f) => !f.onPen && !phase.copied.includes(f.file.fileName)).length, total: files.length }
    );
  };

  return (
    <section className={styles.root} data-testid="result" data-kind={phase.kind}>
      <h2>
        {formatMessage(
          { id: reason ? 'regal.result.failed' : rest ? 'regal.result.partly' : 'regal.result.done' },
          { n: complete.length, total: books.length }
        )}
      </h2>
      {reason ? (
        <p className={cn(ui.note, ui.bad)} role="alert" data-testid="failure">
          {install.failureText}
        </p>
      ) : (
        <p className={cn(ui.note, ui.good)} role="status">
          {formatMessage({ id: 'regal.result.eject' })}
        </p>
      )}
      {phase.saveFailed && <p className={ui.note}>{formatMessage({ id: 'install.saveFailed' })}</p>}

      <ul className={styles.books}>
        {books.map((b) => {
          const done = complete.includes(b);
          return (
            <li key={b.id} data-result={b.id} data-complete={done}>
              <span className={styles.cover}>
                <Cover product={b} />
              </span>
              <span>
                <strong>{b.name}</strong>
                <span className={done ? styles.good : undefined}>
                  {done && <CheckIcon />}
                  {done ? formatMessage({ id: 'regal.result.complete' }) : openFiles(b)}
                </span>
              </span>
            </li>
          );
        })}
      </ul>

      <div className={styles.actions}>
        {reason && !dirHandle ? (
          <PenConnect />
        ) : reason === 'source' ? (
          <button type="button" className={cn(ui.button, ui.primary)} onClick={onPick}>
            <FolderIcon />
            {formatMessage({ id: 'regal.pick' })}
          </button>
        ) : (
          reason && (
            <button type="button" data-testid="retry" className={cn(ui.button, ui.primary)} onClick={onRetry}>
              {formatMessage({ id: 'regal.result.retry' })}
            </button>
          )
        )}
        {reason === 'denied' && dirHandle && <PenConnect />}
        {rest > 0 && (
          <button
            type="button"
            data-testid="rest"
            className={cn(ui.button, { [ui.primary]: !reason })}
            onClick={onRest}
          >
            {formatMessage({ id: 'regal.result.rest' }, { n: rest })}
          </button>
        )}
        <button
          type="button"
          data-testid="to-shelf"
          className={cn(ui.button, { [ui.primary]: !reason && !rest })}
          onClick={onBack}
        >
          {formatMessage({ id: 'regal.back' })}
        </button>
      </div>

      {reason === 'full' && dirHandle && (
        <div className={styles.shelf}>
          <PenShelf onDeleted={onDeleted} />
        </div>
      )}
    </section>
  );
};

export default Result;
