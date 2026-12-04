import { Injectable, Logger } from '@nestjs/common';
import {
  FoodProviderUnavailable,
  type FoodProvider,
  type FoodSearchResult,
  type NormalizedFood,
} from '../food-provider.interface';
import { OPEN_FOOD_FACTS_MICRONUTRIENTS } from '../micronutrient-fields.generated';
import { RequestBudget } from './request-budget';

// Canada-scoped subdomain (rather than world.openfoodfacts.org) so search
// ranking favours products actually tagged/sold in Canada -- Progresso's
// primary market -- while still falling back to the full global database
// for anything not specifically tagged, per Open Food Facts' own documented
// country-subdomain convention. No API key: OFF's read/search API is open,
// but they ask every integration to identify itself with a descriptive
// User-Agent (see USER_AGENT below) rather than the default HTTP client one.
const BASE_URL = 'https://ca.openfoodfacts.org';
const USER_AGENT = 'Progresso/1.0 (fitness and nutrition app; contact via app support)';
const SEARCH_FIELDS =
  'code,product_name,brands,serving_size,serving_quantity,serving_quantity_unit,nutriments,image_front_url';
const REQUEST_TIMEOUT_MS = 8000;
// foods.serving_label's own limit.
const MAX_SERVING_LABEL_LENGTH = 80;
const RETRY_DELAY_MS = 400;
// Open Food Facts' published limits (openfoodfacts.github.io/openfoodfacts-server/api, December
// 2026): 15 product reads and 10 searches a minute for each IP address, past which it refuses
// (429) and may ban the address. Every user's lookups come from this server, so it keeps under
// them itself, with room to spare: over budget, Open Food Facts isn't asked at all.
export const PRODUCT_READS_PER_MINUTE = 12;
export const SEARCHES_PER_MINUTE = 8;
// How long to leave it alone after a refusal that doesn't say (it says 60 s).
const DEFAULT_RETRY_AFTER_MS = 60_000;
// A label's energy in kilojoules, as kilocalories (the thermochemical calorie labels use).
const KJ_PER_KCAL = 4.184;

export interface OffNutriments {
  [key: string]: unknown;
}

export interface OffProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: string | number;
  /** What serving_quantity is in: "g", or "ml" for a drink. */
  serving_quantity_unit?: string;
  nutriments?: OffNutriments;
  image_front_url?: string;
}

interface OffSearchResponse {
  products?: OffProduct[];
  count?: number;
  page?: number;
  page_size?: number;
}

interface OffProductResponse {
  status?: number;
  product?: OffProduct;
}

function toFiniteNumber(value: unknown): number | null {
  const num = typeof value === 'string' ? Number(value) : value;
  return typeof num === 'number' && Number.isFinite(num) ? num : null;
}

/**
 * One nutrient, resolved against whichever basis this product actually has
 * structured data for -- never a guess. When the product has a real
 * (grams) serving_quantity, the "_serving" field (already scoped to that
 * serving by OFF) is used first; if that specific nutrient is missing but
 * the per-100g figure exists, it's scaled by the real serving_quantity --
 * a unit conversion of the provider's own data, not an invented value. With
 * no structured serving_quantity at all, servingSizeG is 100 (see below),
 * so the same scaling collapses to "use the per-100g figure as-is".
 */
function pickNutrient(
  nutriments: OffNutriments | undefined,
  key: string,
  hasStructuredServing: boolean,
  servingSizeG: number,
): number | null {
  if (!nutriments) return null;
  if (hasStructuredServing) {
    const perServing = toFiniteNumber(nutriments[`${key}_serving`]);
    if (perServing !== null) return perServing;
  }
  const per100g = toFiniteNumber(nutriments[`${key}_100g`]);
  if (per100g === null) return null;
  return Math.round(per100g * (servingSizeG / 100) * 100) / 100;
}

/**
 * The product's micronutrients for its serving, in each nutrient's unit (Open Food Facts keeps
 * masses in grams), on the same basis as its other figures: the per-serving field first, else the
 * per-100 g one scaled to the serving. Only real figures: a 0 counts only for what a nutrition
 * label must declare (sodium, fibre, the fats, cholesterol, potassium, calcium, iron) -- elsewhere
 * a 0 is a field left at 0 and is read as unknown -- and vitamins A, D and E and folate aren't
 * read at all (OPEN_FOOD_FACTS_MICRONUTRIENTS). Null when there are none.
 */
