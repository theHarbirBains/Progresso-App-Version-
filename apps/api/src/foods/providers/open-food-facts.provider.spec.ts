import { FoodProviderUnavailable } from '../food-provider.interface';
import {
  OpenFoodFactsProvider,
  pickMicronutrients,
  PRODUCT_READS_PER_MINUTE,
  SEARCHES_PER_MINUTE,
} from './open-food-facts.provider';

function mockFetchOnce(body: unknown, ok = true, status = 200) {
  (global.fetch as jest.Mock).mockResolvedValueOnce({
    ok,
    status,
    json: () => Promise.resolve(body),
  });
}

describe('OpenFoodFactsProvider', () => {
  let provider: OpenFoodFactsProvider;

  beforeEach(() => {
    provider = new OpenFoodFactsProvider();
    global.fetch = jest.fn();
  });

  describe('searchFoods', () => {
    it('normalizes a real branded product using its own per-serving nutrient data', async () => {
      mockFetchOnce({
        count: 1,
        products: [
          {
            code: '0066721016123',
            product_name: 'Oreo Original',
            brands: 'Oreo,Mondelez International',
            serving_quantity: '34',
            serving_size: '3 cookies (34 g)',
            nutriments: {
              'energy-kcal_serving': 160,
              'energy-kcal_100g': 471,
              proteins_serving: 1.6,
              proteins_100g: 4.7,
              carbohydrates_serving: 25,
              carbohydrates_100g: 74,
              fat_serving: 7,
              fat_100g: 20.5,
            },
          },
        ],
      });

      const result = await provider.searchFoods('oreo', 0, 20);

      expect(result.foods).toEqual([
        {
          provider: 'open_food_facts',
          providerFoodId: '0066721016123',
          barcode: '0066721016123',
          name: 'Oreo Original',
          brand: 'Oreo',
          imageUrl: null,
          servingSize: 34,
          servingUnit: 'g',
          servingLabel: '3 cookies (34 g)',
          calories: 160,
          proteinG: 1.6,
          carbsG: 25,
          fatG: 7,
          // None of its micronutrients are in this record: none, rather than zeros.
          micronutrients: null,
        },
      ]);
    });

    it("keeps OFF's wording of the serving only alongside the structured serving it describes", async () => {
      mockFetchOnce({
        count: 1,
        products: [
          {
            code: '1234567890123',
            product_name: 'Instant Noodles',
            // No serving_quantity: the serving becomes 100 g, which "1 package" isn't.
            serving_size: '1 package (85 g)',
            nutriments: { 'energy-kcal_100g': 450 },
          },
        ],
      });

      const result = await provider.searchFoods('noodles', 0, 20);

      expect(result.foods[0]!.servingSize).toBe(100);
      expect(result.foods[0]!.servingLabel).toBeNull();
    });

    it("captures the product's image_front_url when Open Food Facts provides one", async () => {
      mockFetchOnce({
        count: 1,
        products: [
          {
            code: '0066721016123',
            product_name: 'Oreo Original',
            image_front_url: 'https://images.openfoodfacts.org/oreo-front.jpg',
            nutriments: { 'energy-kcal_100g': 471 },
          },
        ],
      });

      const result = await provider.searchFoods('oreo', 0, 20);

      expect(result.foods[0]!.imageUrl).toBe('https://images.openfoodfacts.org/oreo-front.jpg');
    });

    it('uses null imageUrl (never a placeholder) when the product has no photo', async () => {
      mockFetchOnce({
        count: 1,
        products: [
          { code: '555', product_name: 'No Photo', nutriments: { 'energy-kcal_100g': 100 } },
        ],
      });

      const result = await provider.searchFoods('x', 0, 20);

      expect(result.foods[0]!.imageUrl).toBeNull();
    });

    it('falls back to a 100g basis (not a fabricated serving) when the product has no serving_quantity', async () => {
      mockFetchOnce({
        count: 1,
        products: [
          {
            code: '1234567890123',
            product_name: 'Generic Branded Rice',
            brands: 'SomeBrand',
            nutriments: {
              'energy-kcal_100g': 130,
              proteins_100g: 2.7,
              carbohydrates_100g: 28,
              fat_100g: 0.3,
            },
          },
        ],
      });

      const result = await provider.searchFoods('rice', 0, 20);

      expect(result.foods[0]!.servingSize).toBe(100);
      expect(result.foods[0]!.servingUnit).toBe('g');
      expect(result.foods[0]!.calories).toBe(130);
    });

    it('keeps a drink in millilitres, as Open Food Facts measures its serving', async () => {
      mockFetchOnce({
        count: 1,
        products: [
          {
            code: '5449000000996',
            product_name: 'Cola',
            serving_size: '330 ml',
            serving_quantity: 330,
            serving_quantity_unit: 'mL',
            nutriments: {
              'energy-kcal_serving': 139,
              proteins_serving: 0,
              carbohydrates_serving: 35,
              fat_serving: 0,
            },
          },
        ],
      });

      const result = await provider.searchFoods('cola', 0, 20);

      expect(result.foods[0]).toMatchObject({ servingSize: 330, servingUnit: 'ml', calories: 139 });
    });

    it('scales missing per-serving fields from the 100g figure using the real serving_quantity, rather than inventing a value', async () => {
      mockFetchOnce({
        count: 1,
        products: [
          {
            code: '9999999999999',
            product_name: 'Test Product',
            serving_quantity: '50',
            nutriments: {
              // No _serving fields at all -- only _100g.
              'energy-kcal_100g': 200,
              proteins_100g: 10,
              carbohydrates_100g: 20,
              fat_100g: 5,
            },
          },
        ],
      });

      const result = await provider.searchFoods('test', 0, 20);

      // 50g is half of 100g, so every value should be halved.
      expect(result.foods[0]!).toMatchObject({
        servingSize: 50,
        calories: 100,
        proteinG: 5,
        carbsG: 10,
        fatG: 2.5,
      });
    });

    it('drops a product with no name (unusable as a search result)', async () => {
      mockFetchOnce({
        count: 1,
        products: [{ code: '111', nutriments: { 'energy-kcal_100g': 100 } }],
      });

      const result = await provider.searchFoods('x', 0, 20);

      expect(result.foods).toEqual([]);
    });

    it('drops a product with no barcode/id', async () => {
      mockFetchOnce({
        count: 1,
        products: [{ product_name: 'No Barcode', nutriments: { 'energy-kcal_100g': 100 } }],
      });

      const result = await provider.searchFoods('x', 0, 20);

      expect(result.foods).toEqual([]);
    });

    it('drops a product with no calorie figure at all, rather than fabricating one', async () => {
      mockFetchOnce({
        count: 1,
        products: [
          {
            code: '222',
            product_name: 'No Calories Known',
            nutriments: { proteins_100g: 5 },
          },
        ],
      });

      const result = await provider.searchFoods('x', 0, 20);

      expect(result.foods).toEqual([]);
    });

    it('preserves individually missing macros as null rather than inventing 0', async () => {
      mockFetchOnce({
        count: 1,
        products: [
          {
            code: '333',
            product_name: 'Partial Data Product',
            nutriments: { 'energy-kcal_100g': 250 }, // no protein/carbs/fat at all
          },
        ],
      });

      const result = await provider.searchFoods('x', 0, 20);

      expect(result.foods[0]!).toMatchObject({
        calories: 250,
        proteinG: null,
        carbsG: null,
        fatG: null,
      });
    });

    it('uses null brand when the product has none', async () => {
      mockFetchOnce({
        count: 1,
        products: [
          { code: '444', product_name: 'No Brand', nutriments: { 'energy-kcal_100g': 100 } },
        ],
      });

      const result = await provider.searchFoods('x', 0, 20);

      expect(result.foods[0]!.brand).toBeNull();
    });

    it('returns an empty, non-throwing result for an empty search (no products found)', async () => {
      mockFetchOnce({ count: 0, products: [] });

      const result = await provider.searchFoods('zzzznotarealfood', 0, 20);

      expect(result).toEqual({ foods: [], hasMore: false });
    });

    it('reports hasMore based on the total count vs. the current page window', async () => {
      mockFetchOnce({ count: 45, products: [] });

      const result = await provider.searchFoods('x', 0, 20);

      expect(result.hasMore).toBe(true);
    });

    it("converts the 0-indexed page convention to OFF's 1-indexed paging", async () => {
      mockFetchOnce({ count: 0, products: [] });

      await provider.searchFoods('x', 2, 20);

      const requestedUrl = (global.fetch as jest.Mock).mock.calls[0][0] as URL;
      expect(requestedUrl.searchParams.get('page')).toBe('3');
    });

    it('degrades to an empty result (not a thrown error) when the provider request fails on both the initial attempt and the retry', async () => {
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({ ok: false, status: 503 })
        .mockResolvedValueOnce({ ok: false, status: 503 });

      const result = await provider.searchFoods('x', 0, 20);

      expect(result).toEqual({ foods: [], hasMore: false });
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('retries once on a 5xx and succeeds if the retry does -- verified against real, intermittent 503s from the live API while building this integration', async () => {
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({ ok: false, status: 503 })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              count: 1,
              products: [
                {
                  code: '1',
                  product_name: 'Retried Product',
                  nutriments: { 'energy-kcal_100g': 100 },
                },
              ],
            }),
        });

      const result = await provider.searchFoods('x', 0, 20);

      expect(global.fetch).toHaveBeenCalledTimes(2);
      expect(result.foods).toHaveLength(1);
      expect(result.foods[0]!.name).toBe('Retried Product');
    });

    it('does not retry a non-5xx failure (e.g. a 404) -- only likely-transient server errors', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({ ok: false, status: 404 });

      const result = await provider.searchFoods('x', 0, 20);

      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ foods: [], hasMore: false });
    });

    it(`searches at most ${SEARCHES_PER_MINUTE} times a minute, under Open Food Facts' 10 -- past that, none`, async () => {
      (global.fetch as jest.Mock).mockImplementation(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ products: [], count: 0 }),
        }),
      );
      for (let i = 0; i < SEARCHES_PER_MINUTE; i++) await provider.searchFoods(`q${i}`, 0, 10);

      const result = await provider.searchFoods('one more', 0, 10);

      expect(result).toEqual({ foods: [], hasMore: false });
      expect(global.fetch).toHaveBeenCalledTimes(SEARCHES_PER_MINUTE);
    });

    it('degrades to an empty result when the network call itself throws', async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('network down'));

      const result = await provider.searchFoods('x', 0, 20);

      expect(result).toEqual({ foods: [], hasMore: false });
    });
  });

  describe('getFoodByBarcode', () => {
    it('returns the normalized product for a known barcode', async () => {
      mockFetchOnce({
        status: 1,
        product: {
          code: '0066721016123',
          product_name: 'Oreo Original',
          brands: 'Oreo',
          serving_quantity: '34',
          nutriments: { 'energy-kcal_serving': 160 },
        },
      });

      const result = await provider.getFoodByBarcode('0066721016123');

      expect(result).toMatchObject({ name: 'Oreo Original', barcode: '0066721016123' });
    });

    it('keeps a product whose entry gives its energy only in kilojoules, converted -- never dropped', async () => {
      mockFetchOnce({
        status: 1,
        product: {
          code: '0628915003201',
          product_name: 'Oat Bar',
          serving_quantity: '40',
          nutriments: { 'energy-kj_serving': 669.44, proteins_serving: 3 },
        },
      });

      const result = await provider.getFoodByBarcode('0628915003201');

      // 669.44 kJ / 4.184 = 160 kcal.
      expect(result).toMatchObject({ name: 'Oat Bar', calories: 160, proteinG: 3 });
    });

    it("reads Open Food Facts' plain energy field as kilojoules too", async () => {
      mockFetchOnce({
        status: 1,
        product: { code: '777', product_name: 'Juice', nutriments: { energy_100g: 209.2 } },
      });

      expect(await provider.getFoodByBarcode('777')).toMatchObject({ calories: 50 });
    });

    it('returns null when the barcode is not found (status 0)', async () => {
      mockFetchOnce({ status: 0 });

      const result = await provider.getFoodByBarcode('0000000000000');

      expect(result).toBeNull();
    });

    it('returns null for an unknown product answered with a 404', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: () => Promise.resolve({ status: 0, status_verbose: 'product not found' }),
      });

      expect(await provider.getFoodByBarcode('0628504157391')).toBeNull();
    });

    it('says it could not ask -- never "not found" -- when the request fails, after the retry', async () => {
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce({ ok: false, status: 500 })
        .mockResolvedValueOnce({ ok: false, status: 500 });

      await expect(provider.getFoodByBarcode('123')).rejects.toBeInstanceOf(
        FoodProviderUnavailable,
      );
    });

    it('says it could not ask when the answer is a page, not its JSON', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.reject(new SyntaxError('Unexpected token <')),
      });

      await expect(provider.getFoodByBarcode('123')).rejects.toBeInstanceOf(
        FoodProviderUnavailable,
      );
    });

    it('leaves Open Food Facts alone for as long as a refusal (429) asks', async () => {
      jest.useFakeTimers();
      try {
        (global.fetch as jest.Mock).mockResolvedValueOnce({
          ok: false,
          status: 429,
          headers: { get: (name: string) => (name === 'retry-after' ? '60' : null) },
        });
        await expect(provider.getFoodByBarcode('123')).rejects.toBeInstanceOf(
          FoodProviderUnavailable,
        );

        // Not asked again within the minute it asked for.
        await expect(provider.getFoodByBarcode('123')).rejects.toBeInstanceOf(
          FoodProviderUnavailable,
        );
        expect(global.fetch).toHaveBeenCalledTimes(1);

        jest.advanceTimersByTime(60_000);
        mockFetchOnce({ status: 0 });
        expect(await provider.getFoodByBarcode('123')).toBeNull();
        expect(global.fetch).toHaveBeenCalledTimes(2);
      } finally {
        jest.useRealTimers();
      }
    });

    it(`asks at most ${PRODUCT_READS_PER_MINUTE} times a minute, under Open Food Facts' 15`, async () => {
      (global.fetch as jest.Mock).mockImplementation(() =>
        Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ status: 0 }) }),
      );
      for (let i = 0; i < PRODUCT_READS_PER_MINUTE; i++) {
        expect(await provider.getFoodByBarcode(`${i}`)).toBeNull();
      }

      await expect(provider.getFoodByBarcode('one-more')).rejects.toBeInstanceOf(
        FoodProviderUnavailable,
      );
      expect(global.fetch).toHaveBeenCalledTimes(PRODUCT_READS_PER_MINUTE);
    });
  });

  describe('getFood', () => {
    it('resolves by provider food id, which is the barcode for this provider', async () => {
      mockFetchOnce({
        status: 1,
        product: { code: '555', product_name: 'By Id', nutriments: { 'energy-kcal_100g': 100 } },
      });

      const result = await provider.getFood('555');

      expect(result).toMatchObject({ providerFoodId: '555' });
    });
  });
});

