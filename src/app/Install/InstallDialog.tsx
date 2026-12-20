import { Button, ButtonGroup, ContentModal, Notification } from '@theme';
import React from 'react';
import { useIntl } from 'react-intl';

import DirectoryPicker from '@app/DirectoryPicker.tsx';
import { useDirHandle, usePenFiles } from '@app/FilesContext.tsx';
import { GameFile, Product } from '@app/catalog/types.ts';
import { useGmeFileStore } from '@app/storage/StorageContext.tsx';

import { readChunks, readStart } from '@utils/fileSystem.ts';
import { formatBytes } from '@utils/functions.ts';

import { CopyResult, copyToPen } from '../../logic/copyToPen.ts';
import { GME_HEADER_BYTES, Verdict, checkPickedFile } from '../../logic/gme.ts';
import { matchSelected } from '../../logic/names.ts';
import styles from './InstallDialog.module.css';

/** A file ready to be copied: picked from the download folder or kept in the browser. */
interface Source {
  blob: Blob;
  origin: 'picked' | 'saved';
  verdict: Verdict | null; // null while checking
}

type Phase =
  | { kind: 'select' }
  | { kind: 'copying'; fileName: string }
  | { kind: 'done'; saveFailed: boolean }
  | { kind: 'failed'; result: Extract<CopyResult, { ok: false }> };

const check = (blob: Blob, file: GameFile): Promise<Verdict> =>
  readStart(blob, GME_HEADER_BYTES).then((header) =>
    checkPickedFile({ size: blob.size, header, chunks: () => readChunks(blob) }, file)
  );

const usable = (s?: Source, confirmed?: boolean) =>
  Boolean(s?.verdict) && (s.verdict.kind === 'ok' || (s.verdict.kind === 'confirm' && confirmed));

