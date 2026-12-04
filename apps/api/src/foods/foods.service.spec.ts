import { InternalServerErrorException, ServiceUnavailableException } from '@nestjs/common';
import type { SupabaseService } from '../supabase/supabase.service';
import {
  FoodProviderUnavailable,
  type FoodProvider,
  type NormalizedFood,
} from './food-provider.interface';
import {
  BARCODE_REFRESH_AFTER_DAYS,
  BARCODE_REFRESH_BUDGET_MS,
  BRANDED_SEARCH_BUDGET_MS,
  FOOD_DATABASE_UNREACHABLE,
  FoodsService,
} from './foods.service';
import type { UsdaBrandedProvider } from './providers/usda-branded.provider';
import type { AnthropicNutritionProvider } from './providers/anthropic-nutrition.provider';
import type { InterpretFoodResponse } from './interpretation';

interface Result {
  data: unknown;
  error: { message: string } | null;
}

// Same chainable-and-thenable mock builder pattern used on the mobile side
// (see foodQueries.test.ts) -- every method returns the same builder, and
// the builder itself is thenable so `await` at any point in the chain
// resolves to the configured result.
function createQueryBuilder(result: Result) {
  const calls: Record<string, unknown[][]> = {};
  const methods = [
    'select',
    'is',
    'eq',
    'in',
    'ilike',
    'or',
    'order',
    'limit',
    'upsert',
    'maybeSingle',
  ] as const;
  const builder: Record<string, unknown> = {};
  for (const m of methods) {
    calls[m] = [];
    builder[m] = jest.fn((...args: unknown[]) => {
      calls[m]!.push(args);
      if (m === 'maybeSingle') return Promise.resolve(result);
      return builder;
    });
  }
  builder.then = (resolve: (v: Result) => unknown, reject: (e: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return { builder, calls };
}

/** Queues a fresh builder per call to `.from()`, in order -- FoodsService issues several separate queries per search() (name/brand local searches, one upsert per cached external food). */
function mockSupabaseSequence(
  results: Result[],
  // Progresso's copy of Open Food Facts (off_products), read apart from the sequence: empty unless
  // a test gives it a product.
  offCopy: Result = { data: null, error: null },
) {
  const instances = results.map((r) => createQueryBuilder(r));
  const copy = createQueryBuilder(offCopy);
  const from = jest.fn();
  let i = 0;
  from.mockImplementation((table: string) => {
    if (table === 'off_products') return copy.builder;
    const next = instances[Math.min(i, instances.length - 1)];
    i += 1;
    return next!.builder;
  });
  const supabaseService = { getClient: () => ({ from }) } as unknown as SupabaseService;
  return { supabaseService, from, instances, copy };
}

function mockProvider(overrides: Partial<FoodProvider> = {}): FoodProvider {
  return {
    name: 'open_food_facts',
    searchFoods: jest.fn().mockResolvedValue({ foods: [], hasMore: false }),
    getFood: jest.fn().mockResolvedValue(null),
    getFoodByBarcode: jest.fn().mockResolvedValue(null),
    ...overrides,
  };
}

function mockNutritionProvider(): AnthropicNutritionProvider {
  return { estimate: jest.fn() } as unknown as AnthropicNutritionProvider;
}

const localFoodRow = {
  id: 'food-1',
  name: 'Chicken Breast (cooked)',
  brand: null,
  image_url: null,
  serving_size: '100.00',
  serving_unit: 'g',
  calories: '165.00',
  protein_g: '31.00',
  carbs_g: '0.00',
  fat_g: '3.60',
  provider: null,
  barcode: null,
};

const cachedExternalFoodRow = {
  id: 'food-2',
  name: 'Oreo Original',
  brand: 'Oreo',
  image_url: 'https://images.openfoodfacts.org/oreo-front.jpg',
  serving_size: '34.00',
  serving_unit: 'g',
  calories: '160.00',
  protein_g: '1.60',
  carbs_g: '25.00',
  fat_g: '7.00',
  provider: 'open_food_facts',
  barcode: '0066721016123',
  serving_label: '3 cookies (34 g)',
  // Selected only for upsertExternalFoods' own re-ordering of a batch
  // upsert's returned rows -- must match normalizedOreo.providerFoodId
  // below for these fixtures to represent the same food.
  provider_food_id: '0066721016123',
  // Read for the barcode lookup's refresh: cached recently, its micronutrients read.
  micronutrients: { sodium: 0.105, iron: 1.2 },
  updated_at: new Date().toISOString(),
};

const normalizedOreo: NormalizedFood = {
  provider: 'open_food_facts',
  providerFoodId: '0066721016123',
  barcode: '0066721016123',
  name: 'Oreo Original',
  brand: 'Oreo',
  imageUrl: 'https://images.openfoodfacts.org/oreo-front.jpg',
  servingSize: 34,
  servingUnit: 'g',
  servingLabel: '3 cookies (34 g)',
  calories: 160,
  proteinG: 1.6,
  carbsG: 25,
  fatG: 7,
};

/**
 * A database for Search Food's reads, answered by table and filter rather than by call order --
 * the search reads its sources at the same time. `foods` reads answer `byName` (a name filter)
 * or `byBrand` (a brand filter); each upsert into `foods` takes the next of `upserts`. A read of
 * USDA descriptions page by page (the search vocabulary) answers `vocabulary`.
 */
function mockSearchDatabase(tables: {
  byName?: Result;
  byBrand?: Result;
  reference?: Result | ((filters: unknown[][]) => Result);
  measures?: Result;
  upserts?: Result[];
  vocabulary?: Result;
}) {
  const empty: Result = { data: [], error: null };
  const upserts = [...(tables.upserts ?? [])];
  const builders: { table: string; calls: Record<string, unknown[][]> }[] = [];
  const from = jest.fn((table: string) => {
    const calls: Record<string, unknown[][]> = {};
    const builder: Record<string, unknown> = {};
    const answer = (): Result => {
      if (calls.range) return tables.vocabulary ?? empty;
      if (table === 'usda_food_reference') {
        const reference = tables.reference ?? empty;
        return typeof reference === 'function' ? reference(calls.ilike ?? []) : reference;
      }
      if (table === 'usda_food_measure') return tables.measures ?? empty;
      if (calls.upsert) return upserts.shift() ?? empty;
      const brandFilter = (calls.ilike ?? []).some((args) => args[0] === 'brand');
      return (brandFilter ? tables.byBrand : tables.byName) ?? empty;
    };
    for (const m of [
      'select',
      'is',
      'eq',
      'ilike',
      'or',
      'in',
      'order',
      'limit',
      'upsert',
      'range',
    ]) {
      builder[m] = jest.fn((...args: unknown[]) => {
        (calls[m] ??= []).push(args);
        return builder;
      });
    }
    builder.maybeSingle = jest.fn(() => {
      const result = answer();
      const rows = result.data;
      return Promise.resolve({
        data: Array.isArray(rows) ? (rows[0] ?? null) : rows,
        error: result.error,
      });
    });
    builder.then = (resolve: (v: Result) => unknown, reject: (e: unknown) => unknown) =>
      Promise.resolve(answer()).then(resolve, reject);
    builders.push({ table, calls });
    return builder;
  });
  const supabaseService = { getClient: () => ({ from }) } as unknown as SupabaseService;
  const upsertCalls = () =>
    builders.filter((b) => b.table === 'foods' && b.calls.upsert).map((b) => b.calls.upsert![0]!);
  return { supabaseService, from, builders, upsertCalls };
}

const onionsRaw = {
  fdc_id: 170000,
  description: 'Onions, raw',
  data_type: 'SR Legacy',
  gtin_upc: null,
  calories_per_100g: '40.00',
  protein_g_per_100g: '1.10',
  carbs_g_per_100g: '9.34',
  fat_g_per_100g: '0.10',
  micronutrients_per_100g: { vitamin_c: 7.4, potassium: 146, sodium: 4 },
  data_version: 'SR Legacy 2018-04',
};

const onionChips = {
  ...onionsRaw,
  fdc_id: 167963,
  description: 'Snacks, potato chips, sour-cream-and-onion-flavor',
  calories_per_100g: '531.00',
  micronutrients_per_100g: null,
};

const onionMeasures = [
  { fdc_id: 170000, unit: 'cup, chopped', amount: '1.000', grams: '160.00' },
  { fdc_id: 170000, unit: 'medium (2-1/2" dia)', amount: '1.000', grams: '110.00' },
];

/** The catalog row an upserted reference food comes back as. */
function cachedReference(food: { fdc_id: number; description: string }, id: string) {
  return {
    id,
    name: food.description,
    brand: null,
    image_url: null,
    serving_size: '100.00',
    serving_unit: 'g',
    serving_label: '',
    calories: '40.00',
    protein_g: '1.10',
    carbs_g: '9.34',
    fat_g: '0.10',
    provider: 'usda_fdc',
    barcode: null,
    provider_food_id: String(food.fdc_id),
  };
}

const brandedOnionRings = {
  ...cachedExternalFoodRow,
  id: 'food-rings',
  name: 'Onion rings',
  brand: 'Cavendish Farms',
  barcode: '0000000000001',
  provider_food_id: '0000000000001',
};

describe('FoodsService.search', () => {
  it('returns an empty result for a blank query without touching the database or the provider', async () => {
    const { supabaseService, from } = mockSearchDatabase({});
    const provider = mockProvider();
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const result = await service.search('   ', 0, 20);

    expect(result).toEqual({ foods: [], hasMore: false });
    expect(from).not.toHaveBeenCalled();
    expect(provider.searchFoods).not.toHaveBeenCalled();
  });

  it('finds the plain whole food first: USDA "Onions, raw" before products that only mention onion', async () => {
    const { supabaseService, upsertCalls } = mockSearchDatabase({
      byName: { data: [brandedOnionRings], error: null },
      reference: { data: [onionChips, onionsRaw], error: null },
      measures: { data: onionMeasures, error: null },
      upserts: [
        {
          data: [
            cachedReference(onionsRaw, 'food-onion'),
            cachedReference(onionChips, 'food-chips'),
          ],
          error: null,
        },
      ],
    });
    const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

    const result = await service.search('onions', 0, 20);

    expect(result.foods.map((food) => food.name)).toEqual([
      'Onions, raw',
      'Onion rings',
      'Snacks, potato chips, sour-cream-and-onion-flavor',
    ]);
    expect(result.foods[0]).toMatchObject({ id: 'food-onion', provider: 'usda_fdc' });
    // Cached once each, on USDA's id, per 100 g, verified, with USDA's citation.
    const [rows, options] = upsertCalls()[0]! as [Record<string, unknown>[], unknown];
    expect(options).toEqual({ onConflict: 'provider,provider_food_id' });
    expect(rows.map((row) => row.provider_food_id)).toEqual(['170000', '167963']);
    expect(rows[0]).toMatchObject({
      name: 'Onions, raw',
      brand: null,
      serving_size: 100,
      serving_unit: 'g',
      serving_label: '100 g · 1 medium ≈ 110 g',
      calories: 40,
      provider: 'usda_fdc',
      created_by: null,
      nutrition_confidence: 'verified',
      nutrition_source_kind: 'usda_fdc',
      nutrition_source_id: '170000',
      nutrition_licence: 'public_domain',
    });
    expect(String(rows[0]!.nutrition_attribution)).toContain('FoodData Central');
    // Its micronutrients come with it, per 100 g (its serving); one with none has none.
    expect(rows[0]!.micronutrients).toEqual({ vitamin_c: 7.4, potassium: 146, sodium: 4 });
    expect(rows[1]!.micronutrients).toBeNull();
    // USDA lists no measure for the chips: the serving is 100 g, with no wording.
    expect(rows[1]!.serving_label).toBe('');
  });

  it('matches every word as a stem, singular and plural alike, with spelling variants', async () => {
    const { supabaseService, builders } = mockSearchDatabase({});
    const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

    await service.search('Greek yoghurt berries', 0, 20, { branded: false });

    const catalog = builders.find(
      (b) => b.table === 'foods' && b.calls.ilike?.some((args) => args[0] === 'name'),
    )!;
    expect(catalog.calls.ilike).toEqual([
      ['name', '%greek%'],
      ['name', '%berr%'],
    ]);
    expect(catalog.calls.or).toEqual([
      ['name.ilike.%yogurt%,name.ilike.%yoghurt%,name.ilike.%yogourt%'],
    ]);
    const reference = builders.find((b) => b.table === 'usda_food_reference')!;
    expect(reference.calls.in).toEqual([['data_type', ['Foundation', 'SR Legacy']]]);
  });

  it('never caches a reference food that is already in the catalog, and shows it once', async () => {
    const { supabaseService, upsertCalls } = mockSearchDatabase({
      byName: { data: [cachedReference(onionsRaw, 'food-onion')], error: null },
      reference: { data: [onionsRaw], error: null },
    });
    const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

    const result = await service.search('onion', 0, 20, { branded: false });

    expect(result.foods.map((food) => food.id)).toEqual(['food-onion']);
    expect(upsertCalls()).toEqual([]);
  });

  it("puts Progresso's own built-in food first when it matches", async () => {
    const roasted = {
      ...onionsRaw,
      fdc_id: 1,
      description: 'Chicken, broilers or fryers, breast, meat only, cooked, roasted',
    };
    const { supabaseService } = mockSearchDatabase({
      byName: { data: [localFoodRow], error: null },
      reference: { data: [roasted], error: null },
      upserts: [{ data: [cachedReference(roasted, 'food-usda-chicken')], error: null }],
    });
    const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

    const result = await service.search('chicken breast', 0, 20, { branded: false });

    expect(result.foods.map((food) => food.id)).toEqual(['food-1', 'food-usda-chicken']);
  });

  it('merges freshly-cached branded products, upserting them on (provider, provider_food_id)', async () => {
    const { supabaseService, upsertCalls } = mockSearchDatabase({
      upserts: [{ data: [cachedExternalFoodRow], error: null }],
    });
    const provider = mockProvider({
      searchFoods: jest.fn().mockResolvedValue({ foods: [normalizedOreo], hasMore: false }),
    });
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const result = await service.search('oreo', 0, 20);

    expect(result.foods.map((food) => food.id)).toEqual(['food-2']);
    expect(result.foods[0]).toMatchObject({
      name: 'Oreo Original',
      brand: 'Oreo',
      imageUrl: 'https://images.openfoodfacts.org/oreo-front.jpg',
      provider: 'open_food_facts',
      barcode: '0066721016123',
    });
    const [rows, options] = upsertCalls()[0]! as [Record<string, unknown>[], unknown];
    expect(options).toEqual({ onConflict: 'provider,provider_food_id' });
    // Where the figures came from goes with every product cached, as the provenance migration did.
    expect(rows[0]).toMatchObject({
      provider: 'open_food_facts',
      provider_food_id: '0066721016123',
      nutrition_confidence: 'verified',
      nutrition_source_kind: 'open_food_facts',
      nutrition_licence: 'odbl',
    });
  });

  it('keeps a branded product the provider found by more than its name, after the ones that name the query', async () => {
    const cola = {
      ...cachedExternalFoodRow,
      id: 'food-cola',
      name: 'Coca-Cola',
      brand: 'Coca-Cola',
      provider_food_id: 'cola',
    };
    const cokeZero = {
      ...cachedExternalFoodRow,
      id: 'food-coke',
      name: 'Coke Zero',
      brand: 'Coca-Cola',
      provider_food_id: 'coke',
    };
    const { supabaseService } = mockSearchDatabase({
      upserts: [{ data: [cola, cokeZero], error: null }],
    });
    const provider = mockProvider({
      searchFoods: jest.fn().mockResolvedValue({
        foods: [
          { ...normalizedOreo, providerFoodId: 'cola', name: 'Coca-Cola', brand: 'Coca-Cola' },
          { ...normalizedOreo, providerFoodId: 'coke', name: 'Coke Zero', brand: 'Coca-Cola' },
        ],
        hasMore: false,
      }),
    });
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const result = await service.search('coke', 0, 20);

    expect(result.foods.map((food) => food.id)).toEqual(['food-coke', 'food-cola']);
  });

  it('answers without branded products when the provider is slow, and still caches them', async () => {
    jest.useFakeTimers();
    try {
      let resolveSearch: (value: { foods: NormalizedFood[]; hasMore: boolean }) => void = () => {};
      const { supabaseService, upsertCalls } = mockSearchDatabase({
        byName: { data: [localFoodRow], error: null },
        upserts: [{ data: [cachedExternalFoodRow], error: null }],
      });
      const provider = mockProvider({
        searchFoods: jest.fn(
          () =>
            new Promise<{ foods: NormalizedFood[]; hasMore: boolean }>((resolve) => {
              resolveSearch = resolve;
            }),
        ),
      });
      const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

      const searching = service.search('chicken', 0, 20);
      await jest.advanceTimersByTimeAsync(BRANDED_SEARCH_BUDGET_MS);
      const result = await searching;

      expect(result.foods.map((food) => food.id)).toEqual(['food-1']);
      // The products arriving later are still cached for the next search.
      resolveSearch({ foods: [normalizedOreo], hasMore: false });
      await jest.advanceTimersByTimeAsync(0);
      expect(upsertCalls()).toHaveLength(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("skips Open Food Facts when asked to (the app's quick first answer), and on later pages", async () => {
    const { supabaseService } = mockSearchDatabase({});
    const provider = mockProvider();
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    await service.search('food', 0, 20, { branded: false });
    await service.search('food', 1, 20);

    expect(provider.searchFoods).not.toHaveBeenCalled();
  });

  it('degrades to the catalog when the external provider throws, or the USDA read fails', async () => {
    const { supabaseService } = mockSearchDatabase({
      byName: { data: [localFoodRow], error: null },
      reference: { data: null, error: { message: 'usda down' } },
    });
    const provider = mockProvider({
      searchFoods: jest.fn().mockRejectedValue(new Error('provider down')),
    });
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const result = await service.search('chicken', 0, 20);

    expect(result.foods.map((f) => f.id)).toEqual(['food-1']);
  });

  it('caches reference foods one at a time when the batch fails, leaving out one that cannot be', async () => {
    const { supabaseService, upsertCalls } = mockSearchDatabase({
      reference: { data: [onionsRaw, onionChips], error: null },
      upserts: [
        { data: null, error: { message: 'batch failed' } },
        { data: [cachedReference(onionsRaw, 'food-onion')], error: null },
        { data: null, error: { message: 'name taken' } },
      ],
    });
    const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

    const result = await service.search('onion', 0, 20, { branded: false });

    expect(result.foods.map((food) => food.id)).toEqual(['food-onion']);
    expect(upsertCalls()).toHaveLength(3);
  });

  it('puts a misspelt query right when it finds nothing as typed, and says so', async () => {
    const broccoli = { ...onionsRaw, fdc_id: 2, description: 'Broccoli, raw' };
    const { supabaseService } = mockSearchDatabase({
      vocabulary: { data: [{ description: 'Broccoli, raw' }], error: null },
      reference: (filters) =>
        filters.some((args) => String(args[1]).includes('broccoli'))
          ? { data: [broccoli], error: null }
          : { data: [], error: null },
      upserts: [{ data: [cachedReference(broccoli, 'food-broccoli')], error: null }],
    });
    const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

    const result = await service.search('brocoli', 0, 20, { branded: false });

    expect(result.correctedQuery).toBe('broccoli');
    expect(result.foods.map((food) => food.id)).toEqual(['food-broccoli']);
  });

  it('leaves a query that finds something as it is', async () => {
    const { supabaseService, builders } = mockSearchDatabase({
      byName: { data: [localFoodRow], error: null },
    });
    const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

    const result = await service.search('chicken', 0, 20, { branded: false });

    expect(result.correctedQuery).toBeNull();
    // No vocabulary read: nothing needed putting right.
    expect(builders.some((b) => b.calls.range)).toBe(false);
  });

  it('caps results to pageSize and says there are more', async () => {
    const rows = Array.from({ length: 15 }, (_, i) => ({
      ...localFoodRow,
      id: `food-${i}`,
      name: `Chicken Breast ${i}`,
    }));
    const { supabaseService } = mockSearchDatabase({ byName: { data: rows, error: null } });
    const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

    const result = await service.search('chicken', 0, 10, { branded: false });

    expect(result.foods).toHaveLength(10);
    expect(result.hasMore).toBe(true);
  });

  it('throws when the catalog search itself errors', async () => {
    const { supabaseService } = mockSearchDatabase({
      byName: { data: null, error: { message: 'boom' } },
    });
    const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

    await expect(service.search('food', 0, 20, { branded: false })).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });
});

const USER_ID = '11111111-1111-4111-8111-111111111111';

describe('FoodsService.getByBarcode', () => {
  it("scopes the local lookup to the shared catalog plus the caller's own custom foods, own first", async () => {
    const { supabaseService, instances } = mockSupabaseSequence([
      { data: cachedExternalFoodRow, error: null },
    ]);
    const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

    await service.getByBarcode('0066721016123', USER_ID);

    expect(instances[0]!.calls.or?.[0]).toEqual([`created_by.is.null,created_by.eq.${USER_ID}`]);
    expect(instances[0]!.calls.order?.[0]).toEqual([
      'created_by',
      { ascending: true, nullsFirst: false },
    ]);
  });

  it('falls back to the shared catalog only if the user id is not a plain UUID', async () => {
    const { supabaseService, instances } = mockSupabaseSequence([
      { data: cachedExternalFoodRow, error: null },
    ]);
    const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

    await service.getByBarcode('0066721016123', 'x,created_by.neq.null');

    expect(instances[0]!.calls.or?.[0]).toEqual(['created_by.is.null']);
  });

  it('returns a cached product without calling the provider, on a cache hit', async () => {
    const { supabaseService } = mockSupabaseSequence([
      { data: cachedExternalFoodRow, error: null }, // local barcode lookup
    ]);
    const provider = mockProvider();
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const result = await service.getByBarcode('0066721016123', USER_ID);

    expect(result).toMatchObject({ id: 'food-2', name: 'Oreo Original', barcode: '0066721016123' });
    expect(provider.getFoodByBarcode).not.toHaveBeenCalled();
  });

  it('falls back to the provider on a cache miss, and caches the result', async () => {
    const { supabaseService, instances } = mockSupabaseSequence([
      { data: null, error: null }, // local barcode lookup -- miss
      { data: cachedExternalFoodRow, error: null }, // upsert of the provider result
    ]);
    const provider = mockProvider({
      getFoodByBarcode: jest.fn().mockResolvedValue(normalizedOreo),
    });
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const result = await service.getByBarcode('0066721016123', USER_ID);

    expect(provider.getFoodByBarcode).toHaveBeenCalledWith('0066721016123');
    expect(result).toMatchObject({ name: 'Oreo Original', provider: 'open_food_facts' });
    const upsertArgs: unknown[] = instances[1]!.calls.upsert?.[0] ?? [];
    expect(upsertArgs[0]).toMatchObject({
      provider: 'open_food_facts',
      provider_food_id: '0066721016123',
      barcode: '0066721016123',
      serving_label: '3 cookies (34 g)',
    });
    expect(result).toMatchObject({ servingLabel: '3 cookies (34 g)' });
  });

  describe("Progresso's copy of Open Food Facts", () => {
    const copiedOreo = {
      barcode: '0066721016123',
      name: 'Oreo Original',
      brand: 'Oreo',
      image_url: 'https://images.openfoodfacts.org/oreo-front.jpg',
      serving_size: '34.00',
      serving_unit: 'g',
      serving_label: '3 cookies (34 g)',
      calories: '160.00',
      protein_g: '1.60',
      carbs_g: '25.00',
      fat_g: '7.00',
      micronutrients: null,
    };

    it('finds a scanned product in the copy without asking Open Food Facts, and caches it as its product', async () => {
      const { supabaseService, instances, copy } = mockSupabaseSequence(
        [
          { data: null, error: null }, // local barcode lookup -- miss
          { data: cachedExternalFoodRow, error: null }, // the copied product, cached
        ],
        { data: copiedOreo, error: null },
      );
      const provider = mockProvider();
      const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

      // As printed on the pack: 12 digits, where the copy keeps 13.
      const result = await service.getByBarcode('066721016123', USER_ID);

      expect(provider.getFoodByBarcode).not.toHaveBeenCalled();
      expect(copy.calls.eq).toContainEqual(['barcode_key', '66721016123']);
      expect(result).toMatchObject({ id: 'food-2', name: 'Oreo Original' });
      expect(instances[1]!.calls.upsert?.[0]?.[0]).toMatchObject({
        provider: 'open_food_facts',
        provider_food_id: '0066721016123',
        barcode: '0066721016123',
        serving_label: '3 cookies (34 g)',
        nutrition_licence: 'odbl',
      });
    });

    it('asks Open Food Facts itself for a product the copy has not got', async () => {
      const { supabaseService } = mockSupabaseSequence([
        { data: null, error: null },
        { data: cachedExternalFoodRow, error: null },
      ]);
      const provider = mockProvider({
        getFoodByBarcode: jest.fn().mockResolvedValue(normalizedOreo),
      });
      const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

      expect(await service.getByBarcode('0066721016123', USER_ID)).toMatchObject({ id: 'food-2' });
      expect(provider.getFoodByBarcode).toHaveBeenCalledWith('0066721016123');
    });

    it('passes over a copy that cannot be read, to Open Food Facts itself', async () => {
      const { supabaseService } = mockSupabaseSequence(
        [
          { data: null, error: null },
          { data: cachedExternalFoodRow, error: null },
        ],
        { data: null, error: { message: 'relation "off_products" does not exist' } },
      );
      const provider = mockProvider({
        getFoodByBarcode: jest.fn().mockResolvedValue(normalizedOreo),
      });
      const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

      expect(await service.getByBarcode('0066721016123', USER_ID)).toMatchObject({ id: 'food-2' });
      expect(provider.getFoodByBarcode).toHaveBeenCalled();
    });

    it("finds a person's own food saved with the pack's 12 digits when a phone reads 13", async () => {
      const { supabaseService, instances } = mockSupabaseSequence([
        { data: { ...localFoodRow, barcode: '811620024129' }, error: null },
      ]);
      const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

      await service.getByBarcode('0811620024129', USER_ID);

      expect(instances[0]!.calls.in?.[0]).toEqual([
        'barcode',
        expect.arrayContaining(['0811620024129', '811620024129']),
      ]);
    });
  });

  it("stores an empty serving label, not null, when the provider has no wording -- null means it hasn't been read", async () => {
    const { supabaseService, instances } = mockSupabaseSequence([
      { data: null, error: null },
      { data: { ...cachedExternalFoodRow, serving_label: '' }, error: null },
    ]);
    const provider = mockProvider({
      getFoodByBarcode: jest.fn().mockResolvedValue({ ...normalizedOreo, servingLabel: null }),
    });
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const result = await service.getByBarcode('0066721016123', USER_ID);

    const upsertArgs: unknown[] = instances[1]!.calls.upsert?.[0] ?? [];
    expect(upsertArgs[0]).toMatchObject({ serving_label: '' });
    expect(result).toMatchObject({ servingLabel: null });
  });

  it('reads a product cached before serving wording was kept from the provider once more, and refreshes it', async () => {
    const { supabaseService, instances } = mockSupabaseSequence([
      { data: { ...cachedExternalFoodRow, serving_label: null }, error: null }, // older cached row
      { data: cachedExternalFoodRow, error: null }, // the refreshed row
    ]);
    const provider = mockProvider({
      getFoodByBarcode: jest.fn().mockResolvedValue(normalizedOreo),
    });
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const result = await service.getByBarcode('0066721016123', USER_ID);

    expect(provider.getFoodByBarcode).toHaveBeenCalledWith('0066721016123');
    expect(instances[1]!.calls.upsert).toHaveLength(1);
    expect(result).toMatchObject({ id: 'food-2', servingLabel: '3 cookies (34 g)' });
  });

  it('returns the older cached product as it is when reading the provider again fails', async () => {
    const { supabaseService } = mockSupabaseSequence([
      { data: { ...cachedExternalFoodRow, serving_label: null }, error: null },
    ]);
    const provider = mockProvider({
      getFoodByBarcode: jest.fn().mockRejectedValue(new Error('network down')),
    });
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const result = await service.getByBarcode('0066721016123', USER_ID);

    expect(result).toMatchObject({ id: 'food-2', name: 'Oreo Original', servingLabel: null });
  });

  it('answers within the refresh budget with the cached product when the provider hangs, and keeps refreshing', async () => {
    jest.useFakeTimers();
    try {
      let answer: (food: NormalizedFood) => void = () => {};
      const { supabaseService, instances } = mockSupabaseSequence([
        { data: { ...cachedExternalFoodRow, serving_label: null }, error: null },
        { data: cachedExternalFoodRow, error: null }, // the refresh's upsert, once it lands
      ]);
      const provider = mockProvider({
        getFoodByBarcode: jest.fn(
          () => new Promise<NormalizedFood>((resolve) => (answer = resolve)),
        ),
      });
      const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

      const scan = service.getByBarcode('0066721016123', USER_ID);
      await jest.advanceTimersByTimeAsync(BARCODE_REFRESH_BUDGET_MS);

      expect(await scan).toMatchObject({ id: 'food-2', servingLabel: null });

      // The provider answers later: the row is still refreshed for the next scan.
      answer(normalizedOreo);
      await jest.runAllTimersAsync();
      expect(instances[1]!.calls.upsert).toHaveLength(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('reads a product cached before its micronutrients were read again, once', async () => {
    const { supabaseService, instances } = mockSupabaseSequence([
      {
        data: {
          ...cachedExternalFoodRow,
          micronutrients: null,
          updated_at: '2026-11-01T10:00:00Z',
        },
        error: null,
      },
      { data: cachedExternalFoodRow, error: null }, // the refresh's upsert
    ]);
    const provider = mockProvider({
      getFoodByBarcode: jest.fn().mockResolvedValue(normalizedOreo),
    });
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    await service.getByBarcode('0066721016123', USER_ID);

    expect(provider.getFoodByBarcode).toHaveBeenCalledWith('0066721016123');
    expect(instances[1]!.calls.upsert).toHaveLength(1);
  });

  it('never re-reads one cached since then that simply has no micronutrients, until it is old', async () => {
    const { supabaseService } = mockSupabaseSequence([
      { data: { ...cachedExternalFoodRow, micronutrients: null }, error: null },
    ]);
    const provider = mockProvider();
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    await service.getByBarcode('0066721016123', USER_ID);

    expect(provider.getFoodByBarcode).not.toHaveBeenCalled();
  });

  it(`reads a product cached more than ${BARCODE_REFRESH_AFTER_DAYS} days ago again, so a corrected label reaches it`, async () => {
    const old = new Date(Date.now() - (BARCODE_REFRESH_AFTER_DAYS + 1) * 86_400_000).toISOString();
    const { supabaseService } = mockSupabaseSequence([
      { data: { ...cachedExternalFoodRow, updated_at: old }, error: null },
      { data: { ...cachedExternalFoodRow, calories: '150.00' }, error: null },
    ]);
    const provider = mockProvider({
      getFoodByBarcode: jest.fn().mockResolvedValue({ ...normalizedOreo, calories: 150 }),
    });
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const result = await service.getByBarcode('0066721016123', USER_ID);

    expect(provider.getFoodByBarcode).toHaveBeenCalled();
    expect(result).toMatchObject({ id: 'food-2', calories: 150 });
  });

  describe("USDA's Branded Foods, by barcode", () => {
    const usdaOreo: NormalizedFood = {
      ...normalizedOreo,
      provider: 'usda_fdc',
      providerFoodId: '2500691',
      name: 'Chocolate Sandwich Cookies, Chocolate',
      imageUrl: null,
      calories: 160.14,
      micronutrients: { sodium: 129.88, iron: 1.4008 },
    };
    const usdaBranded = (food: NormalizedFood | null, enabled = true) =>
      ({
        enabled,
        getFoodByBarcode: jest.fn().mockResolvedValue(food),
      }) as unknown as UsdaBrandedProvider;

    it("uses USDA's label data before Open Food Facts', with Open Food Facts' photo, cited as USDA's", async () => {
      const { supabaseService, instances } = mockSupabaseSequence([
        { data: null, error: null }, // not cached
        { data: { ...cachedExternalFoodRow, provider: 'usda_fdc' }, error: null }, // the upsert
      ]);
      const provider = mockProvider({
        getFoodByBarcode: jest.fn().mockResolvedValue(normalizedOreo),
      });
      const usda = usdaBranded(usdaOreo);
      const service = new FoodsService(supabaseService, provider, mockNutritionProvider(), usda);

      await service.getByBarcode('0066721016123', USER_ID);

      expect(usda.getFoodByBarcode).toHaveBeenCalledWith('0066721016123');
      const row = instances[1]!.calls.upsert?.[0]?.[0] as Record<string, unknown>;
      expect(row).toMatchObject({
        provider: 'usda_fdc',
        provider_food_id: '2500691',
        calories: 160.14,
        micronutrients: { sodium: 129.88, iron: 1.4008 },
        image_url: normalizedOreo.imageUrl,
        nutrition_source_kind: 'usda_fdc',
        nutrition_licence: 'public_domain',
      });
    });

    it('falls back to Open Food Facts when USDA has no such barcode', async () => {
      const { supabaseService, instances } = mockSupabaseSequence([
        { data: null, error: null },
        { data: cachedExternalFoodRow, error: null },
      ]);
      const provider = mockProvider({
        getFoodByBarcode: jest.fn().mockResolvedValue(normalizedOreo),
      });
      const service = new FoodsService(
        supabaseService,
        provider,
        mockNutritionProvider(),
        usdaBranded(null),
      );

      await service.getByBarcode('0066721016123', USER_ID);

      expect(instances[1]!.calls.upsert?.[0]?.[0]).toMatchObject({ provider: 'open_food_facts' });
    });

    it("checks a product cached from Open Food Facts against USDA's once, not on every scan", async () => {
      const { supabaseService } = mockSupabaseSequence([
        { data: cachedExternalFoodRow, error: null },
        { data: cachedExternalFoodRow, error: null }, // the refresh's upsert
        { data: cachedExternalFoodRow, error: null }, // the next scan's lookup
      ]);
      const provider = mockProvider({
        getFoodByBarcode: jest.fn().mockResolvedValue(normalizedOreo),
      });
      const usda = usdaBranded(null);
      const service = new FoodsService(supabaseService, provider, mockNutritionProvider(), usda);

      await service.getByBarcode('0066721016123', USER_ID);
      await service.getByBarcode('0066721016123', USER_ID);

      expect(usda.getFoodByBarcode).toHaveBeenCalledTimes(1);
    });

    it("prefers USDA's cached row to Open Food Facts' for the same barcode", async () => {
      const { supabaseService, instances } = mockSupabaseSequence([
        { data: cachedExternalFoodRow, error: null },
      ]);
      const service = new FoodsService(supabaseService, mockProvider(), mockNutritionProvider());

      await service.getByBarcode('0066721016123', USER_ID);

      expect(instances[0]!.calls.order?.[1]).toEqual([
        'provider',
        { ascending: false, nullsFirst: false },
      ]);
    });

    it('asks nothing of USDA without a key', async () => {
      const { supabaseService } = mockSupabaseSequence([
        { data: cachedExternalFoodRow, error: null },
      ]);
      const usda = usdaBranded(usdaOreo, false);
      const service = new FoodsService(
        supabaseService,
        mockProvider(),
        mockNutritionProvider(),
        usda,
      );

      await service.getByBarcode('0066721016123', USER_ID);

      expect(usda.getFoodByBarcode).not.toHaveBeenCalled();
    });
  });

  it("never re-reads the provider for the user's own food or a seeded one, which have no provider wording", async () => {
    const { supabaseService } = mockSupabaseSequence([
      { data: { ...localFoodRow, barcode: '123', serving_label: null }, error: null },
    ]);
    const provider = mockProvider();
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    await service.getByBarcode('123', USER_ID);

    expect(provider.getFoodByBarcode).not.toHaveBeenCalled();
  });

  it('returns null (never throws) when the product genuinely is not found anywhere', async () => {
    const { supabaseService } = mockSupabaseSequence([{ data: null, error: null }]);
    const provider = mockProvider({ getFoodByBarcode: jest.fn().mockResolvedValue(null) });
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const result = await service.getByBarcode('0000000000000', USER_ID);

    expect(result).toBeNull();
  });

  it('says the food database could not be reached (503) -- never "not found" -- when the provider could not be asked', async () => {
    const { supabaseService } = mockSupabaseSequence([{ data: null, error: null }]);
    const provider = mockProvider({
      getFoodByBarcode: jest.fn().mockRejectedValue(new FoodProviderUnavailable('refused')),
    });
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const scan = service.getByBarcode('0811620024129', USER_ID);

    await expect(scan).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(scan).rejects.toThrow(FOOD_DATABASE_UNREACHABLE);
  });

  it('answers with the cached product when re-reading it from the provider fails', async () => {
    const old = new Date(Date.now() - (BARCODE_REFRESH_AFTER_DAYS + 1) * 86_400_000).toISOString();
    const { supabaseService } = mockSupabaseSequence([
      { data: { ...cachedExternalFoodRow, updated_at: old }, error: null },
    ]);
    const provider = mockProvider({
      getFoodByBarcode: jest.fn().mockRejectedValue(new FoodProviderUnavailable('refused')),
    });
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    expect(await service.getByBarcode('0066721016123', USER_ID)).toMatchObject({ id: 'food-2' });
  });

  it('returns null for a blank barcode without querying the database or the provider', async () => {
    const { supabaseService, from } = mockSupabaseSequence([]);
    const provider = mockProvider();
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    const result = await service.getByBarcode('   ', USER_ID);

    expect(result).toBeNull();
    expect(from).not.toHaveBeenCalled();
    expect(provider.getFoodByBarcode).not.toHaveBeenCalled();
  });

  it('throws when the local barcode lookup itself errors', async () => {
    const { supabaseService } = mockSupabaseSequence([{ data: null, error: { message: 'boom' } }]);
    const provider = mockProvider();
    const service = new FoodsService(supabaseService, provider, mockNutritionProvider());

    await expect(service.getByBarcode('123', USER_ID)).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });
});

// The Progresso catalog as the service reads it. A name search returns rows whose name
// contains every word of the query (case-insensitive), like the word-by-word ilike queries.
// Brand and the USDA and Open Food Facts sources return nothing here.
function catalogRow(
  name: string,
  servingSize: number,
  servingUnit: string,
  calories: number,
  proteinG: number,
  carbsG: number,
  fatG: number,
) {
  return {
    id: `food-${name}`,
    name,
    brand: null,
    barcode: null,
    serving_size: String(servingSize),
    serving_unit: servingUnit,
    calories: String(calories),
    protein_g: String(proteinG),
    carbs_g: String(carbsG),
    fat_g: String(fatG),
  };
}

const CATALOG = [
  catalogRow('Potato (baked)', 100, 'g', 93, 2.5, 21.2, 0.1),
  catalogRow('Sweet Potato (baked)', 100, 'g', 90, 2, 20.7, 0.2),
  catalogRow('Whole Milk', 1, 'cup', 149, 7.7, 11.7, 8),
  catalogRow('Banana', 1, 'medium', 105, 1.3, 27, 0.4),
  catalogRow('Egg, Large', 1, 'large', 72, 6.3, 0.4, 4.8),
  catalogRow('Butter', 1, 'tbsp', 102, 0.1, 0, 11.5),
  catalogRow('Chicken Breast (cooked)', 100, 'g', 165, 31, 0, 3.6),
  catalogRow('Salmon (cooked)', 100, 'g', 208, 20, 0, 13),
  catalogRow('Peanut Butter', 2, 'tbsp', 188, 8, 6.9, 16),
  catalogRow('Whole Wheat Bread', 1, 'slice', 81, 4, 13.8, 1.1),
];

function catalogSupabase(rows: unknown[]) {
  const from = jest.fn(() => {
    const terms: string[] = [];
    let column = '';
    const builder: Record<string, unknown> = {};
    for (const m of ['select', 'is', 'eq', 'order', 'limit']) {
      builder[m] = jest.fn(() => builder);
    }
    builder.ilike = jest.fn((col: string, pattern: string) => {
      column = col;
      terms.push(pattern.slice(1, -1).toLowerCase());
      return builder;
    });
    builder.then = (resolve: (v: Result) => unknown, reject: (e: unknown) => unknown) => {
      const data =
        column === 'name'
          ? rows.filter((row) => {
              const name = (row as { name: string }).name.toLowerCase();
              return terms.every((term) => name.includes(term));
            })
          : [];
      return Promise.resolve({ data, error: null }).then(resolve, reject);
    };
    return builder;
  });
  return { getClient: () => ({ from }) } as unknown as SupabaseService;
}

function parsedComponent(
  name: string,
  searchTerm: string,
  quantity: number | null,
  unit: string | null,
  brand: string | null = null,
) {
  return { name, searchTerm, quantity, unit, brand };
}

const DEFAULT_ESTIMATE = {
  name: 'estimated',
  servingSize: 1,
  servingUnit: 'serving',
  calories: 100,
  proteinG: 5,
  carbsG: 10,
  fatG: 3,
};

function interpreter(parsed: unknown) {
  const nutritionProvider = {
    parse: jest.fn().mockResolvedValue(parsed),
    estimate: jest.fn().mockResolvedValue(DEFAULT_ESTIMATE),
  };
  const service = new FoodsService(
    catalogSupabase(CATALOG),
    mockProvider(),
    nutritionProvider as unknown as AnthropicNutritionProvider,
  );
  return { service, nutritionProvider };
}

type Interpretation = Extract<InterpretFoodResponse, { status: 'ok' }>['interpretation'];

function interpretation(result: InterpretFoodResponse): Interpretation {
  if (result.status !== 'ok') throw new Error(`expected an interpretation, got ${result.status}`);
  return result.interpretation;
}

describe('FoodsService.interpretDescription', () => {
  it('resolves a grams query from the catalog, as verified, with the catalog caveat', async () => {
    const { service, nutritionProvider } = interpreter({
      clarification: null,
      preparation: 'air fried, no oil',
      main: parsedComponent('air fried potatoes', 'baked potato', 100, 'grams'),
      addedIngredients: [],
    });

    const result = interpretation(
      await service.interpretDescription('100 grams of air fried potatoes with no oil'),
    );

    expect(nutritionProvider.estimate).not.toHaveBeenCalled();
    expect(result.complete).toBe(true);
    expect(result.servingSize).toBe(100);
    expect(result.servingUnit).toBe('g');
    expect(result.preparation).toBe('air fried, no oil');
    const main = result.components[0]!;
    expect(main).toMatchObject({ state: 'resolved' });
    if (main.state !== 'resolved') throw new Error('expected resolved');
    expect(main.component.nutrients).toEqual({
      calories: 93,
      proteinG: 2.5,
      carbsG: 21.2,
      fatG: 0.1,
    });
    expect(main.component.provenance).toMatchObject({
      confidence: 'verified',
      sourceKind: 'progresso_catalog',
      matchedName: 'Potato (baked)',
    });
    expect(main.component.provenance.assumptions[0]).toMatch(/original source/);
    expect(result.totals).toEqual({ calories: 93, proteinG: 2.5, carbsG: 21.2, fatG: 0.1 });
    expect(result.hasEstimate).toBe(false);
  });

  it('resolves a bare word to the plain food when the others carry extra name words', async () => {
    const { service } = interpreter({
      clarification: null,
      preparation: null,
      main: parsedComponent('potato', 'potato', 100, 'g'),
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('100 g potato'));

    // "Sweet Potato (baked)" carries an extra name word, so "Potato (baked)" is the unambiguous match.
    expect(result.components[0]).toMatchObject({
      state: 'resolved',
      component: { provenance: { matchedName: 'Potato (baked)' } },
    });
  });

  it('resolves a specific phrase unambiguously', async () => {
    const { service } = interpreter({
      clarification: null,
      preparation: null,
      main: parsedComponent('baked potato', 'baked potato', 100, 'g'),
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('100 g baked potato'));

    expect(result.components[0]).toMatchObject({ state: 'resolved' });
  });

  it('converts a millilitre query against a cup serving, as calculated', async () => {
    const { service } = interpreter({
      clarification: null,
      preparation: null,
      // The catalog's milk is "Whole Milk", so the term names it exactly. A bare "milk" is a choice (see the ranking tests).
      main: parsedComponent('2% milk', 'whole milk', 250, 'ml'),
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('250 ml 2% milk'));

    const main = result.components[0]!;
    if (main.state !== 'resolved') throw new Error('expected resolved');
    expect(main.component.nutrients.calories).toBe(157);
    expect(main.component.provenance).toMatchObject({
      confidence: 'calculated',
      matchedName: 'Whole Milk',
    });
  });

  it('matches a medium banana exactly, as verified', async () => {
    const { service } = interpreter({
      clarification: null,
      preparation: null,
      main: parsedComponent('banana', 'banana', 1, 'medium'),
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('one medium banana'));

    const main = result.components[0]!;
    if (main.state !== 'resolved') throw new Error('expected resolved');
    expect(main.component.nutrients.calories).toBe(105);
    expect(main.component.provenance.confidence).toBe('verified');
  });

  it('scales a multi-serving grams query, as calculated', async () => {
    const { service } = interpreter({
      clarification: null,
      preparation: 'grilled',
      main: parsedComponent('chicken breast', 'chicken breast', 200, 'g'),
      addedIngredients: [],
    });

    const result = interpretation(
      await service.interpretDescription('200g grilled chicken breast'),
    );

    const main = result.components[0]!;
    if (main.state !== 'resolved') throw new Error('expected resolved');
    expect(main.component.nutrients).toEqual({ calories: 330, proteinG: 62, carbsG: 0, fatG: 7.2 });
    expect(main.component.provenance.confidence).toBe('calculated');
  });

  it('resolves explicitly mentioned butter as its own component, and totals the meal once complete', async () => {
    const { service } = interpreter({
      clarification: null,
      preparation: 'scrambled',
      main: parsedComponent('eggs', 'egg', 2, 'large'),
      addedIngredients: [parsedComponent('butter', 'butter', 1, 'tsp')],
    });

    const result = interpretation(
      await service.interpretDescription('2 large scrambled eggs cooked with 1 tsp butter'),
    );

    expect(result.components).toHaveLength(2);
    expect(result.components[1]).toMatchObject({
      state: 'resolved',
      request: { role: 'ingredient' },
    });
    const butter = result.components[1]!;
    if (butter.state !== 'resolved') throw new Error('expected resolved');
    expect(butter.component.nutrients.calories).toBe(34);
    expect(result.complete).toBe(true);
    expect(result.totals?.calories).toBe(144 + 34);
  });

  it('asks for the count of a generic "2 items" rather than assuming a size', async () => {
    const { service } = interpreter({
      clarification: null,
      preparation: 'scrambled',
      main: parsedComponent('eggs', 'egg', 2, 'item'),
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('2 scrambled eggs'));

    expect(result.complete).toBe(false);
    expect(result.totals).toBeNull();
    expect(result.servingSize).toBeNull();
    expect(result.components[0]).toMatchObject({
      state: 'needs_quantity',
      reason: '"item" doesn\'t name a size',
    });
  });

  it('asks for an amount when the description has none, instead of assuming one', async () => {
    const { service } = interpreter({
      clarification: null,
      preparation: null,
      main: parsedComponent('banana', 'banana', null, null),
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('banana'));

    expect(result.components[0]).toMatchObject({
      state: 'needs_quantity',
      reason: 'no amount given',
    });
    expect(result.complete).toBe(false);
  });

  it('asks rather than converting mass into volume for a food with only a mass figure', async () => {
    const { service } = interpreter({
      clarification: null,
      preparation: null,
      main: parsedComponent('salmon', 'salmon', 150, 'ml'),
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('150 ml salmon'));

    expect(result.components[0]).toMatchObject({ state: 'needs_quantity' });
  });

  it('gives a labelled AI estimate only when nothing matches and the amount is known', async () => {
    const { service, nutritionProvider } = interpreter({
      clarification: null,
      preparation: null,
      main: parsedComponent('dragon fruit', 'dragon fruit', 100, 'g'),
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('100 g dragon fruit'));

    expect(nutritionProvider.estimate).toHaveBeenCalledWith(
      '100 g of dragon fruit',
      expect.any(Number),
    );
    const main = result.components[0]!;
    if (main.state !== 'ai_estimate') throw new Error('expected ai_estimate');
    expect(main.component.provenance).toMatchObject({
      confidence: 'ai_estimate',
      sourceKind: 'ai_estimate',
      licence: 'none',
    });
    expect(main.component.provenance.assumptions[0]).toMatch(/Not verified/);
    expect(result.hasEstimate).toBe(true);
    expect(result.complete).toBe(true);
  });

  it('asks for an amount, without estimating, when nothing matches and no amount was given', async () => {
    const { service, nutritionProvider } = interpreter({
      clarification: null,
      preparation: null,
      main: parsedComponent('dragon fruit', 'dragon fruit', null, null),
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('dragon fruit'));

    expect(nutritionProvider.estimate).not.toHaveBeenCalled();
    expect(result.components[0]).toMatchObject({ state: 'needs_quantity' });
  });

  it('returns a clarification and never estimates when the food itself is unclear', async () => {
    const { service, nutritionProvider } = interpreter({
      clarification: 'What food was it?',
      preparation: null,
      main: null,
      addedIngredients: [],
    });

    const result = await service.interpretDescription('some stuff');

    expect(result).toEqual({ status: 'clarification', question: 'What food was it?' });
    expect(nutritionProvider.estimate).not.toHaveBeenCalled();
  });

  it('resolves one pending component from the candidate the user picked', async () => {
    const { service } = interpreter({
      clarification: null,
      preparation: null,
      main: null,
      addedIngredients: [],
    });

    const status = await service.resolveComponent(
      {
        index: 0,
        role: 'main',
        name: 'potato',
        term: 'potato',
        brand: null,
        barcode: null,
        quantity: { amount: 100, unit: 'g' },
      },
      { sourceKind: 'progresso_catalog', sourceId: 'food-Potato (baked)' },
    );

    expect(status).toMatchObject({ state: 'resolved' });
    if (status.state !== 'resolved') throw new Error('expected resolved');
    expect(status.component.provenance.matchedName).toBe('Potato (baked)');
  });

  it('reports a pick that is no longer offered as not found, without estimating', async () => {
    const { service, nutritionProvider } = interpreter({
      clarification: null,
      preparation: null,
      main: null,
      addedIngredients: [],
    });

    const status = await service.resolveComponent(
      {
        index: 0,
        role: 'main',
        name: 'potato',
        term: 'potato',
        brand: null,
        barcode: null,
        quantity: { amount: 100, unit: 'g' },
      },
      { sourceKind: 'progresso_catalog', sourceId: 'gone' },
    );

    expect(status).toMatchObject({ state: 'not_found' });
    expect(nutritionProvider.estimate).not.toHaveBeenCalled();
  });

  it('propagates a failure from the AI parser rather than swallowing it', async () => {
    const nutritionProvider = {
      parse: jest.fn().mockRejectedValue(new Error('provider down')),
      estimate: jest.fn(),
    };
    const service = new FoodsService(
      catalogSupabase(CATALOG),
      mockProvider(),
      nutritionProvider as unknown as AnthropicNutritionProvider,
    );

    await expect(service.interpretDescription('anything')).rejects.toThrow('provider down');
  });
});

describe('FoodsService: preparation in the query', () => {
  it('resolves "baked potato" to the baked food, not an arbitrary potato', async () => {
    const { service } = interpreter({
      clarification: null,
      preparation: 'baked',
      main: parsedComponent('baked potato', 'baked potato', 100, 'g'),
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('100 g baked potato'));

    expect(result.components[0]).toMatchObject({
      state: 'resolved',
      component: { provenance: { matchedName: 'Potato (baked)' } },
    });
  });

  it('falls back to the plain food for "air fried potato" when no air-fried data exists, and says so', async () => {
    const { service } = interpreter({
      clarification: null,
      preparation: 'air fried',
      main: parsedComponent('air fried potato', 'air fried potato', 100, 'g'),
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('100 g air fried potato'));

    const main = result.components[0]!;
    if (main.state !== 'resolved') throw new Error('expected resolved');
    expect(main.component.provenance.matchedName).toBe('Potato (baked)');
    expect(main.component.provenance.assumptions.join(' ')).toMatch(/No food data for "air fried"/);
  });
});

describe('FoodsService: resolver outcomes are never retried', () => {
  it('does not call the parser again for an ambiguous match, a missing amount, or a not-found result', async () => {
    const parsed = {
      clarification: null,
      preparation: null,
      main: parsedComponent('potato', 'potato', null, null),
      addedIngredients: [],
    };
    const { service, nutritionProvider } = interpreter(parsed);

    await service.interpretDescription('potato');
    await service.interpretDescription('potato');

    expect(nutritionProvider.parse).toHaveBeenCalledTimes(2);
    expect(nutritionProvider.estimate).not.toHaveBeenCalled();
  });
});

describe('FoodsService: AI Food Search answers within its time budget', () => {
  const dragonFruit = {
    clarification: null,
    preparation: null,
    main: parsedComponent('dragon fruit', 'dragon fruit', 100, 'g'),
    addedIngredients: [],
  };

  /** An Open Food Facts search that never answers. */
  function hangingProvider() {
    return mockProvider({ searchFoods: jest.fn(() => new Promise<never>(() => undefined)) });
  }

  afterEach(() => {
    jest.useRealTimers();
  });

  it('gives the parser the deadline for the whole request, 30 s from the start', async () => {
    const { service, nutritionProvider } = interpreter(dragonFruit);

    const before = Date.now();
    await service.interpretDescription('100 g dragon fruit');

    const deadline = nutritionProvider.parse.mock.calls[0][1] as number;
    expect(deadline).toBeGreaterThanOrEqual(before + 30_000);
    expect(deadline).toBeLessThanOrEqual(Date.now() + 30_000);
  });

  it('looks up the parts of a meal at the same time, keeping their order', async () => {
    // Counts catalog queries in flight, each answering a little later.
    let inFlight = 0;
    let mostAtOnce = 0;
    const catalog = catalogSupabase(CATALOG).getClient();
    const from = jest.fn((table: string) => {
      const builder = catalog.from(table) as unknown as Record<string, unknown>;
      const answer = builder.then as (
        resolve: (v: Result) => unknown,
        reject: (e: unknown) => unknown,
      ) => Promise<unknown>;
      builder.then = (resolve: (v: Result) => unknown, reject: (e: unknown) => unknown) => {
        inFlight += 1;
        mostAtOnce = Math.max(mostAtOnce, inFlight);
        return new Promise((wait) => setTimeout(wait, 20)).then(() => {
          inFlight -= 1;
          return answer(resolve, reject);
        });
      };
      return builder;
    });
    const nutritionProvider = {
      parse: jest.fn().mockResolvedValue({
        clarification: null,
        preparation: 'scrambled',
        main: parsedComponent('eggs', 'egg', 2, 'large'),
        addedIngredients: [
          parsedComponent('butter', 'butter', 1, 'tbsp'),
          parsedComponent('banana', 'banana', 1, 'medium'),
        ],
      }),
      estimate: jest.fn(),
    };
    const service = new FoodsService(
      { getClient: () => ({ from }) } as unknown as SupabaseService,
      mockProvider(),
      nutritionProvider as unknown as AnthropicNutritionProvider,
    );

    const result = interpretation(
      await service.interpretDescription('2 large scrambled eggs with butter and a banana'),
    );

    expect(mostAtOnce).toBe(3);
    expect(result.components.map((component) => component.request.name)).toEqual([
      'eggs',
      'butter',
      'banana',
    ]);
    expect(result.components.every((component) => component.state === 'resolved')).toBe(true);
  });

  it('skips a source that takes too long, so the next step still runs', async () => {
    jest.useFakeTimers();
    const nutritionProvider = {
      parse: jest.fn().mockResolvedValue(dragonFruit),
      estimate: jest.fn().mockResolvedValue(DEFAULT_ESTIMATE),
    };
    const service = new FoodsService(
      catalogSupabase(CATALOG),
      hangingProvider(),
      nutritionProvider as unknown as AnthropicNutritionProvider,
    );

    let finished = false;
    const pending = service.interpretDescription('100 g dragon fruit').then((result) => {
      finished = true;
      return result;
    });
    await jest.advanceTimersByTimeAsync(7_999);
    expect(finished).toBe(false);
    await jest.advanceTimersByTimeAsync(1);

    const result = interpretation(await pending);
    // Open Food Facts gave up after 8 s; the labelled estimate still had time to run.
    expect(result.components[0]).toMatchObject({ state: 'ai_estimate' });
    expect(nutritionProvider.estimate).toHaveBeenCalledTimes(1);
  });

  it('gives up on a part when the budget runs out, rather than keeping the app waiting', async () => {
    jest.useFakeTimers();
    const nutritionProvider = {
      // The parser alone takes 26 of the 30 seconds.
      parse: jest.fn(
        () => new Promise((resolve) => setTimeout(() => resolve(dragonFruit), 26_000)),
      ),
      estimate: jest.fn().mockResolvedValue(DEFAULT_ESTIMATE),
    };
    const service = new FoodsService(
      catalogSupabase(CATALOG),
      hangingProvider(),
      nutritionProvider as unknown as AnthropicNutritionProvider,
    );

    const pending = service.interpretDescription('100 g dragon fruit');
    await jest.advanceTimersByTimeAsync(30_000);

    const result = interpretation(await pending);
    expect(result.components[0]).toMatchObject({
      state: 'not_found',
      reason: 'This took too long to look up. Please try again.',
    });
    expect(nutritionProvider.estimate).not.toHaveBeenCalled();
  });
});

describe('FoodsService: a "how much?" question is a missing amount, not a missing food', () => {
  it("asks for the amount of the named food, rather than returning the parser's question", async () => {
    const { service, nutritionProvider } = interpreter({
      clarification: 'How much chicken breast did you eat?',
      preparation: null,
      main: null,
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('chicken breast'));

    expect(nutritionProvider.estimate).not.toHaveBeenCalled();
    expect(result.components[0]).toMatchObject({
      state: 'needs_quantity',
      request: { name: 'chicken breast', quantity: null },
    });
  });

  it('strips a leading amount the parser did not keep, before searching', async () => {
    const { service } = interpreter({
      clarification: 'How much did you have?',
      preparation: null,
      main: null,
      addedIngredients: [],
    });

    const result = interpretation(await service.interpretDescription('100 g potato'));

    expect(result.components[0]?.request).toMatchObject({ name: 'potato', term: 'potato' });
  });
});
