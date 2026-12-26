import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { CouponType } from '@domain/enums/coupon-type';
import { CouponRedemptionStatus } from '@domain/enums/coupon-redemption-status';
import { Coupon, CouponRedemption } from '@domain/models/coupon.model';
import { apiUrl } from '../../../../testing/api-url';
import { CouponsApiService } from './coupons-api.service';

describe('CouponsApiService', () => {
  let service: CouponsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(CouponsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('defaults both paginated endpoints to page 1 and per_page 10', () => {
    service.listRecords().subscribe();
    http.expectOne(apiUrl('/coupons?page=1&per_page=10')).flush(pageEnvelope([]));

    service.listRedemptions(9).subscribe();
    http.expectOne(apiUrl('/coupons/9/redemptions?page=1&per_page=10')).flush(pageEnvelope([]));
  });

  it('lists on /coupons with only the whitelisted filters', () => {
    let result: Paginated<Coupon> | undefined;

    service
      .listRecords({
        page: 2,
        per_page: 25,
        search: 'save',
        tenantId: 3,
        type: CouponType.PERCENTAGE,
        isActive: 1,
        active: 0,
        firstOrderOnly: 1,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(
      apiUrl(
        '/coupons?page=2&per_page=25&search=save&tenantId=3&isActive=1&active=0&firstOrderOnly=1&type=percentage',
      ),
    );
    expect(request.request.method).toBe('GET');
    request.flush(pageEnvelope([couponRow()]));

    expect(result?.items[0]?.code).toBe('SAVE10');
  });

  it.each([0, 1] as const)(
    'sends expired=%i to both list and export and omits isStackable',
    (expired) => {
      const query = {
        expired,
        isStackable: 1,
        page: 2,
        sort: { field: 'id', direction: 'asc' },
      } as const;
      service.listRecords(query).subscribe();
      const list = http.expectOne((request) => request.url === apiUrl('/coupons'));
      expect(list.request.params.get('expired')).toBe(String(expired));
      expect(list.request.params.has('isStackable')).toBe(false);
      list.flush(pageEnvelope([]));

      service.exportFile(query).subscribe();
      const file = http.expectOne((request) => request.url === apiUrl('/coupons/export'));
      expect(file.request.params.get('expired')).toBe(String(expired));
      expect(file.request.params.has('isStackable')).toBe(false);
      expect(file.request.params.has('page')).toBe(false);
      expect(file.request.params.has('sortBy')).toBe(false);
      file.flush(new Blob(['xlsx']));
    },
  );

  it('drops a sort field outside the id/created_at/updated_at allowlist', () => {
    service.listRecords({ sort: { field: 'code', direction: 'asc' } }).subscribe();
    http.expectOne(apiUrl('/coupons?page=1&per_page=10')).flush(pageEnvelope([]));

    service.listRecords({ sort: { field: 'updated_at', direction: 'desc' } }).subscribe();
    http
      .expectOne(apiUrl('/coupons?page=1&per_page=10&sortBy=updated_at&sortDirection=desc'))
      .flush(pageEnvelope([]));
  });

  it('serializes two-element coupon and redemption ranges as indexed Laravel arrays', () => {
    service
      .listRecords({ valueRange: ['10.00', '99.99'], dateRange: ['2026-09-01', '2026-09-30'] })
      .subscribe();
    const coupons = http.expectOne((request) => request.url === apiUrl('/coupons'));
    expect(coupons.request.params.get('valueRange[0]')).toBe('10.00');
    expect(coupons.request.params.get('valueRange[1]')).toBe('99.99');
    expect(coupons.request.params.get('dateRange[0]')).toBe('2026-09-01');
    expect(coupons.request.params.get('dateRange[1]')).toBe('2026-09-30');
    coupons.flush(pageEnvelope([]));

    service
      .listRedemptions(9, {
        amountRange: ['1.00', '20.00'],
        dateRange: ['2026-09-01', '2026-09-30'],
      })
      .subscribe();
    const redemptions = http.expectOne((request) => request.url.endsWith('/coupons/9/redemptions'));
    expect(redemptions.request.params.get('amountRange[0]')).toBe('1.00');
    expect(redemptions.request.params.get('amountRange[1]')).toBe('20.00');
    expect(redemptions.request.params.get('dateRange[0]')).toBe('2026-09-01');
    expect(redemptions.request.params.get('dateRange[1]')).toBe('2026-09-30');
    redemptions.flush(pageEnvelope([]));
  });

  it('creates with POST, string enum type, and 0|1 booleans', () => {
    service
      .createRecord({
        tenant_id: 7,
        code: 'save10',
        type: CouponType.FIXED,
        value: '25.00',
        is_active: 1,
        is_stackable: 0,
        first_order_only: 1,
        en: { name: 'Save', description: null },
        ar: { name: 'وفّر', description: null },
        product_ids: [1, 2],
        category_ids: [],
      })
      .subscribe();

    const request = http.expectOne(apiUrl('/coupons'));
    expect(request.request.method).toBe('POST');
    const body = request.request.body as Record<string, unknown>;
    expect(body['type']).toBe('fixed');
    expect(body['is_active']).toBe(1);
    expect(body['is_stackable']).toBe(0);
    expect(body['first_order_only']).toBe(1);
    expect(body['product_ids']).toEqual([1, 2]);
    expect(body['category_ids']).toEqual([]);
    expect('slug' in (body['en'] as Record<string, unknown>)).toBe(false);
    // No X-Tenant-ID ever.
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush({ data: couponRow() }, { status: 201, statusText: 'Created' });
  });

  it('updates with PUT and accepts a message-only envelope', () => {
    let done = false;
    service
      .updateRecord(5, { value: '30.00' })
      .subscribe({ next: () => (done = true), error: () => (done = false) });

    const request = http.expectOne(apiUrl('/coupons/5'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ value: '30.00' });
    request.flush({ message: 'updated', statusCode: 200, success: true });
    expect(done).toBe(true);
  });

  it('lists redemptions with filters and no sort parameters', () => {
    let result: Paginated<CouponRedemption> | undefined;

    service
      .listRedemptions(9, {
        page: 1,
        per_page: 10,
        search: 'x',
        userId: 4,
        orderId: 8,
        status: CouponRedemptionStatus.CONFIRMED,
      })
      .subscribe((value) => {
        result = value;
      });

    const request = http.expectOne(
      apiUrl(
        '/coupons/9/redemptions?page=1&per_page=10&search=x&userId=4&orderId=8&status=confirmed',
      ),
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('sortBy')).toBe(false);
    request.flush(pageEnvelope([redemptionRow()]));

    expect(result?.items[0]?.discount_amount).toBe('12.50');
    expect(result?.items[0]?.status).toBe(CouponRedemptionStatus.CONFIRMED);
  });

  it('exports synchronously with one GET, filters minus paging, and no job polling', () => {
    service.exportFile({ page: 3, per_page: 10, search: 'save', tenantId: 2 }).subscribe();

    const request = http.expectOne(apiUrl('/coupons/export?search=save&tenantId=2'));
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    request.flush(
      new Blob(['xlsx'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );
    http.verify(); // exactly one request — nothing polled.
  });

  function couponRow(): Coupon {
    return {
      id: 5,
      tenant_id: 7,
      code: 'SAVE10',
      type: CouponType.PERCENTAGE,
      value: '10.00',
      min_order_amount: null,
      max_discount_amount: null,
      usage_limit_global: 100,
      usage_limit_per_user: 1,
      used_count: 4,
      is_active: 1,
      is_stackable: false,
      first_order_only: true,
      starts_at: null,
      ends_at: null,
      created_at: '2026-09-01T10:00:00+00:00',
      updated_at: '2026-09-01T10:00:00+00:00',

      redemptions_count: 4,
      translations: {},
    };
  }

  function redemptionRow(): CouponRedemption {
    return {
      id: 11,
      coupon_id: 9,
      tenant_id: 7,
      user_id: 4,
      order_id: 8,
      discount_amount: '12.50',
      status: CouponRedemptionStatus.CONFIRMED,
      created_at: '2026-09-01T09:00:00+00:00',
    };
  }
});

/** The platform envelope: {success, statusCode, data: {data, pagination}}. */
function pageEnvelope<T>(items: T[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 10,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}
