import { DBSchema, openDB } from 'idb';

import { IDB_NAME, IDB_STORE_BLOBS, IDB_STORE_LEGACY } from './constants.ts';
import { SavedFile } from './gmeFilesDB.ts';

interface TipToiDB extends DBSchema {
  [IDB_STORE_BLOBS]: {
    key: string;
    value: SavedFile;
  };
}

export const dbPromise = openDB<TipToiDB>(IDB_NAME, 2, {
  upgrade(db) {
    const names = db.objectStoreNames as unknown as DOMStringList;
    if (names.contains(IDB_STORE_LEGACY)) {
      db.deleteObjectStore(IDB_STORE_LEGACY as any);
    }
    if (!names.contains(IDB_STORE_BLOBS)) {
      db.createObjectStore(IDB_STORE_BLOBS);
    }
  },
});
