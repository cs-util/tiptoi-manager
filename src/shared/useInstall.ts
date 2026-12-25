import React from 'react';
import { useIntl } from 'react-intl';

import { usePen } from '@app/FilesContext.tsx';
import type { GameFile, Product } from '@app/catalog/types.ts';
import { useGmeFileStore } from '@app/storage/StorageContext.tsx';
import { LS_TAPPED } from '@app/storage/constants.ts';

import { readChunks, readStart } from '@utils/fileSystem.ts';
import { formatBytes } from '@utils/functions.ts';

import { completedFiles, mergeGameFiles } from '../logic/batch.ts';
import { type CopyResult, copyToPen } from '../logic/copyToPen.ts';
import { GME_HEADER_BYTES, type Verdict, checkPickedFile } from '../logic/gme.ts';
import { type FilePlan, createLatest, planInstall } from '../logic/installState.ts';
import { matchSelected } from '../logic/names.ts';
import { readJson, writeJson } from './localJson.ts';

/** A file ready to be copied: picked from the download folder or kept in the browser. */
interface Source {
  blob: Blob;
  origin: 'picked' | 'saved';
  /** Version of the copy: the list's for a fresh download, its own for a kept one. */
  version: string;
  verdict: Verdict | null; // null while checking
}

type Failure = Extract<CopyResult, { ok: false }>;

export type InstallPhase =
  | { kind: 'select' }
  /** percent: of this file; totalPercent: of all files of this copy. */
  | { kind: 'copying'; fileName: string; percent: number; totalPercent: number }
  /** copied: names of the files written in this copy. */
  | { kind: 'done'; saveFailed: boolean; copied: Array<string> }
  | { kind: 'failed'; result: Failure; saveFailed: boolean; copied: Array<string> };

export type FileStatus = 'onPen' | 'unavailable' | 'missing' | 'checking' | 'ok' | 'confirm' | 'reject';

/** One file as a view shows it. */
export interface InstallFile extends FilePlan {
  /**
   * onPen: nothing to do; unavailable: no download and no kept copy;
   * missing: not picked yet; confirm: usable after setConfirmed(name, true);
   * reject: the picked file is wrong or cut off.
   */
  status: FileStatus;
  /** Translated sentence for the status. */
  text: string;
  /** What will be copied comes from the download folder or from the browser. */
  origin: Source['origin'] | null;
  confirmed: boolean;
  /** Will be copied: ok, or confirm and confirmed. */
  usable: boolean;
  /** The download link was tapped before (also in an earlier visit). */
  tapped: boolean;
}

const check = (blob: Blob, file: GameFile): Promise<Verdict> =>
  readStart(blob, GME_HEADER_BYTES).then((header) =>
    checkPickedFile({ size: blob.size, header, chunks: () => readChunks(blob) }, file)
  );

/**
 * The whole way of one or more products onto the pen, without any display:
 * download links, picking and checking files, copying, cancelling, results.
 */
