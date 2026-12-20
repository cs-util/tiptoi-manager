import type { GameFile, NamedSize } from './types.ts';

export type InstallState = 'installed' | 'update' | 'incomplete' | 'missing' | 'unavailable';

/**
 * State of a product on the pen. Installed means every loadable file is there
 * with the size from the list. Files Ravensburger no longer offers are left out.
 * Names compare without case, as on the pen's FAT file system.
 */
export const installState = (gameFiles: Array<GameFile>, penFiles: Array<NamedSize>): InstallState => {
  const loadable = gameFiles.filter((f) => !f.unavailableSince);
  if (!loadable.length) return 'unavailable';
  const onPen = new Map(penFiles.map((f) => [f.name.toLowerCase(), f.size]));
  const sizes = loadable.map((f) => onPen.get(f.fileName.toLowerCase()));
  if (sizes.every((s) => s === undefined)) return 'missing';
  if (sizes.some((s) => s === undefined)) return 'incomplete';
  return sizes.every((s, i) => s === loadable[i].size) ? 'installed' : 'update';
};
