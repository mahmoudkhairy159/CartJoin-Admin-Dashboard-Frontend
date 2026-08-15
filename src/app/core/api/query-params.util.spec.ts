import { toQueryParams } from './query-params.util';

describe('toQueryParams', () => {
  it('serializes filters and drops empty values', () => {
    const params = toQueryParams({
      q: 'phone',
      page: 2,
      active: true,
      empty: '',
      missing: undefined,
      none: null,
      tags: ['a', 'b'],
    });

    expect(params.get('q')).toBe('phone');
    expect(params.get('page')).toBe('2');
    expect(params.get('active')).toBe('true');
    expect(params.has('empty')).toBe(false);
    expect(params.has('missing')).toBe(false);
    expect(params.has('none')).toBe(false);
    expect(params.getAll('tags')).toEqual(['a', 'b']);
  });
});
