-- A copy of Open Food Facts' products (Harbir's call, 2026-12-04), so Scan Barcode finds a product
-- in Progresso's own database: at once, for everyone, and when Open Food Facts is slow, down or
-- refusing. Open Food Facts allows 15 product lookups a minute for each IP address, and every
-- Progresso scan comes from the one API server, so a live lookup alone left most scans refused
-- ("Product not found") once a few were made in a minute. Open Food Facts asks apps with traffic
-- to work from its daily export instead; this is that.
--
-- Filled by the API's importer (apps/api/src/foods/off-copy, from the daily CSV export: products
-- sold in Canada or the US with a name, a barcode and an energy figure, normalized exactly as a
-- live lookup is) and read only by the API, through the service role -- no client access. A scan
-- found here is cached into public.foods as Open Food Facts' product, as a live lookup's is.
-- Open Food Facts' data is under the Open Database Licence (ODbL); every product from it is
-- credited to Open Food Facts where it's shown.

create table public.off_products (
  -- The code as Open Food Facts keeps it (usually 13 digits) -- the product's id there.
  barcode text primary key check (barcode ~ '^[0-9]{8}$|^[0-9]{12,14}$'),
  -- Its digits without leading zeros, so a 12-digit UPC-A, the 13-digit EAN-13 and a 14-digit
  -- GTIN of one product all find it.
  barcode_key text not null check (barcode_key ~ '^[1-9][0-9]*$'),
  name text not null check (char_length(name) between 1 and 300),
  brand text,
  image_url text,
  -- As public.foods holds them, so a copied product always caches.
  serving_size numeric(8, 2) not null check (serving_size > 0),
  serving_unit text not null check (serving_unit in ('g', 'ml')),
  serving_label text,
  calories numeric(7, 2) not null check (calories >= 0),
  -- Null where Open Food Facts gives no figure -- never a made-up 0.
  protein_g numeric(6, 2) check (protein_g >= 0),
  carbs_g numeric(6, 2) check (carbs_g >= 0),
  fat_g numeric(6, 2) check (fat_g >= 0),
  micronutrients jsonb,
  -- When Open Food Facts last changed it, and the export it was copied from.
  last_modified timestamptz,
  export_date date not null,
  imported_at timestamptz not null default now()
);

create index off_products_barcode_key_idx on public.off_products (barcode_key);
-- The importer clears what a newer export no longer has.
create index off_products_export_date_idx on public.off_products (export_date);

alter table public.off_products enable row level security;
-- No policies: only the service role (the importer and the API) reads or writes it.
revoke all on public.off_products from anon, authenticated;
