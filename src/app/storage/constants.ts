export const IDB_NAME = 'tiptoi-manager';
/** Until version 1: one base64 entry per product. Removed in version 2. */
export const IDB_STORE_LEGACY = 'gme-files';
/** Since version 2: one entry per file name, the file kept as a Blob. */
export const IDB_STORE_BLOBS = 'gme-blobs';
/** localStorage keys carry a prefix: other pages on github.io share the origin. */
export const LS_CATALOG = 'tiptoi-manager:catalog-de_DE';
export const LS_OPEN_PRODUCT = 'tiptoi-manager:open-product';
/** Sizes the user accepted although the list named another (installState.ts). */
export const LS_CONFIRMED_SIZES = 'tiptoi-manager:confirmed-sizes';
/** Files whose download link was tapped, by name: the list's version. */
export const LS_TAPPED = 'tiptoi-manager:tapped-downloads';
/** Chosen product ids of a view; the view's name follows. */
export const LS_SELECTION = 'tiptoi-manager:selection-';
