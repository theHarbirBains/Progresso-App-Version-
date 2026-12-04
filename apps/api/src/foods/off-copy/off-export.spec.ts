import {
  columnsOf,
  copyRowFrom,
  foodFromCopyRow,
  servingUnitFrom,
  storableText,
} from './off-export';

const HEADER = [
  'code',
  'last_modified_t',
  'product_name',
  'brands',
  'countries_tags',
  'unique_scans_n',
  'serving_size',
  'serving_quantity',
  'image_url',
  'energy-kcal_100g',
  'energy-kj_100g',
  'fat_100g',
  'carbohydrates_100g',
  'proteins_100g',
  'calcium_100g',
].join('\t');
const columns = columnsOf(HEADER);

function line(values: Record<string, string>): string {
  return HEADER.split('\t')
    .map((name) => values[name] ?? '')
    .join('\t');
}

// fairlife Core Power, as Open Food Facts had it in December 2026 (its figures per 100 g).
const corePower = {
  code: '0811620024129',
  last_modified_t: '1764806400',
  product_name: 'Core power',
  brands: 'fairlife',
  countries_tags: 'en:canada',
  serving_size: '1 serving (414 g)',
  serving_quantity: '414',
  image_url:
    'https://images.openfoodfacts.org/images/products/081/162/002/4129/front_en.97.400.jpg',
  'energy-kcal_100g': '56',
  fat_100g: '0.85',
  carbohydrates_100g: '2.17',
  proteins_100g: '10.14',
  calcium_100g: '0.21739',
};

describe("Open Food Facts' export, read into the copy", () => {
  it('copies a product as a live lookup gives it: its serving, figures for it, photo and minerals', () => {
    const row = copyRowFrom(line(corePower), columns, '2026-12-04');

    expect(row).toMatchObject({
      barcode: '0811620024129',
      barcode_key: '811620024129',
      name: 'Core power',
      brand: 'fairlife',
      serving_size: 414,
      serving_unit: 'g',
      serving_label: '1 serving (414 g)',
      calories: 231.84,
      protein_g: 41.98,
      carbs_g: 8.98,
      fat_g: 3.52,
      export_date: '2026-12-04',
      last_modified: '2025-12-04T00:00:00.000Z',
    });
    expect(row).toHaveProperty('micronutrients.calcium');
  });

  it('keeps only text Postgres can store: no NUL, controls or half surrogate pairs', () => {
    const nul = String.fromCharCode(0);
    const bell = String.fromCharCode(7);
    const halfPair = String.fromCharCode(0xd83d);
    expect(storableText(`Core${nul} power${bell}`)).toBe('Core power ');
    expect(storableText(`Caf${halfPair}é`)).toBe('Café');
    expect(storableText('Protein 💪')).toBe('Protein 💪');
    expect(
      copyRowFrom(line({ ...corePower, product_name: `Core${nul}power` }), columns, 'd'),
    ).toMatchObject({ name: 'Corepower' });
  });

  it('keeps a missing figure missing, never 0', () => {
    const row = copyRowFrom(line({ ...corePower, fat_100g: '' }), columns, '2026-12-04');
    expect(row).toMatchObject({ fat_g: null });
  });

  it("copies every product sold in Canada, and those sold in the US that someone's scanned", () => {
    const soldIn = (countries_tags: string, unique_scans_n = '') =>
      copyRowFrom(line({ ...corePower, countries_tags, unique_scans_n }), columns, 'd');
    expect(soldIn('en:canada')).toMatchObject({ barcode: '0811620024129' });
    expect(soldIn('en:france,en:united-states', '3')).toMatchObject({ barcode: '0811620024129' });
    expect(soldIn('en:united-states')).toBe('not_sold_here');
    expect(soldIn('en:united-states', '0')).toBe('not_sold_here');
    expect(soldIn('en:france,en:belgium', '40')).toBe('not_sold_here');
  });

  it('leaves out codes no scan reads, products with nothing usable, and impossible figures', () => {
    expect(copyRowFrom(line({ ...corePower, code: '2000000012345678' }), columns, 'd')).toBe(
      'not_a_barcode',
    );
    expect(copyRowFrom(line({ ...corePower, code: '12345' }), columns, 'd')).toBe('not_a_barcode');
    expect(copyRowFrom(line({ ...corePower, product_name: '' }), columns, 'd')).toBe('incomplete');
    expect(copyRowFrom(line({ ...corePower, 'energy-kcal_100g': '' }), columns, 'd')).toBe(
      'incomplete',
    );
    expect(copyRowFrom(line({ ...corePower, 'energy-kcal_100g': '5000000' }), columns, 'd')).toBe(
      'out_of_range',
    );
    expect(copyRowFrom('0811620024129\tCore power', columns, 'd')).toBe('malformed');
  });

  it("converts a product's kilojoules when it gives no kilocalories", () => {
    const row = copyRowFrom(
      line({ ...corePower, 'energy-kcal_100g': '', 'energy-kj_100g': '418.4' }),
      columns,
      'd',
    );
    expect(row).toMatchObject({ calories: 414 });
  });

  it("reads a drink's serving in millilitres where Open Food Facts worked it out from a volume", () => {
    expect(servingUnitFrom('1 bottle (414 ml)', 414)).toBe('ml');
    expect(servingUnitFrom('1 can (33 cl)', 330)).toBe('ml');
    expect(servingUnitFrom('1 serving (414 g)', 414)).toBe('g');
    expect(servingUnitFrom('250 ml (1 cup) 258 g', 258)).toBe('g');
    expect(servingUnitFrom('1 bar', null)).toBe('g');
  });

  it('hands a copied product on in exactly the shape a live lookup does', () => {
    expect(
      foodFromCopyRow({
        barcode: '0811620024129',
        name: 'Core power',
        brand: 'fairlife',
        image_url: null,
        serving_size: '414.00',
        serving_unit: 'g',
        serving_label: '1 serving (414 g)',
        calories: '231.84',
        protein_g: '41.98',
        carbs_g: null,
        fat_g: '3.52',
        micronutrients: null,
      }),
    ).toEqual({
      provider: 'open_food_facts',
      providerFoodId: '0811620024129',
      barcode: '0811620024129',
      name: 'Core power',
      brand: 'fairlife',
      imageUrl: null,
      servingSize: 414,
      servingUnit: 'g',
      servingLabel: '1 serving (414 g)',
      calories: 231.84,
      proteinG: 41.98,
      carbsG: null,
      fatG: 3.52,
      micronutrients: null,
    });
  });
});
