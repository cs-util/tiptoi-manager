import { type Install, type InstallFile, type Product, cn, formatBytes, useOnline, usePen } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import Cover from './Cover.tsx';
import FileRow from './FileRow.tsx';
import styles from './Packing.module.css';
import PenConnect from './PenConnect.tsx';
import { BackIcon, CheckIcon, CloseIcon, DownloadIcon, FolderIcon, PenIcon } from './icons.tsx';
import { ownersOf } from './model.ts';
import ui from './ui.module.css';

/** How long the big button stays on a tapped file: feedback, and a double tap loads nothing twice. */
const HOLD_MS = 900;

/**
 * The checklist for the whole stack. The big button at the bottom always is the
 * next step, so that one thumb gets through: load, load, pick, copy.
 */
const Packing: React.FC<{
  books: Array<Product>;
  install: Install;
  onRemove: (book: Product) => void;
  onBack: () => void;
  onCopy: (onlyReady: boolean) => void;
  onPick: () => void;
}> = ({ books, install, onRemove, onBack, onCopy, onPick }) => {
  const { formatMessage } = useIntl();
  const { dirHandle } = usePen();
  const online = useOnline();
  const { files, needed, readyFiles } = install;
  const [held, setHeld] = React.useState<InstallFile | null>(null);

  React.useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(null), HOLD_MS);
    return () => clearTimeout(timer);
  }, [held]);

  const open = needed.filter((f) => !f.usable);
  // a kept copy fills in by itself in a moment
  const toLoad = needed.filter((f) => f.downloadable && f.saved !== 'current');
  const next = online ? toLoad.find((f) => f.status === 'missing' && !f.tapped) : undefined;
  const checking = needed.some((f) => f.status === 'checking');
  const allReady = needed.length > 0 && open.length === 0;
  const load = held ?? next;

  const pickButton = (main: boolean, primary = main) => (
    <button
      type="button"
      data-testid={main ? 'pick' : 'pick-early'}
      className={cn(ui.button, ui.wide, { [ui.primary]: primary })}
      onClick={onPick}
    >
      <FolderIcon />
      {formatMessage({ id: main ? 'regal.pick' : 'regal.pick.early' })}
    </button>
  );

  const onlyReady = dirHandle && readyFiles.length > 0 && open.length > 0 && !checking && (
    <button type="button" data-testid="copy-ready" className={cn(ui.button, ui.wide)} onClick={() => onCopy(true)}>
      {formatMessage({ id: 'regal.copy.ready' }, { n: readyFiles.length })}
    </button>
  );

  const step = () => {
    if (load)
      return (
        <React.Fragment>
          <p className={styles.hint}>
            {formatMessage(
              { id: held ? 'regal.step.started' : 'regal.step.load' },
              { n: toLoad.findIndex((f) => f.file.fileName === load.file.fileName) + 1, total: toLoad.length }
            )}
          </p>
          {/* the key gives every file its own link: an address must not change under a running tap */}
          <a
            key={load.file.fileName}
            data-testid="load-next"
            className={cn(ui.button, ui.wide, { [ui.primary]: !held })}
            href={load.file.url}
            rel="noopener noreferrer"
            onClick={(e) => {
              if (held) return e.preventDefault();
              install.markTapped(load.file);
              setHeld(load);
            }}
          >
            {held ? <CheckIcon /> : <DownloadIcon />}
            <span className={styles.loadName}>
              {held
                ? formatMessage({ id: 'regal.file.tapped.short' })
                : `${ownersOf(load, books)[0]?.name} (${formatBytes(load.file.size, 0)})`}
            </span>
          </a>
        </React.Fragment>
      );
    if (needed.length === 0)
      return (
        <React.Fragment>
          <p className={styles.hint}>
            {formatMessage({ id: install.unavailable ? 'regal.step.unavailable' : 'install.nothing' })}
          </p>
          <button type="button" className={cn(ui.button, ui.primary, ui.wide)} onClick={onBack}>
            {formatMessage({ id: 'regal.back' })}
          </button>
        </React.Fragment>
      );
    if (checking)
      return (
        <p className={styles.hint} role="status">
          {formatMessage({ id: 'regal.step.checking' })}
        </p>
      );
    if (!allReady)
      return (
        <React.Fragment>
          <p className={styles.hint}>
            {formatMessage({
              id: open.some((f) => f.status === 'confirm')
                ? 'regal.step.confirm'
                : open.some((f) => f.status === 'reject')
                ? 'regal.step.reject'
                : 'regal.step.pick',
            })}
          </p>
          {pickButton(
            true,
            open.every((f) => f.status !== 'confirm')
          )}
          {onlyReady}
        </React.Fragment>
      );
    if (!dirHandle)
      return (
        <React.Fragment>
          <p className={styles.hint}>{formatMessage({ id: 'regal.step.connect' })}</p>
          <PenConnect />
        </React.Fragment>
      );
    return (
      <React.Fragment>
        <p className={styles.hint}>{formatMessage({ id: 'regal.step.copy' })}</p>
        <button
          type="button"
          data-testid="copy"
          className={cn(ui.button, ui.primary, ui.wide)}
          onClick={() => onCopy(false)}
        >
          <PenIcon />
          {formatMessage({ id: 'install.copy' })}
        </button>
      </React.Fragment>
    );
  };

  return (
    <section className={styles.root} data-testid="packing">
      <header className={styles.header}>
        <button type="button" className={cn(ui.button, styles.back)} onClick={onBack}>
          <BackIcon />
          {formatMessage({ id: 'regal.back.short' })}
        </button>
        <h2>{formatMessage({ id: 'regal.packing.title' }, { n: books.length })}</h2>
      </header>

      <ul className={styles.books}>
        {books.map((b) => (
          <li key={b.id} data-packed={b.id}>
            <Cover product={b} />
            <button
              type="button"
              className={styles.remove}
              onClick={() => onRemove(b)}
              aria-label={formatMessage({ id: 'regal.packing.remove' }, { name: b.name })}
            >
              <span>
                <CloseIcon />
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className={styles.board} />

      <div className={styles.body}>
        {!online && open.length > 0 && <p className={ui.note}>{formatMessage({ id: 'regal.offline' })}</p>}
        <h3>
          {formatMessage({ id: 'regal.packing.files' }, { done: files.length - open.length, total: files.length })}
        </h3>
        <ul className={styles.files} data-testid="checks">
          {files.map((f) => (
            <FileRow
              key={f.file.fileName}
              entry={f}
              owners={ownersOf(f, books)}
              install={install}
              isNext={f.file.fileName === next?.file.fileName}
            />
          ))}
        </ul>
        {install.unmatched.length > 0 && (
          <p className={cn(ui.note, ui.bad)} role="alert" data-testid="unmatched">
            {formatMessage({ id: 'regal.unmatched' }, { names: install.unmatched.join(', ') })}
          </p>
        )}
        {next && (
          <div className={styles.early}>
            {pickButton(false)}
            {onlyReady}
          </div>
        )}
        {!dirHandle && !allReady && needed.length > 0 && (
          <div className={styles.pen}>
            <p>{formatMessage({ id: 'regal.packing.pen' })}</p>
            <PenConnect quiet />
          </div>
        )}
      </div>

      <footer className={styles.footer} data-testid="step">
        <div>{step()}</div>
      </footer>
    </section>
  );
};

export default Packing;
