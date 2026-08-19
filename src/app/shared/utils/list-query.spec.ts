import { convertToParamMap } from '@angular/router';

import { emptyPaginated, outOfRangePageParam, readListQuery, toListQueryParams } from './list-query';

describe('list query utilities', () => {
  it('coerces page and per_page to positive integers', () => {
    const query = readListQuery(convertToParamMap({ page: '3', per_page: '25' }));

    expect(query).toEqual({ page: 3, per_page: 25 });
  });

  it('narrows isActive and blocked to numeric 0 or 1', () => {
    const query = readListQuery(convertToParamMap({ isActive: '0', blocked: '1' }));

    expect(query.isActive).toBe(0);
    expect(query.blocked).toBe(1);
  });

  it('discards invalid values instead of forwarding them', () => {
    const query = readListQuery(
      convertToParamMap({
        page: '0',
        per_page: '-1',
        isActive: 'true',
        blocked: '2',
        roleId: 'abc',
      }),
    );

    expect(query).toEqual({});
  });

  it('omits empty filters when writing query params', () => {
    const params = toListQueryParams({
      page: 1,
      per_page: 10,
      search: '',
      isActive: 0,
      blocked: undefined,
    });

    expect(params).toEqual({ page: 1, per_page: 10, isActive: 0 });
  });

  it('reads the sort from sortBy + sortDirection and discards invalid directions', () => {
    const query = readListQuery(convertToParamMap({ sortBy: 'name', sortDirection: 'asc' }));

    expect(query.sort).toEqual({ field: 'name', direction: 'asc' });

    expect(readListQuery(convertToParamMap({ sortBy: 'name', sortDirection: 'random' })).sort).toBeUndefined();
    expect(readListQuery(convertToParamMap({ sortDirection: 'asc' })).sort).toBeUndefined();
  });

  it('serializes the sort as flat sortBy + sortDirection query params', () => {
    const params = toListQueryParams({
      page: 2,
      sort: { field: 'name', direction: 'desc' },
    });

    expect(params).toEqual({ page: 2, sortBy: 'name', sortDirection: 'desc' });
  });

  it('builds an empty page that preserves the requested paging', () => {
    expect(emptyPaginated({ page: 3, per_page: 25 })).toEqual({
      items: [],
      pagination: {
        total: 0,
        per_page: 25,
        current_page: 3,
        last_page: 1,
        from: null,
        to: null,
      },
    });
  });

  it('recovers a URL page that is past last_page', () => {
    const page = emptyPaginated({ page: 9, per_page: 10 });
    page.pagination.current_page = 9;
    page.pagination.last_page = 2;
    page.pagination.total = 12;

    expect(outOfRangePageParam(page, 9)).toBe(2);
    expect(outOfRangePageParam(page, undefined)).toBeUndefined();
  });
});
