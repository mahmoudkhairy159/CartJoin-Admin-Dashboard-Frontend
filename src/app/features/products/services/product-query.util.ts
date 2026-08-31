import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort } from '@shared/utils/list-query';
import { PRODUCT_SORTABLE_COLUMNS, ProductListQuery } from '../models/product-filters.model';

export function productSortParams(
  sort: ListQuerySort | undefined,
): Record<string, QueryParamValue> {
  if (!sort || !(PRODUCT_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

export function productListParams(query: ProductListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    tenantId: query.tenantId,
    vendorId: query.vendorId,
    brandId: query.brandId,
    categoryId: query.categoryId,
    status: query.status,
    type: query.type,
    isFeatured: query.isFeatured,
    ...productSortParams(query.sort),
  };
}
