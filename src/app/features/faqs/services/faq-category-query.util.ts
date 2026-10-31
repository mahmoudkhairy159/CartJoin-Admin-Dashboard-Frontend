import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort } from '@shared/utils/list-query';
import {
  FAQ_CATEGORY_SORTABLE_COLUMNS,
  FaqCategoryListQuery,
} from '../models/faq-category-filters.model';

/** Dropdown page size: the backend list-dropdown route has no server default. */
export const FAQ_CATEGORY_DROPDOWN_PAGE_SIZE = 100;

function faqCategorySortParams(sort: ListQuerySort | undefined): Record<string, QueryParamValue> {
  if (!sort || !(FAQ_CATEGORY_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

export function faqCategoryListParams(
  query: FaqCategoryListQuery,
): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    tenantId: query.tenantId,
    isActive: query.isActive,
    ...faqCategorySortParams(query.sort),
  };
}
