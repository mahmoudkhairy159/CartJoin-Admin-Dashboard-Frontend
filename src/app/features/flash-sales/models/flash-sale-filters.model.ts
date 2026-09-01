import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';
import { FlashSaleStatus } from '@domain/enums/flash-sale-status';

/** Whitelisted scalars: `search` (base), `tenantId`, `status`. */
export interface FlashSaleFilters {
  tenantId: number;
  status: FlashSaleStatus;
}

export const flashSaleStatusQueryValue = (raw: unknown): FlashSaleStatus | undefined => {
  const parsed = positiveIntegerQueryValue(raw);
  return [1, 2, 3, 4].includes(parsed ?? 0) ? (parsed as FlashSaleStatus) : undefined;
};

export const FLASH_SALE_FILTER_SPEC: FilterSpec<FlashSaleFilters> = {
  tenantId: positiveIntegerQueryValue,
  status: flashSaleStatusQueryValue,
};

export type FlashSaleListQuery = ListQuery<FlashSaleFilters>;

export const FLASH_SALE_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;
