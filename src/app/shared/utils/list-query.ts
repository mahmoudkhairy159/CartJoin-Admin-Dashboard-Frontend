import { ParamMap } from '@angular/router';

import { QueryParamValue } from '@core/api/query-params.util';

export interface ListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  isActive?: 0 | 1;
  roleId?: number;
  blocked?: 0 | 1;
}

export function readListQuery(paramMap: ParamMap): ListQuery {
  const query: ListQuery = {};
  const page = positiveInteger(paramMap.get('page'));
  const perPage = positiveInteger(paramMap.get('per_page'));
  const search = nonEmptyString(paramMap.get('search'));
  const isActive = zeroOrOne(paramMap.get('isActive'));
  const roleId = positiveInteger(paramMap.get('roleId'));
  const blocked = zeroOrOne(paramMap.get('blocked'));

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

  return query;
}

export function toListQueryParams(query: ListQuery): Record<string, QueryParamValue> {
  const params: Record<string, QueryParamValue> = {};

  entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      params[key] = value;
    }
  });

  return params;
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

function entries(query: ListQuery): [keyof ListQuery, ListQuery[keyof ListQuery]][] {
  return Object.entries(query) as [keyof ListQuery, ListQuery[keyof ListQuery]][];
}
