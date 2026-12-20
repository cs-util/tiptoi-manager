import { IDB_STORE_BLOBS } from './constants.ts';
import { dbPromise } from './db.ts';

/** A .gme file kept in the browser, keyed by its catalog file name. */
export interface SavedFile {
  fileName: string;
  blob: Blob;
  size: number;
  version: string;
  savedAt: string;
}

export type SavedFileInfo = Omit<SavedFile, 'blob'>;

export const get = async (fileName: string): Promise<SavedFile | undefined> =>
  (await dbPromise).get(IDB_STORE_BLOBS, fileName);

export const set = async (file: SavedFile) =>
  (await dbPromise).put(IDB_STORE_BLOBS, file, file.fileName);

export const del = async (fileName: string): Promise<void> =>
  (await dbPromise).delete(IDB_STORE_BLOBS, fileName);

/** Name, size and version of every saved file, without reading the blobs into memory. */
export const list = async (): Promise<Array<SavedFileInfo>> => {
  const db = await dbPromise;
  const out: Array<SavedFileInfo> = [];
  let cursor = await db.transaction(IDB_STORE_BLOBS).store.openCursor();
  while (cursor) {
    const { fileName, size, version, savedAt } = cursor.value;
    out.push({ fileName, size, version, savedAt });
    cursor = await cursor.continue();
  }
  return out;
};
