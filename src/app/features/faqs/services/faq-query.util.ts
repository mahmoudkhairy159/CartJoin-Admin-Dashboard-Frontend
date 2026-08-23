import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort } from '@shared/utils/list-query';
import { FAQ_SORTABLE_COLUMNS, FaqListQuery } from '../models/faq-filters.model';

export function faqSortParams(sort: ListQuerySort | undefined): Record<string, QueryParamValue> {
  if (!sort || !(FAQ_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

export function faqListParams(query: FaqListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    tenantId: query.tenantId,
    faqCategoryId: query.faqCategoryId,
    isActive: query.isActive,
    ...faqSortParams(query.sort),
  };
}