export function pickMicronutrients(
  nutriments: OffNutriments | undefined,
  hasStructuredServing: boolean,
  servingSizeG: number,
): Record<string, number> | null {
  if (!nutriments) return null;
  const amounts: Record<string, number> = {};
  for (const { nutrient, key, factor, zero } of OPEN_FOOD_FACTS_MICRONUTRIENTS) {
    const perServing = hasStructuredServing ? toFiniteNumber(nutriments[`${key}_serving`]) : null;
    const per100g = toFiniteNumber(nutriments[`${key}_100g`]);
    const grams = perServing ?? (per100g === null ? null : per100g * (servingSizeG / 100));
    if (grams === null || grams < 0 || (grams === 0 && !zero)) continue;
    amounts[nutrient] = Math.round(grams * factor * 10000) / 10000;
  }
  return Object.keys(amounts).length > 0 ? amounts : null;
}

/**
 * Normalizes one Open Food Facts product into Progresso's shape, or returns
 * null if it's missing something a search result can't do without (a name,
 * a barcode/id, or any calorie figure at all) -- dropped from results
 * rather than shown as a mostly-empty product (see FoodsService, which
 * filters nulls out of the batch this returns from).
 */
export function normalizeProduct(product: OffProduct): NormalizedFood | null {
  const barcode = product.code?.trim();
  const name = product.product_name?.trim();
  if (!barcode || !name) return null;

  const structuredServing = toFiniteNumber(product.serving_quantity);
  const hasStructuredServing = structuredServing !== null && structuredServing > 0;
  const servingSize = hasStructuredServing ? (structuredServing as number) : 100;
  // A drink's serving is in millilitres; everything else, and a product without a structured
  // serving (its figures are per 100 g), in grams.
  const servingUnit =
    hasStructuredServing && product.serving_quantity_unit?.trim().toLowerCase() === 'ml'
      ? 'ml'
      : 'g';

  // Its energy in kcal, or -- for a product whose entry gives only kilojoules ("energy-kj", or
  // "energy", which Open Food Facts keeps in kJ) -- those converted, rather than dropping it.
  const kcal = pickNutrient(product.nutriments, 'energy-kcal', hasStructuredServing, servingSize);
  const kj =
    kcal === null
      ? (pickNutrient(product.nutriments, 'energy-kj', hasStructuredServing, servingSize) ??
        pickNutrient(product.nutriments, 'energy', hasStructuredServing, servingSize))
      : null;
  const calories = kcal ?? (kj === null ? null : Math.round((kj / KJ_PER_KCAL) * 100) / 100);
  if (calories === null) return null;

  const brand = product.brands?.split(',')[0]?.trim() || null;
  const imageUrl = product.image_front_url?.trim() || null;
  // OFF's own wording of the serving ("3 cookies (34 g)"). Only alongside the structured
  // serving it describes -- with none, the serving here is 100 g, which the wording isn't.
  const servingLabel = hasStructuredServing
    ? product.serving_size?.trim().slice(0, MAX_SERVING_LABEL_LENGTH) || null
    : null;

  return {
    provider: 'open_food_facts',
    providerFoodId: barcode,
    barcode,
    name,
    brand,
    imageUrl,
    servingSize,
    servingUnit,
    servingLabel,
    calories,
    proteinG: pickNutrient(product.nutriments, 'proteins', hasStructuredServing, servingSize),
    carbsG: pickNutrient(product.nutriments, 'carbohydrates', hasStructuredServing, servingSize),
    fatG: pickNutrient(product.nutriments, 'fat', hasStructuredServing, servingSize),
    micronutrients: pickMicronutrients(product.nutriments, hasStructuredServing, servingSize),
  };
}

@Injectable()
export class OpenFoodFactsProvider implements FoodProvider {
  readonly name = 'open_food_facts';
  private readonly logger = new Logger(OpenFoodFactsProvider.name);
  private readonly productReads = new RequestBudget(PRODUCT_READS_PER_MINUTE);
  private readonly searches = new RequestBudget(SEARCHES_PER_MINUTE);

