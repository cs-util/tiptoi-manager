/** One audio file of a product, as listed in public/catalog/de_DE.json. */
export interface GameFile {
  fileName: string;
  id: string;
  url: string;
  version: string;
  size: number;
  /** Set when Ravensburger no longer offers the file (date of the refresh). */
  unavailableSince?: string;
}

export interface ProductImage {
  url: string;
  dimension?: string;
}

export interface Product {
  id: string;
  name: string;
  categories: Array<string>;
  ageFrom?: number;
  ageTo?: number;
  images: Array<ProductImage>;
  shopUrl?: string;
  gameFiles: Array<GameFile>;
}

export interface Catalog {
  modifiedAt?: string;
  checkedAt?: string;
  products: Array<Product>;
}

/** A file as the app sees it: on the pen or picked by the user. */
export interface NamedSize {
  name: string;
  size: number;
}
