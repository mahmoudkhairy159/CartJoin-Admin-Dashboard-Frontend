import { normalizePaginationEnvelope, offsetPageParams } from '@cartjoin/dashboard-core/pagination';

describe('dashboard pagination normalization', () => {
  it('normalizes Laravel pagination and preserves projection sidecars', () => {
    expect(
      normalizePaginationEnvelope({
        data: [{ id: 7 }],
        meta: { current_page: 2, last_page: 2, per_page: 20, total: 21, from: 21, to: 21 },
        counts: { active: 14 },
      }),
    ).toMatchObject({
      items: [{ id: 7 }],
      pagination: { current_page: 2, last_page: 2, total: 21, from: 21, to: 21 },
      counts: { active: 14 },
    });
  });

  it('retains cursor tokens without deriving offset metadata', () => {
    expect(
      normalizePaginationEnvelope({
        data: [{ id: 1 }],
        pagination: {
          mode: 'cursor',
          per_page: 20,
          next_cursor: 'signed-token',
          prev_cursor: null,
        },
      }),
    ).toEqual({
      items: [{ id: 1 }],
      pagination: { mode: 'cursor', per_page: 20, next_cursor: 'signed-token', prev_cursor: null },
    });
  });

  it('caps an oversized request and normalizes an invalid page', () => {
    expect(offsetPageParams(0, 1_000)).toEqual({ page: 1, per_page: 100 });
    expect(offsetPageParams()).toEqual({ page: 1, per_page: 20 });
  });
});
