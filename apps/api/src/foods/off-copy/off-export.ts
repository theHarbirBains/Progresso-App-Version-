import type { NormalizedFood } from '../food-provider.interface';
import { barcodeKey } from '../barcodes';
import {
  normalizeProduct,
  type OffNutriments,
  type OffProduct,
} from '../providers/open-food-facts.provider';

// Open Food Facts' daily CSV export (static.openfoodfacts.org/data/en.openfoodfacts.org.products
// .csv.gz: tab-separated, one product a line, its figures per 100 g) read into Progresso's copy of
// it, off_products. Each row goes through the very normalizer a live lookup uses, so a product
// from the copy is exactly what Open Food Facts' API would have given (the export has no
// per-serving figures; the normalizer scales the per-100 g ones to the serving, as it does for a
// live product without them).

/**
 * Which products are copied (Harbir's call, 2026-12-04): every one sold in Canada, and those sold
 * in the US that someone has scanned in Open Food Facts' own app -- about 260,000 of its products,
 * some 125 MB. Anything else is still looked up live.
 */
export const COPY_RULE = 'Sold in Canada, or sold in the US and scanned at least once';

/** Whether a product's countries and scans put it in the copy (COPY_RULE). */
export function isCopied(countriesTags: string, uniqueScans: string): boolean {
  const tags = countriesTags.split(',').map((tag) => tag.trim());
  if (tags.includes('en:canada')) return true;
  return tags.includes('en:united-states') && Number(uniqueScans) > 0;
}

// A barcode as packaging prints one: EAN-8, UPC-A, EAN-13 or GTIN-14 (Open Food Facts also has
// shop codes and made-up ones, which no scan reads).
const GTIN = /^\d{8}$|^\d{12,14}$/;
const MAX_NAME_LENGTH = 300;

// What public.foods' columns hold (numeric(8,2), numeric(7,2), numeric(6,2)): a product beyond
// them couldn't be cached for logging, so it isn't copied either -- it's a figure typed wrong.
const MAX_SERVING = 999_999;
const MAX_CALORIES = 99_999;
const MAX_MACRO = 9_999;

/** One product as off_products keeps it. */
export interface CopyRow {
  barcode: string;
  barcode_key: string;
  name: string;
  brand: string | null;
  image_url: string | null;
  serving_size: number;
  serving_unit: string;
  serving_label: string | null;
  calories: number;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  micronutrients: Record<string, number> | null;
  last_modified: string | null;
  export_date: string;
}

/** Why a row of the export wasn't copied, counted for the import's report. */
export type Skipped =
  'not_sold_here' | 'not_a_barcode' | 'incomplete' | 'out_of_range' | 'malformed';

/**
 * Text Postgres can store: some of Open Food Facts' entries hold a NUL, other control characters
 * or half a surrogate pair, which text and jsonb refuse ("unsupported Unicode escape sequence") --
 * the NUL and half-pairs dropped, the controls a space.
 */
export function storableText(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0) continue;
    if (code < 0x20 || code === 0x7f) {
      out += ' ';
    } else if (code >= 0xd800 && code <= 0xdbff) {
      // A high half: kept only with the low half after it.
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += text.slice(i, i + 2);
        i += 1;
      }
    } else if (code < 0xdc00 || code > 0xdfff) {
      out += text[i];
    }
  }
  return out;
}

/** The export's header, as the column index of each name. */
export function columnsOf(headerLine: string): Map<string, number> {
  return new Map(headerLine.split('\t').map((name, index) => [name.trim(), index]));
}

/**
 * One line of the export, as the row to copy -- or why it isn't copied: not one COPY_RULE takes,
 * no barcode a scan reads, nothing usable (no name or energy, as for a live lookup), or a figure
 * past what a food can hold.
 */
