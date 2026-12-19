import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { CommissionAdjustmentType } from '@domain/enums/commission-adjustment-type';
import { CommissionResolutionSource } from '@domain/enums/commission-resolution-source';
import { CommissionStatus } from '@domain/enums/commission-status';
import {
  Commission,
  CommissionAdjustment,
  CommissionReportsResponse,
} from '@domain/models/commission.model';
import { apiUrl } from '../../../../testing/api-url';
import { CommissionsApiService } from './commissions-api.service';

/**
 * Pinned against `Modules/Commission/routes/admin-api.php` — six routes, no
 * more:
 *
 * ```php
 * Route::get ('commissions',              'index');
 * Route::get ('commissions/reports',      'reports');
 * Route::get ('commissions/list-dropdown','listDropdown');
 * Route::get ('commissions/{commission}', 'show')->whereNumber('commission');
 * Route::get ('commission-adjustments',   'index');
 * Route::post('commission-adjustments',   'store');
 * ```
 */
describe('CommissionsApiService', () => {
  let service: CommissionsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(CommissionsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('GET /commissions', () => {
    it('lists on /commissions defaulting to page 1 and the controller default per_page', () => {
      service.listRecords().subscribe();
      const request = http.expectOne(apiUrl('/commissions?page=1&per_page=15'));
      expect(request.request.method).toBe('GET');
      request.flush(metaEnvelope([]));
    });

    it('sends every camelCase filter OrderItemCommissionFilter implements', () => {
      service
        .listRecords({
          page: 3,
          per_page: 25,
          tenantId: 4,
          orderId: 1201,
          orderItemId: 5570,
          vendorId: 42,
          currencyId: 1,
          status: CommissionStatus.SETTLED,
          resolutionSource: CommissionResolutionSource.VENDOR_RULE,
          amountRange: ['10.00', '500.00'],
          dateRange: ['2026-07-01', '2026-07-31'],
        })
        .subscribe();

      const request = http.expectOne((candidate) => candidate.url === apiUrl('/commissions'));
      const params = request.request.params;
      expect(request.request.method).toBe('GET');
      expect(params.get('page')).toBe('3');
      expect(params.get('per_page')).toBe('25');
      expect(params.get('tenantId')).toBe('4');
      expect(params.get('orderId')).toBe('1201');
      expect(params.get('orderItemId')).toBe('5570');
      expect(params.get('vendorId')).toBe('42');
      expect(params.get('currencyId')).toBe('1');
      expect(params.get('status')).toBe(String(CommissionStatus.SETTLED));
      expect(params.get('resolutionSource')).toBe('vendor_rule');
      expect(params.get('amountRange[0]')).toBe('10.00');
      expect(params.get('amountRange[1]')).toBe('500.00');
      expect(params.get('dateRange[0]')).toBe('2026-07-01');
      expect(params.get('dateRange[1]')).toBe('2026-07-31');
      request.flush(metaEnvelope([]));
    });

    /**
     * `CommissionController::index` hardcodes `orderByDesc('created_at')` and
     * never implements a `search()` on this filter's admin surface, so neither
     * may reach the wire.
     */
    it('never sends search, sortBy or sortDirection', () => {
      service
        .listRecords({ search: 'anything', sort: { field: 'commission_amount', direction: 'asc' } })
        .subscribe();

      const request = http.expectOne((candidate) => candidate.url === apiUrl('/commissions'));
      expect(request.request.params.has('search')).toBe(false);
      expect(request.request.params.has('sortBy')).toBe(false);
      expect(request.request.params.has('sortDirection')).toBe(false);
      request.flush(metaEnvelope([]));
    });

    /** Constraint 1: `OrderItemCommissionCollection` emits `meta`, not `pagination`. */
    it('parses the meta pager, with from/to absent', () => {
      let result: Paginated<Commission> | undefined;
      service.listRecords().subscribe((value) => {
        result = value;
      });

      http
        .expectOne((candidate) => candidate.url === apiUrl('/commissions'))
        .flush({
          success: true,
          statusCode: 200,
          message: 'Commissions retrieved.',
          data: {
            data: [commissionRow()],
            meta: { current_page: 1, last_page: 7, per_page: 15, total: 100 },
          },
        });

      expect(result?.items).toHaveLength(1);
      expect(result?.pagination.total).toBe(100);
      expect(result?.pagination.last_page).toBe(7);
      expect(result?.pagination.per_page).toBe(15);
      expect(result?.pagination.current_page).toBe(1);
    });
  });

  describe('GET /commissions/{id}', () => {
    it('shows on /commissions/{id}', () => {
      let result: Commission | undefined;
      service.show(91).subscribe((value) => {
        result = value;
      });

      const request = http.expectOne(apiUrl('/commissions/91'));
      expect(request.request.method).toBe('GET');
      request.flush({ success: true, statusCode: 200, data: commissionRow() });

      expect(result?.id).toBe(91);
      // Constraint 9: the field is carried but is never narrowed to the enum.
      expect(result?.commission_type).toBe('percentage');
    });
  });

  describe('GET /commission-adjustments', () => {
    it('lists on the adjustment root path, not under commissions/', () => {
      service.listAdjustments().subscribe();
      const request = http.expectOne(apiUrl('/commission-adjustments?page=1&per_page=15'));
      expect(request.request.method).toBe('GET');
      request.flush(metaEnvelope([]));
    });

    /** `CommissionAdjustmentFilter::search()` is real here, unlike commissions. */
    it('sends search and every other camelCase filter the class implements', () => {
      service
        .listAdjustments({
          page: 2,
          per_page: 50,
          search: 'late delivery',
          tenantId: 4,
          vendorId: 42,
          orderId: 1201,
          orderItemId: 5570,
          orderItemCommissionId: 91,
          currencyId: 1,
          type: CommissionAdjustmentType.GOODWILL,
          actorType: 'Modules\\Admin\\App\\Models\\Admin',
          amountRange: ['-100.00', '100.00'],
          dateRange: ['2026-08-01', '2026-08-31'],
        })
        .subscribe();

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/commission-adjustments'),
      );
      const params = request.request.params;
      expect(params.get('search')).toBe('late delivery');
      expect(params.get('tenantId')).toBe('4');
      expect(params.get('vendorId')).toBe('42');
      expect(params.get('orderId')).toBe('1201');
      expect(params.get('orderItemId')).toBe('5570');
      expect(params.get('orderItemCommissionId')).toBe('91');
      expect(params.get('currencyId')).toBe('1');
      expect(params.get('type')).toBe(String(CommissionAdjustmentType.GOODWILL));
      // Constraint 10: the filter matches `actor_type` exactly, so the full
      // backslash-escaped FQCN is the value on the wire.
      expect(params.get('actorType')).toBe('Modules\\Admin\\App\\Models\\Admin');
      expect(params.get('amountRange[0]')).toBe('-100.00');
      expect(params.get('dateRange[1]')).toBe('2026-08-31');
      request.flush(metaEnvelope([]));
    });

    /** Constraint 1 again: `CommissionAdjustmentCollection` also emits `meta`. */
    it('parses the meta pager on the adjustment ledger too', () => {
      let result: Paginated<CommissionAdjustment> | undefined;
      service.listAdjustments().subscribe((value) => {
        result = value;
      });

      http
        .expectOne((candidate) => candidate.url === apiUrl('/commission-adjustments'))
        .flush({
          success: true,
          statusCode: 200,
          data: {
            data: [adjustmentRow()],
            meta: { current_page: 2, last_page: 4, per_page: 15, total: 52 },
          },
        });

      expect(result?.items[0]?.amount).toBe('-25.00');
      expect(result?.pagination.total).toBe(52);
      expect(result?.pagination.current_page).toBe(2);
    });
  });

  describe('POST /commission-adjustments', () => {
    it('posts the payload and returns the full 201 body', () => {
      let created: CommissionAdjustment | undefined;
      service
        .createAdjustment({
          tenant_id: 4,
          vendor_id: 42,
          currency_id: 1,
          amount: '-25.00',
          type: CommissionAdjustmentType.GOODWILL,
          reason: 'Goodwill credit for late delivery',
          order_item_commission_id: 91,
        })
        .subscribe((value) => {
          created = value;
        });

      const request = http.expectOne(apiUrl('/commission-adjustments'));
      expect(request.request.method).toBe('POST');

      // Constraint 13: the action overwrites the submitted order/order-item with
      // the linked commission's own, so callers read the response, not the form.
      request.flush(
        { success: true, statusCode: 201, data: { ...adjustmentRow(), order_id: 1201 } },
        { status: 201, statusText: 'Created' },
      );

      expect(created?.id).toBe(33);
      expect(created?.order_id).toBe(1201);
    });

    /**
     * Constraint 14: `amount` is a signed decimal **string**. A number would
     * serialise as `25` or `2.5e1` and lose the form the regex demands.
     */
    it('serialises amount as a string and never as a number', () => {
      service
        .createAdjustment({
          tenant_id: 4,
          vendor_id: 42,
          currency_id: 1,
          amount: '-25.00',
          type: CommissionAdjustmentType.CORRECTION,
          reason: 'Correction',
        })
        .subscribe();

      const request = http.expectOne(apiUrl('/commission-adjustments'));
      const body = request.request.body as Record<string, unknown>;
      expect(typeof body['amount']).toBe('string');
      expect(body['amount']).toBe('-25.00');
      expect(typeof body['tenant_id']).toBe('number');
      request.flush({ success: true, statusCode: 201, data: adjustmentRow() });
    });

    /** Never submittable: reserved for the clawback pipeline / derived server-side. */
    it('never carries refund_id, actor_id or actor_type', () => {
      service
        .createAdjustment({
          tenant_id: 4,
          vendor_id: 42,
          currency_id: 1,
          amount: '10.00',
          type: CommissionAdjustmentType.MANUAL,
          reason: 'Manual entry',
        })
        .subscribe();

      const request = http.expectOne(apiUrl('/commission-adjustments'));
      const body = request.request.body as Record<string, unknown>;
      expect('refund_id' in body).toBe(false);
      expect('actor_id' in body).toBe(false);
      expect('actor_type' in body).toBe(false);
      request.flush({ success: true, statusCode: 201, data: adjustmentRow() });
    });
  });

  describe('GET /commissions/reports', () => {
    /** Constraint 2: the three params are snake_case, unlike every list filter. */
    it('sends tenant_id in snake_case', () => {
      service.reports({ tenant_id: 4 }).subscribe();

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/commissions/reports'),
      );
      expect(request.request.method).toBe('GET');
      expect(request.request.params.get('tenant_id')).toBe('4');
      expect(request.request.params.has('tenantId')).toBe(false);
      request.flush({ success: true, statusCode: 200, data: reportsPayload() });
    });

    it('sends from/to as a pair', () => {
      service.reports({ tenant_id: 4, from: '2026-07-01', to: '2026-07-31' }).subscribe();

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/commissions/reports'),
      );
      expect(request.request.params.get('from')).toBe('2026-07-01');
      expect(request.request.params.get('to')).toBe('2026-07-31');
      request.flush({ success: true, statusCode: 200, data: reportsPayload() });
    });

    /**
     * A half-filled range is silently ignored by all four report queries, which
     * would label all-time figures with the operator's partial period.
     */
    it('drops a half-filled range rather than sending one half', () => {
      service.reports({ tenant_id: 4, from: '2026-07-01' }).subscribe();
      const fromOnly = http.expectOne(
        (candidate) => candidate.url === apiUrl('/commissions/reports'),
      );
      expect(fromOnly.request.params.has('from')).toBe(false);
      expect(fromOnly.request.params.has('to')).toBe(false);
      fromOnly.flush({ success: true, statusCode: 200, data: reportsPayload() });

      service.reports({ tenant_id: 4, to: '2026-07-31' }).subscribe();
      const toOnly = http.expectOne(
        (candidate) => candidate.url === apiUrl('/commissions/reports'),
      );
      expect(toOnly.request.params.has('from')).toBe(false);
      expect(toOnly.request.params.has('to')).toBe(false);
      toOnly.flush({ success: true, statusCode: 200, data: reportsPayload() });
    });

    /**
     * Without `tenant_id` the endpoint answers **200** with a different body and
     * a hardcoded English sentence. The request is refused before it is issued,
     * so that payload is never fetched and never displayed.
     */
    it('never calls the endpoint without a positive tenant_id', () => {
      const errors: ApiError[] = [];

      [0, -1, Number.NaN, undefined as unknown as number].forEach((tenantId) => {
        service.reports({ tenant_id: tenantId }).subscribe({
          error: (error: ApiError) => errors.push(error),
        });
      });

      http.expectNone((candidate) => candidate.url === apiUrl('/commissions/reports'));
      expect(errors).toHaveLength(4);
      expect(errors[0]?.statusCode).toBe(422);
      expect(errors[0]?.message).toBe('commissions.reports.tenantRequired');
    });

    /** Constraint 6: a flat aggregate object — no pager, no per_page, no sort. */
    it('returns the currency rows with no pagination block', () => {
      let result: CommissionReportsResponse | undefined;
      service.reports({ tenant_id: 4 }).subscribe((value) => {
        result = value;
      });

      http
        .expectOne((candidate) => candidate.url === apiUrl('/commissions/reports'))
        .flush({ success: true, statusCode: 200, data: reportsPayload() });

      expect(result?.currency_rows?.[0]?.take_rate?.take_rate).toBe('10.00');
      expect(result?.currency_rows?.[0]?.clawback_ratio?.total_clawback).toBe('150.00');
      expect(result?.currency_rows?.[0]?.by_vendor).toHaveLength(1);
      expect(result?.currency_rows?.[0]?.by_category?.[0]?.category_id).toBeNull();
      expect('pagination' in (result ?? {})).toBe(false);
      expect('meta' in (result ?? {})).toBe(false);
    });

    it('reads an empty currency list as a valid report', () => {
      let result: CommissionReportsResponse | undefined;
      service.reports({ tenant_id: 4 }).subscribe((value) => {
        result = value;
      });

      http
        .expectOne((candidate) => candidate.url === apiUrl('/commissions/reports'))
        .flush({
          success: true,
          statusCode: 200,
          data: { currency_rows: [] },
        });

      expect(result?.currency_rows).toEqual([]);
    });

    it('sends no per_page, page or sort params', () => {
      service.reports({ tenant_id: 4 }).subscribe();
      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/commissions/reports'),
      );
      expect(request.request.params.has('per_page')).toBe(false);
      expect(request.request.params.has('page')).toBe(false);
      expect(request.request.params.has('sortBy')).toBe(false);
      request.flush({ success: true, statusCode: 200, data: reportsPayload() });
    });
  });

  describe('GET /commissions/list-dropdown', () => {
    it('hits the literal dropdown path with an explicit per_page', () => {
      service.commissionDropdown().subscribe();

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/commissions/list-dropdown'),
      );
      expect(request.request.method).toBe('GET');
      // Never left to the platform default of ten arbitrary rows.
      expect(request.request.params.get('per_page')).toBe('100');
      request.flush(dropdownEnvelope([]));
    });

    /**
     * The scope filters are the whole reason this endpoint exists: the create
     * action rejects a commission whose tenant, vendor or currency differs from
     * the adjustment's, under the literal key `commission`.
     */
    it('sends the tenant, vendor, currency and order scope', () => {
      service
        .commissionDropdown({ tenantId: 4, vendorId: 42, currencyId: 1, orderId: 1201 })
        .subscribe();

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/commissions/list-dropdown'),
      );
      expect(request.request.params.get('tenantId')).toBe('4');
      expect(request.request.params.get('vendorId')).toBe('42');
      expect(request.request.params.get('currencyId')).toBe('1');
      expect(request.request.params.get('orderId')).toBe('1201');
      request.flush(dropdownEnvelope([]));
    });

    it('omits absent scope keys rather than sending empties', () => {
      service.commissionDropdown({ search: 'INV-9' }).subscribe();

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/commissions/list-dropdown'),
      );
      expect(request.request.params.get('search')).toBe('INV-9');
      expect(request.request.params.has('tenantId')).toBe(false);
      expect(request.request.params.has('vendorId')).toBe(false);
      expect(request.request.params.has('currencyId')).toBe(false);
      expect(request.request.params.has('orderId')).toBe(false);
      request.flush(dropdownEnvelope([]));
    });

    /** The dropdown uses `pagination`, not the ledger's `meta`. */
    it('parses the standard dropdown envelope', () => {
      let page: Paginated<{ id: number; name: string }> | undefined;
      service.commissionDropdown().subscribe((value) => (page = value));

      http
        .expectOne((candidate) => candidate.url === apiUrl('/commissions/list-dropdown'))
        .flush(
          dropdownEnvelope([{ id: 91, name: '#91 · 001-202601-00042 · item #5570 · 25.00 EGP' }]),
        );

      expect(page?.items).toHaveLength(1);
      expect(page?.items[0]?.id).toBe(91);
      expect(page?.pagination.total).toBe(1);
    });
  });

  /**
   * CLAUDE.md hard rule 2. Cross-tenant scoping on this surface is the
   * `tenantId` query filter, the snake_case `tenant_id` report param and the
   * `tenant_id` body field — never a header.
   */
  it('never attaches X-Tenant-ID on any of the six methods', () => {
    service.listRecords({ tenantId: 4 }).subscribe();
    const list = http.expectOne((candidate) => candidate.url === apiUrl('/commissions'));
    expect(list.request.headers.has('X-Tenant-ID')).toBe(false);
    list.flush(metaEnvelope([]));

    service.show(91).subscribe();
    const show = http.expectOne(apiUrl('/commissions/91'));
    expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
    show.flush({ success: true, statusCode: 200, data: commissionRow() });

    service.reports({ tenant_id: 4 }).subscribe();
    const reports = http.expectOne((candidate) => candidate.url === apiUrl('/commissions/reports'));
    expect(reports.request.headers.has('X-Tenant-ID')).toBe(false);
    reports.flush({ success: true, statusCode: 200, data: reportsPayload() });

    service.listAdjustments({ tenantId: 4 }).subscribe();
    const ledger = http.expectOne(
      (candidate) => candidate.url === apiUrl('/commission-adjustments'),
    );
    expect(ledger.request.headers.has('X-Tenant-ID')).toBe(false);
    ledger.flush(metaEnvelope([]));

    service
      .createAdjustment({
        tenant_id: 4,
        vendor_id: 42,
        currency_id: 1,
        amount: '-25.00',
        type: CommissionAdjustmentType.GOODWILL,
        reason: 'Goodwill',
      })
      .subscribe();
    const write = http.expectOne(apiUrl('/commission-adjustments'));
    expect(write.request.headers.has('X-Tenant-ID')).toBe(false);
    // The body field, however, is legitimate here (CLAUDE.md hard rule 1).
    expect((write.request.body as Record<string, unknown>)['tenant_id']).toBe(4);
    write.flush({ success: true, statusCode: 201, data: adjustmentRow() });

    service.commissionDropdown({ tenantId: 4 }).subscribe();
    const dropdown = http.expectOne(
      (candidate) => candidate.url === apiUrl('/commissions/list-dropdown'),
    );
    expect(dropdown.request.headers.has('X-Tenant-ID')).toBe(false);
    expect(dropdown.request.params.get('tenantId')).toBe('4');
    dropdown.flush(dropdownEnvelope([]));
  });
});

