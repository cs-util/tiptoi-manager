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
import { FilePlan, createLatest } from '../../logic/installState.ts';
import { matchSelected } from '../../logic/names.ts';
import styles from './InstallDialog.module.css';
import { useInstallPlan } from './useInstallPlan.ts';

/** A file ready to be copied: picked from the download folder or kept in the browser. */
interface Source {
  blob: Blob;
  origin: 'picked' | 'saved';
  /** Version of the copy: the list's for a fresh download, its own for a kept one. */
  version: string;
  verdict: Verdict | null; // null while checking
}

type Phase =
  | { kind: 'select' }
  | { kind: 'copying'; fileName: string; percent: number }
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
  const { reloadFiles } = usePenFiles();
  const { savedFiles, getFile, saveFile, confirmSize } = useGmeFileStore();
  const plan = useInstallPlan(product);
  const [sources, setSources] = React.useState<Record<string, Source>>({});
  const [confirmed, setConfirmed] = React.useState<Record<string, boolean>>({});
  const [unmatched, setUnmatched] = React.useState<Array<string>>([]);
  const [phase, setPhase] = React.useState<Phase>({ kind: 'select' });
  /** Only the newest check of a file may set its result. */
  const latest = React.useRef(createLatest());
  /** Files picked by hand; a kept copy never replaces them. */
  const picked = React.useRef(new Set<string>());
  const cancel = React.useRef<AbortController>(null);

  const { relevant, needed } = plan;
  const plural = relevant.length > 1 ? '.plural' : '';

  const checkInto = (file: GameFile, blob: Blob, origin: Source['origin'], version = file.version) => {
    if (origin === 'saved' && picked.current.has(file.fileName)) return;
    if (origin === 'picked') picked.current.add(file.fileName);
    const isCurrent = latest.current.start(file.fileName);
    setSources((s) => ({ ...s, [file.fileName]: { blob, origin, version, verdict: null } }));
    setConfirmed((c) => ({ ...c, [file.fileName]: false }));
    check(blob, file)
      .catch((): Verdict => ({ kind: 'reject', reason: 'not-gme' }))
      .then((verdict) => {
        if (isCurrent()) setSources((s) => ({ ...s, [file.fileName]: { blob, origin, version, verdict } }));
      });
  };

  const takeSaved = (file: GameFile) =>
    getFile(file.fileName)
      .then((saved) => saved && checkInto(file, saved.blob, 'saved', saved.version))
      .catch(() => {});

  // A kept copy fills in by itself when it matches the list, or when it is the
  // only copy left; an older one is offered next to the download link.
  const savedKey = savedFiles.map((s) => `${s.fileName}/${s.version}/${s.size}`).join('|');
  React.useEffect(() => {
    relevant.forEach((f) => {
      if (f.saved === 'current' || (f.saved && !f.downloadable)) takeSaved(f.file);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey]);

  const onPick = (list: FileList) => {
    const result = matchSelected(
      Array.from(list),
      relevant.map((f) => f.file)
    );
    setUnmatched(result.unmatched.map((f) => f.name));
    for (const { file } of relevant) {
      const blob = result.matches[file.fileName];
      if (blob) checkInto(file, blob, 'picked');
    }
  };

  const ready =
    Boolean(dirHandle) &&
    needed.length > 0 &&
    needed.every((f) => usable(sources[f.file.fileName], confirmed[f.file.fileName]));

  const copy = async () => {
    const files = needed.map((f) => f.file);
    const items = files.map((f) => ({ fileName: f.fileName, blob: sources[f.fileName].blob }));
    const controller = new AbortController();
    cancel.current = controller;
    setPhase({ kind: 'copying', fileName: items[0].fileName, percent: 0 });
    const result = await copyToPen(dirHandle as any, items, {
      signal: controller.signal,
      onStep: (fileName, written, total) =>
        setPhase({ kind: 'copying', fileName, percent: total ? Math.floor((written / total) * 100) : 100 }),
    });
    cancel.current = null;
    await reloadFiles().catch(() => {});
    if (!result.ok) {
      setPhase({ kind: 'failed', result: result as Extract<CopyResult, { ok: false }> });
      return;
    }
    // a size accepted with "use it anyway" counts as installed from now on,
    // unless the copy was older than the list
    for (const f of files) {
      const { blob, version } = sources[f.fileName];
      if (blob.size !== f.size) confirmSize(f, blob.size, version);
    }
    // keep picked files for "My Tiptois"; a full browser storage must not undo the install
    let saveFailed = false;
    for (const f of files) {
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
    const from = s.origin === 'saved' ? `${formatMessage({ id: 'install.fromBrowser' })} ` : '';
    if (s.verdict.kind === 'ok') return from + formatMessage({ id: 'install.check.ok' });
    if (s.verdict.kind === 'reject') return from + formatMessage({ id: `install.check.${s.verdict.reason}` });
    return (
      from +
      s.verdict.reasons
        .map((r) =>
          formatMessage(
            { id: `install.check.${r}` },
            { actual: formatBytes(s.blob.size), expected: formatBytes(file.size) }
          )
        )
        .join(' ')
    );
  };

  /** Step 1 line of a file: link, note about the pen or the browser copy. */
  const fileLine = (f: FilePlan) => {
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
        <a className={styles.download} href={file.url} rel="noopener noreferrer">
          {formatMessage({ id: 'install.download' }, { fileName: file.fileName })}
        </a>{' '}
        <span className={styles.size}>({formatBytes(file.size)})</span>
        {f.saved === 'current' && <span> {formatMessage({ id: 'install.saved' })}</span>}
        {f.saved === 'older' && sources[file.fileName]?.origin !== 'saved' && (
          <button type="button" className={styles.older} onClick={() => takeSaved(file)}>
            {formatMessage({ id: 'install.useOlder' })}
          </button>
        )}
      </React.Fragment>
    );
  };

  const busy = phase.kind === 'copying';
  const failure = phase.kind === 'failed' ? phase.result : null;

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
                {plan.files.map((f) => (
                  <li key={f.file.fileName} className={styles.file} data-file={f.file.fileName}>
                    {fileLine(f)}
                  </li>
                ))}
              </ul>
            </section>

            {relevant.length === 0 ? (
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
                        e.target.files && onPick(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <ul className={styles.files} data-testid="checks">
                    {needed.map(({ file }) => {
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
                                onChange={(e) =>
                                  setConfirmed((c) => ({ ...c, [file.fileName]: e.target.checked }))
                                }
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
                      {busy && (
                        <Button
                          id="install-cancel"
                          layout="ghost"
                          color="black"
                          onClick={() => cancel.current?.abort()}
                        >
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
                  {failure && (
                    <div className={styles.status} data-testid="install-failed">
                      <Notification type="error">
                        {formatMessage({ id: `install.failed.${failure.reason}` }, { message: failure.message ?? '' })}
                        {failure.cleanup !== 'nothing-written' &&
                          ` ${formatMessage({ id: `install.cleanup.${failure.cleanup}` }, { fileName: failure.fileName })}`}
                      </Notification>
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