  async searchFoods(query: string, page: number, pageSize: number): Promise<FoodSearchResult> {
    // The newer /api/v2/search endpoint was found unreliable (returning a
    // maintenance page) when this integration was verified against the
    // real API -- /cgi/search.pl is Open Food Facts' longer-established,
    // still fully supported search endpoint, confirmed working with this
    // exact query shape.
    const url = new URL('/cgi/search.pl', BASE_URL);
    url.searchParams.set('search_terms', query);
    url.searchParams.set('search_simple', '1');
    url.searchParams.set('action', 'process');
    url.searchParams.set('json', '1');
    // OFF's own paging is 1-indexed; every Progresso caller (mobile and
    // FoodsService) uses the existing 0-indexed convention already
    // established by fetchFoods/searchDefaultFoods.
    url.searchParams.set('page', String(page + 1));
    url.searchParams.set('page_size', String(pageSize));
    url.searchParams.set('fields', SEARCH_FIELDS);

    const response = await this.request(url, this.searches);
    if (!response?.ok) return { foods: [], hasMore: false };

    const body = (await response.json()) as OffSearchResponse;
    const products = body.products ?? [];
    const foods = products
      .map((product) => normalizeProduct(product))
      .filter((food): food is NormalizedFood => food !== null);

    const count = body.count ?? 0;
    const hasMore = (page + 1) * pageSize < count;
    return { foods, hasMore };
  }

  async getFood(providerFoodId: string): Promise<NormalizedFood | null> {
    return this.getFoodByBarcode(providerFoodId);
  }

  // OFF has no separate non-barcode product id -- the barcode/GTIN itself
  // is the canonical product id in their system, so getFood and
  // getFoodByBarcode are the same lookup for this provider. No such product
  // is null; Open Food Facts not answering (refused, down, over the budget,
  // or a page that isn't its JSON) rejects with FoodProviderUnavailable.
  async getFoodByBarcode(barcode: string): Promise<NormalizedFood | null> {
    const url = new URL(`/api/v2/product/${encodeURIComponent(barcode)}.json`, BASE_URL);
    url.searchParams.set('fields', SEARCH_FIELDS);

    const response = await this.request(url, this.productReads);
    if (!response) throw new FoodProviderUnavailable('Open Food Facts could not be asked');
    // An unknown product: a 404 on some deployments, status 0 on others.
    if (response.status === 404) return null;

    let body: OffProductResponse;
    try {
      body = (await response.json()) as OffProductResponse;
    } catch {
      throw new FoodProviderUnavailable('Open Food Facts answered with something other than JSON');
    }
    if (body.status !== 1 || !body.product) return null;

    return normalizeProduct(body.product);
  }

  /**
   * Returns null (rather than throwing) on any network/HTTP failure -- a
   * provider outage should degrade the caller's results, not break the
   * whole request -- and without asking at all when `budget` has none left.
   * A 404 is handed back (it answers a product read: no such product). A
   * refusal (429) leaves `budget` paused for as long as Open Food Facts
   * asked. Retries once, after a short delay, on a 5xx -- verified
   * against the real API while building this integration: Open Food
   * Facts' search endpoint genuinely does return an intermittent 503 under
   * normal use (observed on roughly half of a burst of real queries), not
   * just under sustained load, so a single retry meaningfully improves
   * real-world success without masking a truly down provider (which still
   * degrades to null after the retry also fails).
   */
  private async request(url: URL, budget: RequestBudget, attempt = 0): Promise<Response | null> {
    if (!budget.take()) {
      this.logger.warn(`Open Food Facts not asked: over Progresso's own limit (${url.pathname})`);
      return null;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: controller.signal,
      });
      if (response.ok || response.status === 404) return response;
      if (response.status === 429) budget.pause(retryAfterMs(response));
      if (response.status >= 500 && attempt < 1) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        return this.request(url, budget, attempt + 1);
      }
      this.logger.warn(`Open Food Facts request failed: ${response.status} ${url.pathname}`);
      return null;
    } catch (err) {
      this.logger.warn(
        `Open Food Facts request errored: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }
}

/** A refusal's Retry-After (whole seconds), else a minute. */
function retryAfterMs(response: Response): number {
  const seconds = Number(response.headers?.get('retry-after'));
  return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : DEFAULT_RETRY_AFTER_MS;
}
