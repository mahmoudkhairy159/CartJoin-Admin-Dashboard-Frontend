import { convertToParamMap } from '@angular/router';

import { readListQuery, toListQueryParams } from './list-query';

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
});