export function copyRowFrom(
  line: string,
  columns: Map<string, number>,
  exportDate: string,
): CopyRow | Skipped {
  const cells = line.split('\t');
  if (cells.length < columns.size) return 'malformed';
  const cell = (name: string) => {
    const index = columns.get(name);
    return index === undefined ? '' : storableText(cells[index] ?? '').trim();
  };

  if (!isCopied(cell('countries_tags'), cell('unique_scans_n'))) return 'not_sold_here';
  const code = cell('code');
  if (!GTIN.test(code)) return 'not_a_barcode';

  const food = normalizeProduct(offProductFrom(code, cell, columns));
  if (!food || food.calories === null) return 'incomplete';
  if (!withinRange(food, food.calories)) return 'out_of_range';

  const modified = Number(cell('last_modified_t'));
  return {
    barcode: code,
    barcode_key: barcodeKey(code),
    name: food.name.slice(0, MAX_NAME_LENGTH),
    brand: food.brand,
    image_url: food.imageUrl,
    serving_size: round2(food.servingSize),
    serving_unit: food.servingUnit,
    serving_label: food.servingLabel ?? null,
    calories: round2(food.calories),
    protein_g: roundOrNull(food.proteinG),
    carbs_g: roundOrNull(food.carbsG),
    fat_g: roundOrNull(food.fatG),
    micronutrients: food.micronutrients ?? null,
    last_modified:
      Number.isFinite(modified) && modified > 0 ? new Date(modified * 1000).toISOString() : null,
    export_date: exportDate,
  };
}

/** A copied product as the rest of Progresso takes it: exactly a live lookup's shape. */
export function foodFromCopyRow(row: {
  barcode: string;
  name: string;
  brand: string | null;
  image_url: string | null;
  serving_size: number | string;
  serving_unit: string;
  serving_label: string | null;
  calories: number | string;
  protein_g: number | string | null;
  carbs_g: number | string | null;
  fat_g: number | string | null;
  micronutrients: Record<string, number> | null;
}): NormalizedFood {
  return {
    provider: 'open_food_facts',
    providerFoodId: row.barcode,
    barcode: row.barcode,
    name: row.name,
    brand: row.brand,
    imageUrl: row.image_url,
    servingSize: Number(row.serving_size),
    servingUnit: row.serving_unit,
    servingLabel: row.serving_label,
    calories: Number(row.calories),
    proteinG: row.protein_g === null ? null : Number(row.protein_g),
    carbsG: row.carbs_g === null ? null : Number(row.carbs_g),
    fatG: row.fat_g === null ? null : Number(row.fat_g),
    micronutrients: row.micronutrients,
  };
}

/**
 * What the serving's figure is in, read from Open Food Facts' own wording of it (the export
 * leaves out serving_quantity_unit): millilitres when the amount it worked the serving out from
 * is a volume ("1 bottle (414 ml)", "33 cl"), else grams -- as Open Food Facts decides it.
 */
export function servingUnitFrom(servingSize: string, servingQuantity: number | null): 'g' | 'ml' {
  if (servingQuantity === null) return 'g';
  const amounts = servingSize.matchAll(/(\d+(?:[.,]\d+)?)\s*(ml|cl|dl|l|g|kg|oz)\b/gi);
  for (const [, figure, unit] of amounts) {
    const value = Number(figure!.replace(',', '.'));
    const lower = unit!.toLowerCase();
    const inMl =
      lower === 'ml'
        ? value
        : lower === 'cl'
          ? value * 10
          : lower === 'dl'
            ? value * 100
            : lower === 'l'
              ? value * 1000
              : null;
    if (inMl !== null && Math.abs(inMl - servingQuantity) < 0.01) return 'ml';
  }
  return 'g';
}

function offProductFrom(
  code: string,
  cell: (name: string) => string,
  columns: Map<string, number>,
): OffProduct {
  const nutriments: OffNutriments = {};
  for (const name of columns.keys()) {
    if (!name.endsWith('_100g')) continue;
    const value = cell(name);
    if (value !== '') nutriments[name] = value;
  }
  const servingSize = cell('serving_size');
  const servingQuantity = Number(cell('serving_quantity'));
  const quantity =
    cell('serving_quantity') !== '' && Number.isFinite(servingQuantity) ? servingQuantity : null;
  return {
    code,
    product_name: cell('product_name'),
    brands: cell('brands'),
    serving_size: servingSize,
    serving_quantity: quantity ?? undefined,
    serving_quantity_unit: servingUnitFrom(servingSize, quantity),
    nutriments,
    image_front_url: cell('image_url'),
  };
}

function withinRange(food: NormalizedFood, calories: number): boolean {
  const macros = [food.proteinG, food.carbsG, food.fatG].filter((g): g is number => g !== null);
  return (
    food.servingSize > 0 &&
    food.servingSize <= MAX_SERVING &&
    calories >= 0 &&
    calories <= MAX_CALORIES &&
    macros.every((g) => g >= 0 && g <= MAX_MACRO)
  );
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundOrNull(value: number | null): number | null {
  return value === null ? null : round2(value);
}
