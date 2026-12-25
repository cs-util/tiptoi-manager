import { type Install, type InstallFile, type Product, cn, formatBytes } from '@shared';
import React from 'react';
import { useIntl } from 'react-intl';

import styles from './FileRow.module.css';
import { CheckIcon, DownloadIcon, WarnIcon } from './icons.tsx';
import ui from './ui.module.css';

/** One file on the checklist: for which books, how far it is, and what can be done. */
const FileRow: React.FC<{
  entry: InstallFile;
  owners: Array<Product>;
  install: Install;
  /** The file to tap now. */
  isNext: boolean;
}> = ({ entry, owners, install, isNext }) => {
  const { formatMessage } = useIntl();
  const { file, status, tapped, usable } = entry;
  const ref = React.useRef<HTMLLIElement>(null);

  React.useEffect(() => {
    if (isNext) ref.current.scrollIntoView({ block: 'nearest' });
  }, [isNext]);

  const waiting = status === 'missing';
  const text = waiting
    ? formatMessage({ id: tapped ? 'regal.file.tapped' : 'regal.file.open' }, { size: formatBytes(file.size, 0) })
    : entry.text;
  const done = usable || status === 'onPen';
  const troubled = (status === 'confirm' && !usable) || status === 'reject' || status === 'unavailable';

  return (
    <li
      ref={ref}
      className={cn(styles.root, { [styles.next]: isNext, [styles.done]: done, [styles.troubled]: troubled })}
      data-file={file.fileName}
      data-status={status}
      data-next={isNext || undefined}
    >
      <span className={styles.tick}>{done ? <CheckIcon /> : troubled ? <WarnIcon /> : null}</span>
      <div className={styles.what}>
        <strong>{owners.map((b) => b.name).join(' + ')}</strong>
        <span className={styles.name}>{file.fileName}</span>
        <span className={styles.text} aria-live="polite">
          {text}
          {!entry.downloadable &&
            entry.saved &&
            status !== 'onPen' &&
            ` ${formatMessage({ id: 'install.unavailable.saved' })}`}
        </span>
      </div>
      {entry.downloadable && !done && (
        <a
          className={cn(ui.button, styles.load, { [styles.tapped]: tapped && status !== 'reject' })}
          href={file.url}
          rel="noopener noreferrer"
          onClick={() => install.markTapped(file)}
          aria-label={`${formatMessage({ id: 'install.download' }, { fileName: file.fileName })}${
            tapped ? ` (${formatMessage({ id: 'regal.file.tapped.short' })})` : ''
          }`}
        >
          {tapped && status !== 'reject' ? <CheckIcon /> : <DownloadIcon />}
          <span>
            {formatMessage({
              id: status === 'reject' ? 'regal.file.again' : tapped ? 'regal.file.tapped.short' : 'regal.file.load',
            })}
          </span>
        </a>
      )}
      {(status === 'confirm' || (entry.saved === 'older' && entry.origin === null && waiting)) && (
        <div className={styles.extra}>
          {status === 'confirm' ? (
            <button
              type="button"
              className={cn(ui.button, { [ui.primary]: !entry.confirmed })}
              aria-pressed={entry.confirmed}
              onClick={() => install.setConfirmed(file.fileName, !entry.confirmed)}
            >
              {formatMessage({ id: entry.confirmed ? 'regal.file.unconfirm' : 'install.check.confirm' })}
            </button>
          ) : (
            <button type="button" className={ui.button} onClick={() => install.useOlder(file)}>
              {formatMessage({ id: 'install.useOlder' })}
            </button>
          )}
        </div>
      )}
    </li>
  );
};

export default FileRow;
