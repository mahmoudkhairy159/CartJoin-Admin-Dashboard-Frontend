import type { ImageSource } from '@cartjoin/dashboard-core/image';
import { TranslationMap } from '@shared/utils/translations';
import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';
import { WeightUnit } from '@domain/enums/weight-unit';

/**
 * `ProductTranslation` fields — `Modules/Product/App/Models/Product.php`
 * `$translatedAttributes`. Unlike Brands, BOTH slugs are client-writable
 * here: the per-locale `{locale}.slug` and the top-level `products.slug`
 * (auto-suffixed on collision, Constraint 5).
 */
interface ProductTranslationFields {
  name: string | null;
  slug: string | null;
  description: string | null;
}

type ProductTranslations = TranslationMap<ProductTranslationFields>;

interface ProductTenantSummary {
  id: number;
  name: string;
  code: string;
}

/** `vendor` summary (`whenLoaded`): id + active-locale name. */
interface ProductVendorSummary {
  id: number;
  name?: string | null;
}

interface ProductBrandSummary {
  id: number;
  name: string;
}

/**
 * One row shape for list **and** detail — both resolve to `ProductResource`.
 * `tenant`, `vendor` and `brand` are eager-loaded on index AND show, so the
 * owning-tenant column needs no client-side join (unlike Brands/Categories).
 * `is_featured` arrives as a JSON boolean — the one 0|1 column re-cast by the
 * resource. `categories` is a complete show-only summary collection.
 */
export interface Product {
  id: number;
  tenant_id: number;
  vendor_id: number | null;
  brand_id: number | null;
  type: ProductType;
  type_label?: string;
  status: ProductStatus;
  status_label?: string;
  sku: string | null;
  slug: string | null;
  image_url: string | null;
  image_variants?: readonly ImageSource[];
  /** Boolean, NOT 0|1 — re-cast by the resource. */
  is_featured: boolean;
  weight_unit?: WeightUnit | null;
  published_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  /** Active-locale translated name (Astrotomic accessor). */
  name?: string | null;
  tenant?: ProductTenantSummary;
  vendor?: ProductVendorSummary;
  brand?: ProductBrandSummary;
  /** Complete set on index and show; `primary` mirrors the pivot flag. */
  categories?: ProductCategorySummary[];
  /** Gallery rows (show only, eager-loaded): primary first by sort_order. */
  images?: ProductImageSummary[];
  /** Variant matrix (show only, eager-loaded) — read-only on this surface. */
  variants?: ProductVariantSummary[];
  translations?: ProductTranslations;
}

interface ProductImageSummary {
  id: number;
  url: string | null;
  image_variants?: readonly ImageSource[];
  alt_text: string | null;
  is_primary: boolean;
  sort_order: number | null;
}

export interface ProductVariantSummary {
  id: number;
  sku: string | null;
  name: string | null;
  price: string | null;
  compare_at_price: string | null;
  cost_price: string | null;
  weight: string | null;
  image_url: string | null;
  is_active: boolean;
  sort_order: number | null;
}

interface ProductCategorySummary {
  id: number;
  name: string | null;
  primary: boolean;
}

interface ProductLocalePayload {
  name: string;
  slug?: string | null;
  description?: string | null;
}

/**
 * `tenant_id` is required on create (admin carve-out, plan §5.1) and absent
 * on update — `UpdateProductRequest` has no rule, so it is silently dropped.
 * `brand_id`/`vendor_id`/`is_featured` etc. are NOT writable from this
 * surface (Constraint 2) — never render inputs for them.
 */
export interface ProductCreatePayload {
  tenant_id: number;
  type?: ProductType;
  status?: ProductStatus;
  sku?: string | null;
  slug?: string | null;
  weight_unit?: WeightUnit;
  /**
   * Category ids; the first becomes the primary category. Omitted on update
   * leaves the pivot alone, an empty array clears it (PROD-OPEN-3).
   */
  categories?: number[];
  /**
   * Direct multipart uploads, not presigned-S3 keys: `image` replaces the
   * cover column, `images[]` appends gallery rows — both handled server-side
   * by ProductService/ProductMediaInputHandler on store and update.
   */
  image?: File;
  images?: File[];
  en: ProductLocalePayload;
  ar: ProductLocalePayload;
}

export type ProductUpdatePayload = Omit<ProductCreatePayload, 'tenant_id'>;
