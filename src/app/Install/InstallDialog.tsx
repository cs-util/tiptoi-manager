import { type InstallFile, useInstall } from '@shared';
import { Button, ButtonGroup, ContentModal, Notification } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import DirectoryPicker from '@app/DirectoryPicker.tsx';
import { usePen } from '@app/FilesContext.tsx';
import type { Product } from '@app/catalog/types.ts';

import { formatBytes } from '@utils/functions.ts';

import styles from './InstallDialog.module.css';

const InstallDialog: React.FC<{ product: Product; onClose: () => void }> = ({ product, onClose }) => {
  const { formatMessage } = useIntl();
  const { dirHandle } = usePen();
  const install = useInstall([product]);
  const { files, needed, phase } = install;
  const plural = files.filter((f) => f.downloadable || f.saved).length > 1 ? '.plural' : '';

  /** Step 1 line of a file: link, note about the pen or the browser copy. */
  const fileLine = (f: InstallFile) => {
    const { file } = f;
    if (f.onPen)
      return (
        <span>
          {file.fileName}: {formatMessage({ id: 'install.onPen' })}
        </span>
      );
    if (!f.downloadable)
      return (
        <span>
          {formatMessage({ id: 'install.unavailable' }, { fileName: file.fileName })}
          {f.saved && ` ${formatMessage({ id: 'install.unavailable.saved' })}`}
        </span>
      );
    return (
      <React.Fragment>
        <a
          className={styles.download}
          href={file.url}
          rel="noopener noreferrer"
          onClick={() => install.markTapped(file)}
        >
          {formatMessage({ id: 'install.download' }, { fileName: file.fileName })}
        </a>{' '}
        <span className={styles.size}>({formatBytes(file.size)})</span>
        {f.saved === 'current' && <span> {formatMessage({ id: 'install.saved' })}</span>}
        {f.saved === 'older' && f.origin !== 'saved' && (
          <button type="button" className={styles.older} onClick={() => install.useOlder(file)}>
            {formatMessage({ id: 'install.useOlder' })}
          </button>
        )}
      </React.Fragment>
    );
  };

  const busy = phase.kind === 'copying';

  return (
    <ContentModal title={formatMessage({ id: 'install.title' })} onClose={onClose} full={false} preventClose={busy}>
      <div className={styles.root} data-testid="install-dialog">
        <h3 className={styles.product}>{product.name}</h3>

        {phase.kind === 'done' ? (
          <div className={styles.result}>
            <Notification type="success">{formatMessage({ id: 'install.done' })}</Notification>
            {phase.saveFailed && (
              <Notification type="message">{formatMessage({ id: 'install.saveFailed' })}</Notification>
            )}
            <ButtonGroup align="center">
              <Button onClick={onClose}>{formatMessage({ id: 'install.close' })}</Button>
            </ButtonGroup>
          </div>
        ) : (
          <React.Fragment>
            <section className={styles.step}>
              <h4>{formatMessage({ id: `install.step1${plural}` })}</h4>
              <ul className={styles.files}>
                {files.map((f) => (
                  <li key={f.file.fileName} className={styles.file} data-file={f.file.fileName}>
                    {fileLine(f)}
                  </li>
                ))}
              </ul>
            </section>

            {install.unavailable ? (
              <div data-testid="install-unavailable">
                <Notification type="error">{formatMessage({ id: 'install.nothingAvailable' })}</Notification>
              </div>
            ) : (
              <React.Fragment>
                <section className={styles.step}>
                  <h4>{formatMessage({ id: `install.step2${plural}` })}</h4>
                  <label className={styles.pick}>
                    <span className={styles.pickButton}>{formatMessage({ id: 'install.pick' })}</span>
                    <input
                      id="install-pick"
                      type="file"
                      multiple
                      disabled={busy}
                      onChange={(e) => {
                        e.target.files && install.pick(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <ul className={styles.files} data-testid="checks">
                    {needed.map(({ file, status, text, confirmed }) => (
                      <li key={file.fileName} className={styles.file} data-state={status}>
                        <strong>{file.fileName}</strong>: {text}
                        {status === 'confirm' && (
                          <label className={styles.confirm}>
                            <input
                              type="checkbox"
                              checked={confirmed}
                              onChange={(e) => install.setConfirmed(file.fileName, e.target.checked)}
                            />{' '}
                            {formatMessage({ id: 'install.check.confirm' })}
                          </label>
                        )}
                      </li>
                    ))}
                  </ul>
                  {install.unmatched.length > 0 && (
                    <Notification type="error">
                      {formatMessage({ id: 'install.unmatched' }, { names: install.unmatched.join(', ') })}
                    </Notification>
                  )}
                </section>

                <section className={styles.step}>
                  <h4>{formatMessage({ id: 'install.step3' })}</h4>
                  {needed.length === 0 ? (
                    <Notification type="success">{formatMessage({ id: 'install.nothing' })}</Notification>
                  ) : !dirHandle ? (
                    <React.Fragment>
                      <p>{formatMessage({ id: 'install.connectFirst' })}</p>
                      <DirectoryPicker />
                    </React.Fragment>
                  ) : (
                    <ButtonGroup align="center">
                      <Button
                        id="install-copy"
                        icon="save"
                        onClick={() => install.copy()}
                        disabled={!install.ready || busy}
                        loading={busy}
                      >
                        {formatMessage({ id: 'install.copy' })}
                      </Button>
                      {busy && (
                        <Button id="install-cancel" layout="ghost" color="black" onClick={install.cancel}>
                          {formatMessage({ id: 'install.cancel' })}
                        </Button>
                      )}
                    </ButtonGroup>
                  )}
                  {phase.kind === 'copying' && (
                    <Notification type="message" className={styles.status}>
                      {formatMessage({ id: 'install.copying' }, { fileName: phase.fileName, percent: phase.percent })}
                    </Notification>
                  )}
                  {install.failureText && (
                    <div className={styles.status} data-testid="install-failed">
                      <Notification type="error">{install.failureText}</Notification>
                    </div>
                  )}
                </section>
              </React.Fragment>
            )}
          </React.Fragment>
        )}
      </div>
    </ContentModal>
  );
};

export default InstallDialog;