/** The `data.data[]` + `data.pagination{…}` shape every `list-dropdown` answers with. */
function dropdownEnvelope(items: readonly { id: number; name: string }[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      pagination: {
        total: items.length,
        per_page: 100,
        current_page: 1,
        last_page: 1,
        from: items.length ? 1 : null,
        to: items.length || null,
      },
    },
  };
}

/** Constraint 1: `{data: [...], meta: {...}}` — no `pagination`, no `from`/`to`. */
function metaEnvelope(items: readonly object[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      data: items,
      meta: {
        current_page: 1,
        last_page: 1,
        per_page: 15,
        total: items.length,
      },
    },
  };
}

function commissionRow(): Commission {
  return {
    id: 91,
    tenant_id: 4,
    order_id: 1201,
    order_item_id: 5570,
    vendor_id: 42,
    currency_id: 1,
    gross_amount: '250.00',
    commission_base_amount: '250.00',
    commission_amount: '25.00',
    commission_percentage: '10.00',
    commission_value: '10.00',
    commission_type: 'percentage',
    commission_rule_id: 7,
    resolution_source: CommissionResolutionSource.VENDOR_RULE,
    resolution_trace: { source: 'vendor_rule', rule_id: 7 },
    base_components: { subtotal: '250.00' },
    status: CommissionStatus.AVAILABLE,
    status_label: 'Available',
    settled_at: null,
    created_at: '2026-08-01T10:00:00.000000Z',
  };
}

