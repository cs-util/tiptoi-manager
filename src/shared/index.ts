/** Everything a view needs. Views only display; what they do lives here and in src/logic. */
export { mountView } from './mountView.tsx';
export { useInstall, type Install, type InstallFile, type InstallPhase, type FileStatus } from './useInstall.ts';
export { useSelection } from './useSelection.ts';
export { useBookSearch } from './useBookSearch.ts';
export { useBooksOnPen } from './useBooksOnPen.ts';
export { useScanner, type ScanResult, type ScannerState } from './useScanner.ts';
export { usePen, type PenError, type PenFile, type PenState } from '../app/FilesContext.tsx';
export { STATE as CATALOG_STATE, useCatalog } from '../app/catalog/CatalogContext.tsx';
export { useInstallPlan } from '../app/Install/useInstallPlan.ts';
export type { GameFile, Product } from '../logic/types.ts';
export { formatBytes } from '../utils/functions.ts';
export { default as cn } from '../utils/classnames.ts';
export { default as useOnline } from '../utils/useOnline.ts';
/** "Über diese Seite": credits, licence, source; belongs at the end of a view's start screen. */
export { default as AboutPage } from '../app/HeaderNav.tsx';
