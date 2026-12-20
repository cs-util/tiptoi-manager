import React from 'react';

import {
  SavedFile,
  SavedFileInfo,
  del as delSaved,
  get as getSaved,
  list as listSaved,
  set as setSaved,
} from '@app/storage/gmeFilesDB.ts';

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
}

interface Context extends Files, Space {}

const StorageContext = React.createContext<Context>({
  totalSpace: 0,
  usedSpace: 0,
  persisted: false,
  persist: async () => {},
  savedFiles: [],
  getFile: async () => undefined,
  saveFile: async () => {},
  deleteFile: async () => {},
});

export const StorageContextProvider: React.FC<{
  children: React.ReactElement;
}> = ({ children }) => {
  const [persisted, setPersisted] = React.useState<boolean>(false);
  const [totalSpace, setTotalSpace] = React.useState<number>(0);
  const [usedSpace, setUsedSpace] = React.useState<number>(0);
  const [savedFiles, setSavedFiles] = React.useState<Array<SavedFileInfo>>([]);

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
      }}
    >
      {children}
    </StorageContext.Provider>
  );
};

export const useGmeFileStore = (): Files => {
  const { savedFiles, getFile, saveFile, deleteFile } = React.useContext(StorageContext);
  return { savedFiles, getFile, saveFile, deleteFile };
};

export const usePersistedSpace = (): Space => {
  const { usedSpace, totalSpace, persisted, persist } = React.useContext(StorageContext);
  return { usedSpace, totalSpace, persisted, persist };
};
