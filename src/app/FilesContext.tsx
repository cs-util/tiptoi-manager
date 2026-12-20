import React from 'react';

import { getDirectoryEntries } from '@utils/fileSystem';

/** A .gme file on the pen with its size. */
export interface PenFile {
  name: string;
  size: number;
  handle: FileSystemFileHandle;
}

interface ContextI {
  files: Array<PenFile>;
  setFiles: (files: Array<PenFile>) => void;
  dirHandle: FileSystemDirectoryHandle;
  setDirHandle: (handle: FileSystemDirectoryHandle) => void;
}

const FilesContext = React.createContext<ContextI>({
  files: [],
  setFiles: () => {},
  dirHandle: null,
  setDirHandle: () => {},
});

export const FilesContextProvider = ({ children }: { children?: any }) => {
  const [dirHandle, setDirHandle] = React.useState<FileSystemDirectoryHandle>(null);
  const [files, setFiles] = React.useState<Array<PenFile>>([]);
  return (
    <FilesContext.Provider value={{ files, setFiles, dirHandle, setDirHandle }}>
      {children}
    </FilesContext.Provider>
  );
};

const HIDDEN = ['stickerbogen_starterset.gme', 'schnellstart-anleitung.gme'];

export const usePenFiles = (): {
  files: Array<PenFile>;
  reloadFiles: () => Promise<void>;
} => {
  const { files, setFiles, dirHandle } = React.useContext(FilesContext);
  return {
    files,
    reloadFiles: async () => {
      if (!dirHandle) return;
      try {
        const entries = await getDirectoryEntries(dirHandle);
        const handles = entries.filter(
          (entry) =>
            entry.kind === 'file' &&
            entry.name.toLowerCase().endsWith('.gme') &&
            !HIDDEN.includes(entry.name.toLowerCase())
        ) as Array<FileSystemFileHandle>;
        const withSize = await Promise.all(
          handles.map(async (handle) => ({
            name: handle.name,
            size: await handle.getFile().then(
              (f) => f.size,
              () => -1
            ),
            handle,
          }))
        );
        setFiles(withSize.sort((a, b) => a.name.localeCompare(b.name)));
      } catch {
        setFiles([]);
      }
    },
  };
};

export const useDirHandle = (): [
  FileSystemDirectoryHandle,
  (handle: FileSystemDirectoryHandle) => void
] => {
  const { dirHandle, setDirHandle } = React.useContext(FilesContext);
  return [dirHandle, setDirHandle];
};
