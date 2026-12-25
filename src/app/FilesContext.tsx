import React from 'react';

import { forgetFolder, loadFolder, saveFolder } from '@app/storage/penFolderDB.ts';

import { deleteFile, getDirectoryEntries, getDirectoryHandle } from '@utils/fileSystem';

/** A .gme file on the pen with its size. */
export interface PenFile {
  name: string;
  size: number;
  handle: FileSystemFileHandle;
}

/**
 * none: no folder picked; remembered: a folder from before, one tap asks for
 * access again; unsure: picked, but without tiptoi.ico; connected.
 */
export type PenState = 'none' | 'remembered' | 'unsure' | 'connected';

/** lost: the folder could not be read (pen unplugged?). */
export type PenError = 'cancelled' | 'lost' | 'failed';

interface ContextI {
  files: Array<PenFile>;
  dirHandle: FileSystemDirectoryHandle;
  penState: PenState;
  penError: PenError | null;
  /** While the picker or the first read runs. */
  pending: boolean;
  /** Opens the folder picker; call it directly from a tap. */
  connect: () => Promise<void>;
  /** Asks for access to the remembered folder again; call it directly from a tap. */
  reconnect: () => Promise<void>;
  /** Use the picked folder although tiptoi.ico is missing. */
  useAnyway: () => Promise<void>;
  reloadFiles: () => Promise<void>;
  /** Deletes a file on the pen and reads the pen again; false if it is still there. */
  removeFile: (name: string) => Promise<boolean>;
  /** True while a copy runs: leaving the page would cut the file on the pen. */
  busy: boolean;
  setBusy: (busy: boolean) => void;
}

const nothing = async () => {};
const FilesContext = React.createContext<ContextI>({
  files: [],
  dirHandle: null,
  penState: 'none',
  penError: null,
  pending: false,
  connect: nothing,
  reconnect: nothing,
  useAnyway: nothing,
  reloadFiles: nothing,
  removeFile: async () => false,
  busy: false,
  setBusy: () => {},
});

const HIDDEN = ['stickerbogen_starterset.gme', 'schnellstart-anleitung.gme'];
const ACCESS = { mode: 'readwrite' } as const;

interface PenContent {
  files: Array<PenFile>;
  hasIco: boolean;
}

/** Reads the folder; throws if the pen is gone. */
const readPen = async (handle: FileSystemDirectoryHandle): Promise<PenContent> => {
  const entries = await getDirectoryEntries(handle);
  const isFile = (e: FileSystemHandle): e is FileSystemFileHandle => e.kind === 'file';
  const audio = entries
    .filter(isFile)
    .filter((e) => e.name.toLowerCase().endsWith('.gme') && !HIDDEN.includes(e.name.toLowerCase()));
  const files = await Promise.all(
    audio.map(async (file) => ({
      name: file.name,
      size: await file.getFile().then(
        (f) => f.size,
        () => -1
      ),
      handle: file,
    }))
  );
  return {
    files: files.sort((a, b) => a.name.localeCompare(b.name)),
    hasIco: entries.some((e) => isFile(e) && e.name.toLowerCase() === 'tiptoi.ico'),
  };
};

