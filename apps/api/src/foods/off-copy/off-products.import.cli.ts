// CLI: copies Open Food Facts' products -- those sold in Canada, and those sold in the US that
// someone has scanned (COPY_RULE) -- from its daily CSV export into off_products through the
// service role (see off-export.ts and the migration
// 20270109100000_open_food_facts_copy.sql), records the run in nutrition_import_runs, and removes
// what the export no longer has. Scans then find those products in Progresso's own database.
//
// Usage (after `npm run build`), from apps/api, with the service-role key in the environment:
//   node --env-file=.env dist/foods/off-copy/off-products.import.cli.js <export.csv.gz | export.csv> [--dry-run]
// The export: https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz
// (about 1.5 GB, updated daily). --dry-run reads and counts everything and writes nothing.
//
// Running it again is safe: products are upserted by barcode, and only rows from older exports
// are removed, after the whole new export is in.

import { createReadStream, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { columnsOf, COPY_RULE, copyRowFrom, type CopyRow, type Skipped } from './off-export';

const BATCH_SIZE = 1000;
const SOURCE = 'Open Food Facts';

async function* exportLines(file: string): AsyncGenerator<string> {
  const raw = createReadStream(file);
  const input = file.endsWith('.gz') ? raw.pipe(createGunzip()) : raw;
  yield* createInterface({ input, crlfDelay: Infinity });
}

async function run(file: string, dryRun: boolean): Promise<void> {
  // The export is the day it was written; its file's date stands for it.
  const exportDate = statSync(file).mtime.toISOString().slice(0, 10);
  const client: SupabaseClient | null = dryRun ? null : serviceClient();

  let runId: string | null = null;
  if (client) {
    const { data, error } = await client
      .from('nutrition_import_runs')
      .insert({
        source: SOURCE,
        data_version: `CSV export ${exportDate}`,
        licence: 'odbl',
        row_count: 0,
        notes: JSON.stringify({ rule: COPY_RULE }),
      })
      .select('id')
      .single();
    if (error) throw new Error(`Could not record the import run: ${error.message}`);
    runId = (data as { id: string }).id;
  }

  let columns: Map<string, number> | null = null;
  const skipped: Record<Skipped, number> = {
    not_sold_here: 0,
    not_a_barcode: 0,
    incomplete: 0,
    out_of_range: 0,
    malformed: 0,
  };
  // One row a barcode: the export can list a code twice; the later line wins.
  let batch = new Map<string, CopyRow>();
  let copied = 0;
  let missingAMacro = 0;

  const flush = async () => {
    if (batch.size === 0) return;
    const rows = [...batch.values()];
    batch = new Map();
    copied += rows.length;
    if (!client) return;
    const { error } = await client.from('off_products').upsert(rows, { onConflict: 'barcode' });
    if (error) throw new Error(`Copying products failed: ${error.message}`);
  };

  for await (const line of exportLines(file)) {
    if (columns === null) {
      columns = columnsOf(line);
      for (const needed of ['code', 'product_name', 'countries_tags', 'energy-kcal_100g']) {
        if (!columns.has(needed)) throw new Error(`The export has no ${needed} column`);
      }
      continue;
    }
    if (line.trim() === '') continue;
    const row = copyRowFrom(line, columns, exportDate);
    if (typeof row === 'string') {
      skipped[row] += 1;
      continue;
    }
    if (row.protein_g === null || row.carbs_g === null || row.fat_g === null) missingAMacro += 1;
    batch.set(row.barcode, row);
    if (batch.size >= BATCH_SIZE) {
      await flush();
      if (copied % 50_000 < BATCH_SIZE) console.log(`${copied} copied...`);
    }
  }
  await flush();
  if (columns === null) throw new Error(`${file} is empty`);

  if (client && runId) {
    // Only once the whole export is in: what it no longer has goes.
    const { count, error } = await client
      .from('off_products')
      .delete({ count: 'exact' })
      .lt('export_date', exportDate);
    if (error)
      throw new Error(`Removing products the export no longer has failed: ${error.message}`);
    await client
      .from('nutrition_import_runs')
      .update({
        row_count: copied,
        finished_at: new Date().toISOString(),
        notes: JSON.stringify({
          rule: COPY_RULE,
          skipped,
          missingAMacro,
          removed: count,
        }),
      })
      .eq('id', runId);
  }

  console.log(
    `${SOURCE} export ${exportDate}: ${copied} products ${dryRun ? 'would be ' : ''}copied` +
      ` (${missingAMacro} without one of protein, carbs or fat), skipped ${JSON.stringify(skipped)}`,
  );
}

function serviceClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  return createClient(url, key, { auth: { persistSession: false } });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const file = args.find((arg) => !arg.startsWith('--'));
  if (!file) {
    console.error('Usage: off-products.import.cli.js <export.csv.gz | export.csv> [--dry-run]');
    process.exit(2);
  }
  await run(file, dryRun);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
