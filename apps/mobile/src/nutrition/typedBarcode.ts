// A barcode typed into Search Food, as it's printed under the bars ("8 11620 02412 9"). No food's
// name is a barcode, so Search Food looks it up the way Scan Barcode does instead of by name.
// The lengths food packaging uses: EAN-8 (and UPC-E written out), UPC-A, EAN-13 and GTIN-14.
const BARCODE_LENGTHS = new Set([8, 12, 13, 14]);

/** The barcode a search is (its digits, spaces and dashes taken out), or null when it's words. */
export function typedBarcode(query: string): string | null {
  const digits = query.replace(/[\s-]/g, '');
  return /^\d+$/.test(digits) && BARCODE_LENGTHS.has(digits.length) ? digits : null;
}
