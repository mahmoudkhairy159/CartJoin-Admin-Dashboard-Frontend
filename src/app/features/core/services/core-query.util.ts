import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort } from '@shared/utils/list-query';
import { ColorDropdownQuery, ColorListQuery } from '../models/color.models';
import { TagDropdownQuery, TagListQuery } from '../models/tag.models';

export const CORE_DROPDOWN_PAGE_SIZE = 100;
export const TAG_SORTABLE_COLUMNS = ['id', 'created_at', 'updated_at'] as const;

export function tagSortParams(sort: ListQuerySort | undefined): Record<string, QueryParamValue> {
  if (!sort || !(TAG_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

export function tagListParams(query: TagListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    search: query.search,
    isActive: query.isActive,
    ...tagSortParams(query.sort),
  };
}

export function tagDropdownParams(query: TagDropdownQuery): Record<string, QueryParamValue> {
  return {
    search: query.search,
    isActive: query.isActive,
    per_page: query.per_page ?? CORE_DROPDOWN_PAGE_SIZE,
  };
}

export function colorListParams(query: ColorListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page,
    per_page: query.per_page,
    title: query.title ?? query.search,
    code: query.code,
  };
}

export function colorDropdownParams(query: ColorDropdownQuery): Record<string, QueryParamValue> {
  return {
    title: query.title,
    code: query.code,
    per_page: query.per_page ?? CORE_DROPDOWN_PAGE_SIZE,
  };
}