function adjustmentRow(): CommissionAdjustment {
  return {
    id: 33,
    tenant_id: 4,
    vendor_id: 42,
    order_id: null,
    order_item_id: null,
    refund_id: null,
    order_item_commission_id: 91,
    currency_id: 1,
    amount: '-25.00',
    type: CommissionAdjustmentType.GOODWILL,
    type_label: 'Goodwill',
    reason: 'Goodwill credit for late delivery',
    actor_id: 3,
    actor_type: 'Modules\\Admin\\App\\Models\\Admin',
    metadata: { ticket: 'SUP-991' },
    created_at: '2026-08-02T09:12:00.000000Z',
  };
}

function reportsPayload() {
  return {
    currency_rows: [
      {
        currency_id: 1,
        currency_code: 'USD',
        net_commission: '2800.00',
        manual_vendor_adjustments: '0.00',
        unknown_automatic_adjustment_count: 0,
        pending_refund_effect_count: 0,
        complete: true,
        by_vendor: [
          {
            vendor_id: 42,
            commission_count: 118,
            gross_commission: '2950.00',
            gross_base: '29500.00',
          },
        ],
        by_category: [{ category_id: null, commission_count: 40, gross_commission: '900.00' }],
        take_rate: { total_commission: '2950.00', total_gross: '29500.00', take_rate: '10.00' },
        clawback_ratio: {
          total_commission: '2950.00',
          total_clawback: '150.00',
          clawback_ratio: '5.08',
        },
      },
    ],
  };
}
