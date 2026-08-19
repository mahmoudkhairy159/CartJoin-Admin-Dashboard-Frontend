import { ParamMap } from '@angular/router';

import { QueryParamValue } from '@core/api/query-params.util';
import { Paginated } from '@core/models/paginated.model';

/** Server-side sort state carried in the URL query as `sortBy` + `sortDirection`. */
export interface ListQuerySort {
  field: string;
  direction: 'asc' | 'desc';
}

export interface ListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  isActive?: 0 | 1;
  roleId?: number;
  blocked?: 0 | 1;
  sort?: ListQuerySort;
}

export function readListQuery(paramMap: ParamMap): ListQuery {
  const query: ListQuery = {};
  const page = positiveInteger(paramMap.get('page'));
  const perPage = positiveInteger(paramMap.get('per_page'));
  const search = nonEmptyString(paramMap.get('search'));
  const isActive = zeroOrOne(paramMap.get('isActive'));
  const roleId = positiveInteger(paramMap.get('roleId'));
  const blocked = zeroOrOne(paramMap.get('blocked'));
  const sort = readSort(paramMap);

  if (page !== undefined) {
    query.page = page;
  }
  if (perPage !== undefined) {
    query.per_page = perPage;
  }
  if (search !== undefined) {
    query.search = search;
  }
  if (isActive !== undefined) {
    query.isActive = isActive;
  }
  if (roleId !== undefined) {
    query.roleId = roleId;
  }
  if (blocked !== undefined) {
    query.blocked = blocked;
  }
  if (sort) {
    query.sort = sort;
  }

  return query;
}

export function toListQueryParams(query: ListQuery): Record<string, QueryParamValue> {
  const params: Record<string, QueryParamValue> = {};
  const { sort, ...scalars } = query;

  entries(scalars).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      params[key] = value;
    }
  });

  if (sort) {
    params['sortBy'] = sort.field;
    params['sortDirection'] = sort.direction;
  }

  return params;
}

export function emptyPaginated<T>(query: Pick<ListQuery, 'page' | 'per_page'>): Paginated<T> {
  return {
    items: [],
    pagination: {
      total: 0,
      per_page: query.per_page ?? 10,
      current_page: query.page ?? 1,
      last_page: 1,
      from: null,
      to: null,
    },
  };
}

/**
 * When the API reports a page past `last_page`, the next URL `page` value.
 * `undefined` means no recovery; `null` clears the param on an empty list.
 */
export function outOfRangePageParam(
  page: Paginated<unknown>,
  requestedPage: number | undefined,
): number | null | undefined {
  if (page.pagination.current_page <= page.pagination.last_page || !requestedPage) {
    return undefined;
  }

  return page.pagination.total === 0 ? null : Math.max(page.pagination.last_page, 1);
}

export function stringQueryValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export function positiveIntegerQueryValue(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

export function zeroOrOneQueryValue(value: unknown): 0 | 1 | undefined {
  return value === 0 || value === '0' ? 0 : value === 1 || value === '1' ? 1 : undefined;
}

function readSort(paramMap: ParamMap): ListQuerySort | undefined {
  const field = nonEmptyString(paramMap.get('sortBy'));
  const direction = paramMap.get('sortDirection');
  if (!field || (direction !== 'asc' && direction !== 'desc')) {
    return undefined;
  }

  return { field, direction };
}

function positiveInteger(value: string | null): number | undefined {
  if (value === null || value.trim() === '') {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function zeroOrOne(value: string | null): 0 | 1 | undefined {
  if (value === '0') {
    return 0;
  }
  if (value === '1') {
    return 1;
  }
  return undefined;
}

function nonEmptyString(value: string | null): string | undefined {
  const trimmed = value?.trim() ?? '';
  return trimmed ? trimmed : undefined;
}

type ListQueryScalars = Omit<ListQuery, 'sort'>;

function entries(
  query: ListQueryScalars,
): [keyof ListQueryScalars, ListQueryScalars[keyof ListQueryScalars]][] {
  return Object.entries(query) as [
    keyof ListQueryScalars,
    ListQueryScalars[keyof ListQueryScalars],
  ][];
}
