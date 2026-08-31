import { FilterSpec, ListQuery, positiveIntegerQueryValue } from '@shared/utils/list-query';
import { QueryParamValue } from '@core/api/query-params.util';
import { FlashSaleStatus } from '@domain/enums/flash-sale-status';

export interface FlashSaleFilters {
  tenantId?: number;
  status?: FlashSaleStatus;
}

export type FlashSaleListQuery = ListQuery<FlashSaleFilters>;
export const FLASH_SALE_FILTER_SPEC: FilterSpec<FlashSaleFilters> = {
  tenantId: positiveIntegerQueryValue,
  status: (value) => positiveIntegerQueryValue(value) as FlashSaleStatus | undefined,
};

export function flashSaleListParams(query: FlashSaleListQuery): Record<string, QueryParamValue> {
  return {
    search: query.search,
    page: query.page,
    per_page: query.per_page,
    sortBy: query.sort?.field,
    sortDirection: query.sort?.direction,
    tenantId: query.tenantId,
    status: query.status,
  };
}
