import { FlashSaleStatus } from '@domain/enums/flash-sale-status';
import { TranslationMap } from '@shared/utils/translations';

interface FlashSaleTranslationFields {
  name: string | null;
  slug: string | null;
  description: string | null;
}

type FlashSaleTranslations = TranslationMap<FlashSaleTranslationFields>;

/**
 * `FlashSaleResource` — one shape for list and detail. `tenant` is eager-loaded
 * on index AND show. `products_count` arrives via `whenCounted` on index.
 * The translatable fields are locale-keyed maps (`name` accessor is the
 * active-locale string on read; writes take `{en, ar}` object form per
 * `UpdateFlashSaleRequest`).
 */
export interface FlashSaleProduct {
  id: number;
  variant_id: number;
  product_id: number | null;
  product_name: string | null;
  sale_price: string;
  stock_limit: number | null;
  sold_count: number;
}

export interface FlashSale {
  id: number;
  tenant_id: number;
  /** Active-locale projection from the Astrotomic accessor. */
  name?: string | null;
  slug?: string | null;
  description?: string | null;
  status: FlashSaleStatus;
  phase?: 'draft' | 'scheduled' | 'active' | 'ended' | 'cancelled' | 'archived';
  status_label?: string;
  starts_at: string | null;
  ends_at: string | null;
  image_url: string | null;
  created_at: string | null;
  updated_at: string | null;
  tenant?: { id: number; name: string | null; code?: string | null } | null;
  products_count?: number | null;
  products?: FlashSaleProduct[];
  translations?: FlashSaleTranslations;
}

/**
 * Write payload — every field `sometimes`; locale bags are `{locale}.{field}`
 * shaped (matching `UpdateFlashSaleRequest`), name required when a locale is sent.
 */
interface FlashSaleLocalePayload {
  name: string;
  description?: string | null;
}

export interface FlashSaleUpdatePayload {
  starts_at?: string | null;
  ends_at?: string | null;
  image?: File;
  en?: FlashSaleLocalePayload;
  ar?: FlashSaleLocalePayload;
}
