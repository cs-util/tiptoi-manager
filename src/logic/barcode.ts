/** GTIN-13 check digit: weights 1 and 3 in turn, the sum is a multiple of 10. */
const validCheckDigit = (digits: string): boolean =>
  [...digits].reduce((sum, d, i) => sum + Number(d) * (i % 2 ? 3 : 1), 0) % 10 === 0;

/**
 * Article number (five digits, the product id in the list) from the barcode on
 * a tiptoi product, or null. Books: ISBN 978-3-473-NNNNN-C. Boxes: EAN
 * 4005556NNNNNC. Single figures and some sets carry a number that is not in
 * the list, so a result still has to be looked up.
 */
export const articleFromBarcode = (code: string): string | null => {
  const digits = code.replace(/[\s-]/g, '');
  const article = digits.match(/^(?:9783473|4005556)(\d{5})\d$/)?.[1];
  return article && validCheckDigit(digits) ? article : null;
};