export const FilesContextProvider = ({ children }: { children?: any }) => {
  const [dirHandle, setDirHandle] = React.useState<FileSystemDirectoryHandle>(null);
  /** Picked without tiptoi.ico, or remembered from an earlier page. */
  const [candidate, setCandidate] = React.useState<FileSystemDirectoryHandle>(null);
  const [penState, setPenState] = React.useState<PenState>('none');
  const [penError, setPenError] = React.useState<PenError | null>(null);
  const [pending, setPending] = React.useState<boolean>(false);
  const [files, setFiles] = React.useState<Array<PenFile>>([]);
  const [busy, setBusy] = React.useState<boolean>(false);
  /** A tap on "connect" wins over the automatic try at the start. */
  const touched = React.useRef(false);

  /** The user said yes to the candidate although tiptoi.ico is missing. */
  const accepted = React.useRef(false);

  /**
   * Uses a folder that was read. Without tiptoi.ico the user is asked first,
   * also for a remembered one: another USB stick may have its drive letter now.
   */
  const adopt = (handle: FileSystemDirectoryHandle, { files: found, hasIco }: PenContent, isAccepted = false) => {
    if (!hasIco && !isAccepted) {
      // the folder used before must not receive a copy meant for this one
      setFiles([]);
      setDirHandle(null);
      setCandidate(handle);
      setPenState('unsure');
      return;
    }
    setFiles(found);
    setDirHandle(handle);
    setCandidate(null);
    setPenError(null);
    setPenState('connected');
    saveFolder({ handle, accepted: isAccepted }).catch(() => {});
  };

  const attempt = async (work: () => Promise<void>) => {
    touched.current = true;
    setPenError(null);
    setPending(true);
    try {
      await work();
    } catch (e) {
      const name = (e as DOMException)?.name;
      setPenError(
        name === 'AbortError'
          ? 'cancelled'
          : name === 'NotFoundError' || name === 'NotReadableError'
          ? 'lost'
          : 'failed'
      );
      console.error(e);
    } finally {
      setPending(false);
    }
  };

  const connect = () =>
    attempt(async () => {
      const handle = await getDirectoryHandle();
      // from here on nothing may be copied to the folder used before
      setFiles([]);
      setDirHandle(null);
      setCandidate(null);
      setPenState('none');
      adopt(handle, await readPen(handle));
    });

  const useAnyway = () =>
    attempt(async () => {
      adopt(candidate, await readPen(candidate), true);
    });

  const reconnect = () =>
    attempt(async () => {
      try {
        if ((await (candidate as any).requestPermission(ACCESS)) !== 'granted') {
          throw new DOMException('access not granted', 'AbortError');
        }
        adopt(candidate, await readPen(candidate), accepted.current);
      } catch (e) {
        // the remembered folder is of no use any more: back to the picker
        if ((e as DOMException)?.name !== 'AbortError') {
          setCandidate(null);
          setPenState('none');
          forgetFolder().catch(() => {});
        }
        throw e;
      }
    });

  React.useEffect(() => {
    (async () => {
      const stored = await loadFolder();
      if (!stored || touched.current) return;
      const { handle } = stored;
      const access = await (handle as any).queryPermission(ACCESS);
      const found = access === 'granted' ? await readPen(handle) : null;
      if (touched.current) return;
      if (found) return adopt(handle, found, stored.accepted);
      accepted.current = stored.accepted;
      setCandidate(handle);
      setPenState('remembered');
    })().catch(() => {
      // pen unplugged or no storage: start with the picker
    });
  }, []);

  React.useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);

  const reloadFiles = async () => {
    if (!dirHandle) return;
    try {
      setFiles((await readPen(dirHandle)).files);
    } catch {
      // an unreadable pen is not an empty pen
      setFiles([]);
      setDirHandle(null);
      setPenState('none');
      setPenError('lost');
    }
  };

  // back to a page the browser kept in memory: the pen may have changed since
  React.useEffect(() => {
    const again = (e: PageTransitionEvent) => e.persisted && !busy && reloadFiles();
    window.addEventListener('pageshow', again);
    return () => window.removeEventListener('pageshow', again);
  });

  const removeFile = async (name: string) => {
    const removed = await deleteFile(dirHandle, name).then(
      () => true,
      () => false
    );
    await reloadFiles();
    return removed;
  };

  return (
    <FilesContext.Provider
      value={{
        files,
        dirHandle,
        penState,
        penError,
        pending,
        connect,
        reconnect,
        useAnyway,
        reloadFiles,
        removeFile,
        busy,
        setBusy,
      }}
    >
      {children}
    </FilesContext.Provider>
  );
};

/** Everything about the connected pen. */
export const usePen = () => React.useContext(FilesContext);
