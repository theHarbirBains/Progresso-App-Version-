import { barcodeForms, barcodeKey } from './barcodes';

describe('one barcode, written several ways', () => {
  it('has one key, whether 12, 13 or 14 digits', () => {
    expect(barcodeKey('811620024129')).toBe('811620024129');
    expect(barcodeKey('0811620024129')).toBe('811620024129');
    expect(barcodeKey('00811620024129')).toBe('811620024129');
  });

  it('is looked up as the pack prints it and as a phone reads it', () => {
    expect(barcodeForms('811620024129')).toEqual(
      expect.arrayContaining(['811620024129', '0811620024129', '00811620024129']),
    );
    expect(barcodeForms('0811620024129')).toEqual(
      expect.arrayContaining(['811620024129', '0811620024129']),
    );
    expect(barcodeForms('7622300331283')).toEqual(['7622300331283', '07622300331283']);
  });

  it('keeps a code with no digits as it is, and nothing for nothing', () => {
    expect(barcodeForms('abc')).toEqual(['abc']);
    expect(barcodeForms('  ')).toEqual([]);
  });
});
