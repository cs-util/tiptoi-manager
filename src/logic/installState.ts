import type { GameFile, NamedSize } from './types.ts';

export type InstallState = 'installed' | 'update' | 'incomplete' | 'missing' | 'unavailable';

/** A file kept in the browser ("My Tiptois"), without its bytes. */
export interface SavedInfo {
  fileName: string;
  size: number;
  version: string;
}

/**
 * A size the user accepted ("use it anyway") although the list named another.
 * It holds as long as the list still says listSize and listVersion.
 */
export interface ConfirmedSize {
  listSize: number;
  listVersion: string;
  size: number;
  /** Version of the copy that was written; an older one than the list does not count. */
  sourceVersion?: string;
}

/** Confirmed sizes by file name in lower case. */
export type ConfirmedSizes = Record<string, ConfirmedSize>;

/**
 * Remembers that `size` is right for `file` while the list stays the same.
 * `sourceVersion` is the version of the written copy (a fresh download has
 * the list's version, a kept copy its own).
 */
export const recordConfirmed = (
  confirmed: ConfirmedSizes,
  file: GameFile,
  size: number,
  sourceVersion: string = file.version
): ConfirmedSizes => ({
  ...confirmed,
  [file.fileName.toLowerCase()]: { listSize: file.size, listVersion: file.version, size, sourceVersion },
});

/** Sizes that count as right for `file`: the list's and a confirmed one. */
const acceptedSizes = (file: GameFile, confirmed: ConfirmedSizes): Array<number> => {
  const c = confirmed[file.fileName.toLowerCase()];
  const current = c && c.listSize === file.size && c.listVersion === file.version;
  const fromOlder = c?.sourceVersion !== undefined && c.sourceVersion < file.version;
  return current && !fromOlder ? [file.size, c.size] : [file.size];
};

export interface FilePlan {
  file: GameFile;
  /** The name on the pen (FAT keeps the case it was written with), or null. */
  penName: string | null;
  /** On the pen with a size that counts as right. */
  onPen: boolean;
  /** Ravensburger still offers it and the list has an address. */
  downloadable: boolean;
  /** Copy in the browser: same version and accepted size, or another one. */
  saved: 'current' | 'older' | null;
}

export interface InstallPlan {
  files: Array<FilePlan>;
  /** Files that can be installed: downloadable or kept in the browser. */
  relevant: Array<FilePlan>;
  /** Relevant files not yet right on the pen. */
  needed: Array<FilePlan>;
  state: InstallState;
}

/**
 * What the install dialog and the product tiles show. A file counts if it can
 * be downloaded or is kept in the browser; files that are neither are left
 * out. Installed means every such file is on the pen with an accepted size.
 * Names compare without case, as on the pen's FAT file system.
 */
export const planInstall = (
  gameFiles: Array<GameFile>,
  penFiles: Array<NamedSize>,
  saved: Array<SavedInfo> = [],
  confirmed: ConfirmedSizes = {}
): InstallPlan => {
  const onPen = new Map(penFiles.map((f) => [f.name.toLowerCase(), f]));
  const kept = new Map(saved.map((f) => [f.fileName.toLowerCase(), f]));
  const files = gameFiles.map((file): FilePlan => {
    const sizes = acceptedSizes(file, confirmed);
    const pen = onPen.get(file.fileName.toLowerCase());
    const copy = kept.get(file.fileName.toLowerCase());
    return {
      file,
      penName: pen?.name ?? null,
      onPen: Boolean(pen) && sizes.includes(pen.size),
      downloadable: !file.unavailableSince && Boolean(file.url),
      saved: !copy ? null : copy.version === file.version && sizes.includes(copy.size) ? 'current' : 'older',
    };
  });
  const relevant = files.filter((f) => f.downloadable || f.saved);
  const needed = relevant.filter((f) => !f.onPen);
  let state: InstallState;
  if (!relevant.length) state = 'unavailable';
  else if (relevant.every((f) => !f.penName)) state = 'missing';
  else if (relevant.some((f) => !f.penName)) state = 'incomplete';
  else state = needed.length ? 'update' : 'installed';
  return { files, relevant, needed, state };
};

/** State of a product on the pen; see planInstall. */
export const installState = (
  gameFiles: Array<GameFile>,
  penFiles: Array<NamedSize>,
  saved: Array<SavedInfo> = [],
  confirmed: ConfirmedSizes = {}
): InstallState => planInstall(gameFiles, penFiles, saved, confirmed).state;

/**
 * Generation counter: start(key) returns a check that stays true only until
 * the next start for the same key, so a late result can be dropped.
 */
export const createLatest = () => {
  const generations = new Map<string, number>();
  return {
    start(key: string): () => boolean {
      const generation = (generations.get(key) ?? 0) + 1;
      generations.set(key, generation);
      return () => generations.get(key) === generation;
    },
  };
};
