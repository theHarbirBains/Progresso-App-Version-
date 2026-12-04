import { typedBarcode } from './typedBarcode';

describe('a barcode typed into Search Food', () => {
  it('is read as printed under the bars, spaces and dashes taken out', () => {
    expect(typedBarcode('8 11620 02412 9')).toBe('811620024129');
    expect(typedBarcode('0811620024129')).toBe('0811620024129');
    expect(typedBarcode(' 9002-4901 ')).toBe('90024901');
  });

  it('is never a name, or a number too short or long to be one', () => {
    expect(typedBarcode('chicken breast')).toBeNull();
    expect(typedBarcode('2% milk')).toBeNull();
    expect(typedBarcode('100')).toBeNull();
    expect(typedBarcode('1234567890')).toBeNull();
    expect(typedBarcode('123456789012345')).toBeNull();
  });
});