export const useInstall = (products: Array<Product>) => {
  const { formatMessage } = useIntl();
  const { files: penFiles, dirHandle, reloadFiles, setBusy } = usePen();
  const { savedFiles, getFile, saveFile, confirmedSizes, confirmSize } = useGmeFileStore();
  const [sources, setSources] = React.useState<Record<string, Source>>({});
  const [confirmed, setConfirmedMap] = React.useState<Record<string, boolean>>({});
  const [unmatched, setUnmatched] = React.useState<Array<string>>([]);
  const [phase, setPhase] = React.useState<InstallPhase>({ kind: 'select' });
  const [tapped, setTapped] = React.useState<Record<string, string>>(() => readJson(LS_TAPPED, {}));
  /** Only the newest check of a file may set its result. */
  const latest = React.useRef(createLatest());
  /** Files picked by hand; a kept copy never replaces them. */
  const picked = React.useRef(new Set<string>());
  const controller = React.useRef<AbortController>(null);

  const productKey = products.map((p) => p.id).join('|');
  const plan = React.useMemo(
    () => planInstall(mergeGameFiles(products), penFiles, savedFiles, confirmedSizes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [productKey, penFiles, savedFiles, confirmedSizes]
  );

  const checkInto = (file: GameFile, blob: Blob, origin: Source['origin'], version = file.version) => {
    if (origin === 'saved' && picked.current.has(file.fileName)) return;
    if (origin === 'picked') picked.current.add(file.fileName);
    const isCurrent = latest.current.start(file.fileName);
    setSources((s) => ({ ...s, [file.fileName]: { blob, origin, version, verdict: null } }));
    setConfirmedMap((c) => ({ ...c, [file.fileName]: false }));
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
    plan.relevant.forEach((f) => {
      // checked before: another book in the list must not undo "use it anyway"
      const source = sources[f.file.fileName];
      const kept = savedFiles.find((s) => s.fileName === f.file.fileName);
      if (source?.origin === 'saved' && source.version === kept?.version && source.blob.size === kept.size) return;
      if (f.saved === 'current' || (f.saved && !f.downloadable)) takeSaved(f.file);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey, productKey]);

  const pick = (list: FileList | Array<File>) => {
    const result = matchSelected(
      Array.from(list),
      plan.relevant.map((f) => f.file)
    );
    setUnmatched(result.unmatched.map((f) => f.name));
    for (const { file } of plan.relevant) {
      const blob = result.matches[file.fileName];
      if (blob) checkInto(file, blob, 'picked');
    }
  };

  const usable = (fileName: string) => {
    const verdict = sources[fileName]?.verdict;
    return verdict?.kind === 'ok' || (verdict?.kind === 'confirm' && Boolean(confirmed[fileName]));
  };

  const statusText = (file: GameFile, s?: Source): string => {
    if (!s) return formatMessage({ id: 'install.check.missing' });
    if (!s.verdict) return formatMessage({ id: 'install.check.checking' });
    const from = s.origin === 'saved' ? `${formatMessage({ id: 'install.fromBrowser' })} ` : '';
    if (s.verdict.kind === 'ok') return from + formatMessage({ id: 'install.check.ok' });
    if (s.verdict.kind === 'reject') return from + formatMessage({ id: `install.check.${s.verdict.reason}` });
    // a difference of a few bytes disappears in "68.08 MiB": name the bytes then
    const same = formatBytes(s.blob.size) === formatBytes(file.size);
    const size = (bytes: number) => (same ? `${bytes} Bytes` : formatBytes(bytes));
    const sizes = { actual: size(s.blob.size), expected: size(file.size) };
    return from + s.verdict.reasons.map((r) => formatMessage({ id: `install.check.${r}` }, sizes)).join(' ');
  };

  const files = plan.files.map((f): InstallFile => {
    const { fileName } = f.file;
    const source = sources[fileName];
    const status: FileStatus = f.onPen
      ? 'onPen'
      : !f.downloadable && !f.saved
      ? 'unavailable'
      : !source
      ? 'missing'
      : source.verdict?.kind ?? 'checking';
    return {
      ...f,
      status,
      text:
        status === 'onPen'
          ? formatMessage({ id: 'install.onPen' })
          : status === 'unavailable'
          ? formatMessage({ id: 'install.unavailable' }, { fileName })
          : statusText(f.file, source),
      origin: source?.origin ?? null,
      confirmed: Boolean(confirmed[fileName]),
      usable: usable(fileName),
      tapped: tapped[fileName] === f.file.version,
    };
  });
  const needed = files.filter((f) => f.status !== 'onPen' && f.status !== 'unavailable');
  const readyFiles = needed.filter((f) => f.usable);

  const rememberTaps = (change: (before: Record<string, string>) => Record<string, string>) =>
    setTapped((before) => {
      const next = change(before);
      writeJson(LS_TAPPED, next);
      return next;
    });

  /** Copies everything needed, or with onlyReady the files that are ready now. */
  const copy = async (onlyReady = false) => {
    if (!needed.length) {
      // a file that was written but not read back turned out complete
      setPhase({ kind: 'select' });
      return;
    }
    const batch = (onlyReady ? readyFiles : needed).map((f) => ({ file: f.file, source: sources[f.file.fileName] }));
    if (!dirHandle || controller.current || !batch.length || !batch.every((b) => usable(b.file.fileName))) return;
    const names = batch.map((b) => b.file.fileName);
    const total = batch.reduce((sum, b) => sum + b.source.blob.size, 0);
    const before = (fileName: string) =>
      batch.slice(0, names.indexOf(fileName)).reduce((sum, b) => sum + b.source.blob.size, 0);
    const percent = (part: number, whole: number) => (whole ? Math.floor((part / whole) * 100) : 100);
    controller.current = new AbortController();
    setBusy(true);
    setPhase({ kind: 'copying', fileName: names[0], percent: 0, totalPercent: 0 });
    try {
      const result = await copyToPen(
        dirHandle as any,
        batch.map((b) => ({ fileName: b.file.fileName, blob: b.source.blob })),
        {
          signal: controller.current.signal,
          onStep: (fileName, written, size) =>
            setPhase({
              kind: 'copying',
              fileName,
              percent: percent(written, size),
              totalPercent: percent(before(fileName) + written, total),
            }),
        }
      );
      await reloadFiles();
      const copied = completedFiles(names, result);
      const finished = batch.filter((b) => copied.includes(b.file.fileName));
      // a size accepted with "use it anyway" counts as installed from now on,
      // unless the copy was older than the list
      for (const { file, source } of finished) {
        if (source.blob.size !== file.size) confirmSize(file, source.blob.size, source.version);
      }
      rememberTaps((t) => Object.fromEntries(Object.entries(t).filter(([name]) => !copied.includes(name))));
      // keep picked files for "My Tiptois"; a full browser storage must not undo the install
      let saveFailed = false;
      for (const { file, source } of finished) {
        if (source.origin !== 'picked') continue;
        try {
          await saveFile({
            fileName: file.fileName,
            blob: source.blob,
            size: source.blob.size,
            version: file.version,
            savedAt: new Date().toISOString(),
          });
        } catch {
          saveFailed = true;
        }
      }
      setPhase(
        result.ok
          ? { kind: 'done', saveFailed, copied }
          : { kind: 'failed', result: result as Failure, saveFailed, copied }
      );
    } catch (e) {
      // copyToPen reports its failures; this is for anything unforeseen
      const message = String((e as Error)?.message ?? e);
      const result: Failure = { ok: false, fileName: names[0], reason: 'other', cleanup: 'nothing-written', message };
      setPhase({ kind: 'failed', result, saveFailed: false, copied: [] });
    } finally {
      controller.current = null;
      setBusy(false);
    }
  };

  const failure = phase.kind === 'failed' ? phase.result : null;

  return {
    /** All files of the products, one that several share once. */
    files,
    /** Those that still have to get onto the pen. */
    needed,
    readyFiles,
    /** Everything needed is ready and the pen is connected. */
    ready: Boolean(dirHandle) && needed.length > 0 && readyFiles.length === needed.length,
    /** Nothing can be installed: no download and no kept copy for any file. */
    unavailable: plan.relevant.length === 0,
    /** Installed / update / incomplete / missing / unavailable for all products together. */
    state: plan.state,
    /** Bytes still to be downloaded (needed and not yet ready). */
    missingBytes: needed.filter((f) => !f.usable).reduce((sum, f) => sum + f.file.size, 0),
    /** Names picked last time that belong to none of the products. */
    unmatched,
    phase,
    /** Translated reason and what happened to the file, after a failed copy. */
    failureText: failure
      ? formatMessage({ id: `install.failed.${failure.reason}` }, { message: failure.message ?? '' }) +
        (failure.cleanup === 'nothing-written'
          ? ''
          : ` ${formatMessage({ id: `install.cleanup.${failure.cleanup}` }, { fileName: failure.fileName })}`)
      : null,
    /** Files from an <input type="file" multiple>. */
    pick,
    /** Use the older copy kept in the browser instead of a new download. */
    useOlder: (file: GameFile) => {
      picked.current.delete(file.fileName);
      return takeSaved(file);
    },
    setConfirmed: (fileName: string, value: boolean) => setConfirmedMap((c) => ({ ...c, [fileName]: value })),
    /** Call it in the onClick of a download link; the link itself starts the download. */
    markTapped: (file: GameFile) => rememberTaps((t) => ({ ...t, [file.fileName]: file.version })),
    copy,
    cancel: () => controller.current?.abort(),
    /** Back to the selection after "done" or "failed"; checked files stay. */
    reset: () => {
      setPhase({ kind: 'select' });
      setUnmatched([]);
    },
  };
};

export type Install = ReturnType<typeof useInstall>;
