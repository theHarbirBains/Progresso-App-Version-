// One product's barcode is written several ways: a 12-digit UPC-A on the pack, the same code as a
// 13-digit EAN-13 with a leading 0 (how an iPhone reads it, and how Open Food Facts keeps it), or
// a 14-digit GTIN. Every lookup by barcode treats those as one code.

/** A barcode's digits without its leading zeros: UPC-A, EAN-13 and GTIN-14 forms of one code match. */
export function barcodeKey(code: string): string {
  return code.replace(/\D/g, '').replace(/^0+/, '');
}

/** The ways one barcode can be stored: as given, and zero-padded to 12, 13 and 14 digits. */
export function barcodeForms(code: string): string[] {
  const given = code.trim();
  const key = barcodeKey(given);
  if (!key) return given ? [given] : [];
  const padded = [12, 13, 14]
    .filter((length) => length >= key.length)
    .map((length) => key.padStart(length, '0'));
  return [...new Set([given, key, ...padded])];
}