const InstallDialog: React.FC<{ product: Product; onClose: () => void }> = ({ product, onClose }) => {
  const { formatMessage } = useIntl();
  const [dirHandle] = useDirHandle();
  const { files: penFiles, reloadFiles } = usePenFiles();
  const { savedFiles, getFile, saveFile } = useGmeFileStore();
  const [sources, setSources] = React.useState<Record<string, Source>>({});
  const [confirmed, setConfirmed] = React.useState<Record<string, boolean>>({});
  const [unmatched, setUnmatched] = React.useState<Array<string>>([]);
  const [phase, setPhase] = React.useState<Phase>({ kind: 'select' });

  const loadable = product.gameFiles.filter((f) => !f.unavailableSince);
  const unavailable = product.gameFiles.filter((f) => f.unavailableSince);
  const onPenOk = (f: GameFile) =>
    penFiles.some((p) => p.name.toLowerCase() === f.fileName.toLowerCase() && p.size === f.size);
  const needed = loadable.filter((f) => !onPenOk(f));
  const plural = loadable.length > 1 ? '.plural' : '';

  /** A saved copy never replaces a file picked by hand. */
  const setSource = (fileName: string, source: Source) =>
    setSources((s) =>
      source.origin === 'saved' && s[fileName]?.origin === 'picked' ? s : { ...s, [fileName]: source }
    );

  const checkInto = (file: GameFile, blob: Blob, origin: Source['origin']) => {
    setSource(file.fileName, { blob, origin, verdict: null });
    check(blob, file)
      .catch((): Verdict => ({ kind: 'reject', reason: 'not-gme' }))
      .then((verdict) => setSource(file.fileName, { blob, origin, verdict }));
  };

  // files kept in the browser fill in what has not been picked
  const savedKey = savedFiles.map((s) => s.fileName).join('/');
  React.useEffect(() => {
    loadable.forEach((file) => {
      if (!savedFiles.some((s) => s.fileName === file.fileName)) return;
      getFile(file.fileName)
        .then((saved) => saved && checkInto(file, saved.blob, 'saved'))
        .catch(() => {});
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey]);

  const onPick = (list: FileList) => {
    const picked = Array.from(list);
    const result = matchSelected(picked, loadable);
    setUnmatched(result.unmatched.map((f) => f.name));
    for (const file of loadable) {
      const blob = result.matches[file.fileName];
      if (blob) {
        setConfirmed((c) => ({ ...c, [file.fileName]: false }));
        checkInto(file, blob, 'picked');
      }
    }
  };

  const ready =
    Boolean(dirHandle) && needed.length > 0 && needed.every((f) => usable(sources[f.fileName], confirmed[f.fileName]));

  const copy = async () => {
    const items = needed.map((f) => ({ fileName: f.fileName, blob: sources[f.fileName].blob }));
    setPhase({ kind: 'copying', fileName: items[0].fileName });
    const result = await copyToPen(dirHandle as any, items, (fileName) => setPhase({ kind: 'copying', fileName }));
    await reloadFiles();
    if (!result.ok) {
      setPhase({ kind: 'failed', result: result as Extract<CopyResult, { ok: false }> });
      return;
    }
    // keep picked files for "My Tiptois"; a full browser storage must not undo the install
    let saveFailed = false;
    for (const f of needed) {
      const s = sources[f.fileName];
      if (s.origin !== 'picked') continue;
      try {
        await saveFile({
          fileName: f.fileName,
          blob: s.blob,
          size: s.blob.size,
          version: f.version,
          savedAt: new Date().toISOString(),
        });
      } catch {
        saveFailed = true;
      }
    }
    setPhase({ kind: 'done', saveFailed });
  };

  const verdictText = (file: GameFile, s?: Source) => {
    if (!s) return formatMessage({ id: 'install.check.missing' });
    if (!s.verdict) return formatMessage({ id: 'install.check.checking' });
    if (s.verdict.kind === 'ok') return formatMessage({ id: 'install.check.ok' });
    if (s.verdict.kind === 'reject') return formatMessage({ id: `install.check.${s.verdict.reason}` });
    return s.verdict.reasons
      .map((r) =>
        formatMessage(
          { id: `install.check.${r}` },
          { actual: formatBytes(s.blob.size), expected: formatBytes(file.size) }
        )
      )
      .join(' ');
  };

  const busy = phase.kind === 'copying';

  return (
    <ContentModal title={formatMessage({ id: 'install.title' })} onClose={onClose} full={false} preventClose={busy}>
      <div className={styles.root} data-testid="install-dialog">
        <h3 className={styles.product}>{product.name}</h3>

        {phase.kind === 'done' ? (
          <div className={styles.result}>
            <Notification type="success">{formatMessage({ id: 'install.done' })}</Notification>
            {phase.saveFailed && <Notification type="message">{formatMessage({ id: 'install.saveFailed' })}</Notification>}
            <ButtonGroup align="center">
              <Button onClick={onClose}>{formatMessage({ id: 'install.close' })}</Button>
            </ButtonGroup>
          </div>
        ) : (
          <React.Fragment>
            <section className={styles.step}>
              <h4>{formatMessage({ id: `install.step1${plural}` })}</h4>
              <ul className={styles.files}>
                {loadable.map((file) => (
                  <li key={file.fileName} className={styles.file}>
                    {onPenOk(file) ? (
                      <span>
                        {file.fileName}: {formatMessage({ id: 'install.onPen' })}
                      </span>
                    ) : sources[file.fileName]?.origin === 'saved' ? (
                      <span>
                        {file.fileName}: {formatMessage({ id: 'install.saved' })}
                      </span>
                    ) : (
                      <a className={styles.download} href={file.url} rel="noopener noreferrer">
                        {formatMessage({ id: 'install.download' }, { fileName: file.fileName })}
                      </a>
                    )}{' '}
                    <span className={styles.size}>({formatBytes(file.size)})</span>
                  </li>
                ))}
                {unavailable.map((file) => (
                  <li key={file.fileName} className={styles.file}>
                    {formatMessage({ id: 'install.unavailable' }, { fileName: file.fileName })}
                  </li>
                ))}
              </ul>
            </section>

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
                    e.target.files && onPick(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
              <ul className={styles.files} data-testid="checks">
                {needed.map((file) => {
                  const s = sources[file.fileName];
                  const v = s?.verdict;
                  return (
                    <li
                      key={file.fileName}
                      className={styles.file}
                      data-state={!s ? 'missing' : !v ? 'checking' : v.kind}
                    >
                      <strong>{file.fileName}</strong>: {verdictText(file, s)}
                      {v?.kind === 'confirm' && (
                        <label className={styles.confirm}>
                          <input
                            type="checkbox"
                            checked={Boolean(confirmed[file.fileName])}
                            onChange={(e) => setConfirmed((c) => ({ ...c, [file.fileName]: e.target.checked }))}
                          />{' '}
                          {formatMessage({ id: 'install.check.confirm' })}
                        </label>
                      )}
                    </li>
                  );
                })}
              </ul>
              {unmatched.length > 0 && (
                <Notification type="error">
                  {formatMessage({ id: 'install.unmatched' }, { names: unmatched.join(', ') })}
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
                  <Button id="install-copy" icon="save" onClick={copy} disabled={!ready || busy} loading={busy}>
                    {formatMessage({ id: 'install.copy' })}
                  </Button>
                </ButtonGroup>
              )}
              {phase.kind === 'copying' && (
                <Notification type="message" className={styles.status}>
                  {formatMessage({ id: 'install.copying' }, { fileName: phase.fileName })}
                </Notification>
              )}
              {phase.kind === 'failed' && (
                <Notification type="error" className={styles.status}>
                  {formatMessage(
                    { id: `install.failed.${phase.result.reason}` },
                    { message: phase.result.message ?? '' }
                  )}{' '}
                  {phase.result.cleaned
                    ? formatMessage({ id: 'install.failed.cleaned' })
                    : formatMessage({ id: 'install.failed.notCleaned' }, { fileName: phase.result.fileName })}
                </Notification>
              )}
            </section>
          </React.Fragment>
        )}
      </div>
    </ContentModal>
  );
};

export default InstallDialog;
