import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';
import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';

/**
 * The scalar keys `ProductController::indexFilters()` whitelists that the URL
 * pipeline can carry: `search` (base) plus `status`, `type`, `tenantId`,
 * `vendorId`, `brandId`, `categoryId`, `isFeatured`. All nine whitelisted keys
 * are implemented in `ProductFilter` (no dead keys), but `dateRange` needs a
 * two-element array and stays unexposed until a shared date-pair control
 * exists (same decision as categories/brands/taxes).
 */
export interface ProductFilters {
  tenantId: number;
  vendorId: number;
  brandId: number;
  categoryId: number;
  status: ProductStatus;
  type: ProductType;
  isFeatured: 0 | 1;
}

export const enumQueryValue =
  <T extends number>(values: readonly T[]) =>
  (raw: unknown): T | undefined => {
    const parsed = positiveIntegerQueryValue(raw);
    return (values as readonly unknown[]).includes(parsed) ? (parsed as T) : undefined;
  };

export const PRODUCT_FILTER_SPEC: FilterSpec<ProductFilters> = {
  tenantId: positiveIntegerQueryValue,
  vendorId: positiveIntegerQueryValue,
  brandId: positiveIntegerQueryValue,
  categoryId: positiveIntegerQueryValue,
  status: enumQueryValue<ProductStatus>([
    1,
    2,
    3,
    4,
    5, // ProductStatusValues, spelled via literals for the spec type
  ] as ProductStatus[]),
  type: enumQueryValue<ProductType>([1, 2] as ProductType[]),
  isFeatured: zeroOrOneQueryValue,
};

export type ProductListQuery = ListQuery<ProductFilters>;

/**
 * Mirrors the default `indexSortableColumns()` allowlist — only `id`,
 * `created_at`, `updated_at` are sortable; anything else silently degrades to
 * `created_at` server-side (Constraint 8).
 */
export const PRODUCT_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;
