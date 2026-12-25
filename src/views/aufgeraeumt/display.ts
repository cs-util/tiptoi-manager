import type { Product } from '@shared';

/** Most names start with the brand; without it the list is easier to scan. */
export const shortName = (product: Product) => product.name.replace(/^tiptoi®\s+/i, '');

/** The last picture is the largest. */
export const coverUrl = (product: Product): string | undefined => product.images[product.images.length - 1]?.url;
