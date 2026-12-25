import React from 'react';

import { LS_CONFIRMED_SIZES } from '@app/storage/constants.ts';
import {
  SavedFile,
  SavedFileInfo,
  del as delSaved,
  get as getSaved,
  list as listSaved,
  set as setSaved,
} from '@app/storage/gmeFilesDB.ts';

import { ConfirmedSizes, recordConfirmed } from '../../logic/installState.ts';
import { GameFile } from '../../logic/types.ts';

interface Space {
  totalSpace: number;
  usedSpace: number;
  persisted: boolean;
  persist: () => Promise<void>;
}

interface Files {
  savedFiles: Array<SavedFileInfo>;
  getFile: (fileName: string) => Promise<SavedFile | undefined>;
  /** Rejects if the browser storage is full; callers treat that as non-fatal. */
  saveFile: (file: SavedFile) => Promise<void>;
  deleteFile: (fileName: string) => Promise<void>;
  /** Sizes accepted with "use it anyway"; kept in localStorage. */
  confirmedSizes: ConfirmedSizes;
  confirmSize: (file: GameFile, size: number, sourceVersion?: string) => void;
}

interface Context extends Files, Space {}

const readConfirmed = (): ConfirmedSizes => {
  try {
    return JSON.parse(window.localStorage.getItem(LS_CONFIRMED_SIZES) || '{}') || {};
  } catch {
    return {};
  }
};

const StorageContext = React.createContext<Context>({
  totalSpace: 0,
  usedSpace: 0,
  persisted: false,
  persist: async () => {},
  savedFiles: [],
  getFile: async () => undefined,
  saveFile: async () => {},
  deleteFile: async () => {},
  confirmedSizes: {},
  confirmSize: () => {},
});

export const StorageContextProvider: React.FC<{
  children: React.ReactElement;
}> = ({ children }) => {
  const [persisted, setPersisted] = React.useState<boolean>(false);
  const [totalSpace, setTotalSpace] = React.useState<number>(0);
  const [usedSpace, setUsedSpace] = React.useState<number>(0);
  const [savedFiles, setSavedFiles] = React.useState<Array<SavedFileInfo>>([]);
  const [confirmedSizes, setConfirmedSizes] = React.useState<ConfirmedSizes>(readConfirmed);

  const confirmSize = React.useCallback((file: GameFile, size: number, sourceVersion?: string) => {
    setConfirmedSizes((before) => {
      const next = recordConfirmed(before, file, size, sourceVersion);
      try {
        window.localStorage.setItem(LS_CONFIRMED_SIZES, JSON.stringify(next));
      } catch {
        // storage full: the confirmation holds until the page is closed
      }
      return next;
    });
  }, []);

  const checkSpace = async () => {
    const estimate = await navigator.storage?.estimate?.();
    if (estimate) {
      setTotalSpace(estimate.quota);
      setUsedSpace(estimate.usage);
    }
  };

  const reloadSaved = () =>
    listSaved()
      .then(setSavedFiles)
      .catch(() => setSavedFiles([]));

  React.useEffect(() => {
    checkSpace();
    reloadSaved();
    navigator.storage?.persisted?.().then(setPersisted);
    // back to a page the browser kept in memory: another view may have saved files
    const again = (e: PageTransitionEvent) => e.persisted && reloadSaved();
    window.addEventListener('pageshow', again);
    return () => window.removeEventListener('pageshow', again);
  }, []);

  const persist = async () => {
    await navigator.storage?.persist?.();
    setPersisted(Boolean(await navigator.storage?.persisted?.()));
  };

  const saveFile = async (file: SavedFile) => {
    !persisted && (await persist().catch(() => {}));
    try {
      await setSaved(file);
    } finally {
      await checkSpace();
      await reloadSaved();
    }
  };

  const deleteFile = async (fileName: string) => {
    await delSaved(fileName);
    await checkSpace();
    await reloadSaved();
  };

  return (
    <StorageContext.Provider
      value={{
        totalSpace,
        usedSpace,
        persisted,
        persist,
        savedFiles,
        getFile: getSaved,
        saveFile,
        deleteFile,
        confirmedSizes,
        confirmSize,
      }}
    >
      {children}
    </StorageContext.Provider>
  );
};

export const useGmeFileStore = (): Files => {
  const { savedFiles, getFile, saveFile, deleteFile, confirmedSizes, confirmSize } = React.useContext(StorageContext);
  return { savedFiles, getFile, saveFile, deleteFile, confirmedSizes, confirmSize };
};

export const usePersistedSpace = (): Space => {
  const { usedSpace, totalSpace, persisted, persist } = React.useContext(StorageContext);
  return { usedSpace, totalSpace, persisted, persist };
};
