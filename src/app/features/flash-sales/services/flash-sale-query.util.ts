import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort } from '@shared/utils/list-query';
import {
  FLASH_SALE_SORTABLE_COLUMNS,
  FlashSaleListQuery,
} from '../models/flash-sale-filters.model';

export function flashSaleSortParams(
  sort: ListQuerySort | undefined,
): Record<string, QueryParamValue> {
  if (!sort || !(FLASH_SALE_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

export function flashSaleListParams(query: FlashSaleListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    tenantId: query.tenantId,
    status: query.status,
    ...flashSaleSortParams(query.sort),
  };
}
