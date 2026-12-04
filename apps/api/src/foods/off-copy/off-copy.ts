import { Logger } from '@nestjs/common';
import type { SupabaseService } from '../../supabase/supabase.service';
import type { NormalizedFood } from '../food-provider.interface';
import { barcodeKey } from '../barcodes';
import { foodFromCopyRow } from './off-export';

const COLUMNS =
  'barcode, name, brand, image_url, serving_size, serving_unit, serving_label, calories, protein_g, carbs_g, fat_g, micronutrients';

/**
 * Progresso's copy of Open Food Facts (off_products, filled from its daily export): a scanned
 * product found without asking Open Food Facts, so with no limit and when it's down.
 */
export class OpenFoodFactsCopy {
  private readonly logger = new Logger(OpenFoodFactsCopy.name);

  constructor(private readonly supabaseService: SupabaseService) {}

  /**
   * The product with this barcode, written any of its ways (UPC-A, EAN-13, GTIN-14) -- of two
   * entries for one code, the one Open Food Facts changed last. Null when the copy hasn't it, or
   * can't be read (a scan then asks Open Food Facts itself).
   */
  async find(barcode: string): Promise<NormalizedFood | null> {
    const key = barcodeKey(barcode);
    if (!key) return null;
    const { data, error } = await this.supabaseService
      .getClient()
      .from('off_products')
      .select(COLUMNS)
      .eq('barcode_key', key)
      .order('last_modified', { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      this.logger.warn(`Open Food Facts copy couldn't be read: ${error.message}`);
      return null;
    }
    return data ? foodFromCopyRow(data) : null;
  }
}