// From a real product (Multi-Grain Cheerios, 0065633132832, as Open Food Facts had it in November
// 2026): masses in grams, and several fields left at 0 that its label doesn't give.
describe('pickMicronutrients', () => {
  const cheerios = {
    iron_serving: 0.004,
    iron_100g: 0.0133333333333333,
    sodium_serving: 0.16,
    fiber_serving: 0.9,
    'saturated-fat_serving': 0.3,
    calcium_serving: 0.1,
    zinc_serving: 0.0005,
    'vitamin-b6_serving': 0.0002,
    'vitamin-c_serving': 0,
    copper_serving: 0,
    manganese_serving: 0,
    'vitamin-a_serving': 1e-5,
  };

  it("gives each one in the nutrient's own unit, for the serving", () => {
    expect(pickMicronutrients(cheerios, true, 30)).toEqual({
      iron: 4,
      sodium: 160,
      fibre: 0.9,
      saturated_fat: 0.3,
      calcium: 100,
      zinc: 0.5,
      vitamin_b6: 0.2,
    });
  });

  it("reads a 0 as unknown unless it's something a label must declare", () => {
    const amounts = pickMicronutrients({ ...cheerios, 'trans-fat_serving': 0 }, true, 30);
    expect(amounts).toMatchObject({ trans_fat: 0 });
    for (const unknown of ['vitamin_c', 'copper', 'manganese']) {
      expect(amounts).not.toHaveProperty(unknown);
    }
  });

  it("never reads vitamin A (a label's unit for it can't be trusted)", () => {
    expect(pickMicronutrients(cheerios, true, 30)).not.toHaveProperty('vitamin_a');
  });

  it('scales the per-100 g figure to the serving when there is no per-serving one', () => {
    expect(pickMicronutrients({ iron_100g: 0.0133333333333333 }, true, 30)).toEqual({ iron: 4 });
    // With no serving, the food is 100 g: its per-100 g figure as it is.
    expect(pickMicronutrients({ potassium_100g: 0.25 }, false, 100)).toEqual({ potassium: 250 });
  });

  it('is null with nothing to read', () => {
    expect(pickMicronutrients(undefined, true, 30)).toBeNull();
    expect(pickMicronutrients({ 'vitamin-c_serving': 0, iron_serving: -1 }, true, 30)).toBeNull();
  });
});
