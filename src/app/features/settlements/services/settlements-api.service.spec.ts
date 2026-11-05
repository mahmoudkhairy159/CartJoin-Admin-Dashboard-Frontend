import { SettlementLineType } from '@domain/enums/settlement-line-type';
import { SettlementDetail, SettlementLine } from '../models/settlement-detail.model';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { SettlementStatus } from '@domain/enums/settlement-status';
import { Settlement } from '@domain/models/settlement.model';
import { apiUrl } from '../../../../testing/api-url';
import { SettlementsApiService } from './settlements-api.service';

describe('SettlementsApiService', () => {
  let service: SettlementsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(SettlementsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists on /settlements with GET, defaulting to page 1 and the controller default per_page', () => {
    service.listRecords().subscribe();

    const request = http.expectOne(apiUrl('/settlements?page=1&per_page=15'));
    expect(request.request.method).toBe('GET');
    request.flush(metaEnvelope([]));
  });

  it('sends every key SettlementFilter implements, and nothing it does not', () => {
    service
      .listRecords({
        page: 3,
        per_page: 50,
        search: 'Acme',
        tenantId: 4,
        vendorId: 12,
        currencyId: 1,
        status: SettlementStatus.CLOSED,
        settlementNumber: 'STL-2026-08-0012',
        periodFrom: '2026-08-01',
        periodTo: '2026-08-31',
        dateRange: ['2026-08-01', '2026-08-31'],
      })
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/settlements'));
    const params = request.request.params;

    expect(params.get('page')).toBe('3');
    expect(params.get('per_page')).toBe('50');
    expect(params.get('search')).toBe('Acme');
    expect(params.get('tenantId')).toBe('4');
    expect(params.get('vendorId')).toBe('12');
    expect(params.get('currencyId')).toBe('1');
    // C3: SettlementStatus is int-backed — `closed` is 2, never a string name.
    expect(params.get('status')).toBe('2');
    expect(params.get('settlementNumber')).toBe('STL-2026-08-0012');
    expect(params.get('periodFrom')).toBe('2026-08-01');
    expect(params.get('periodTo')).toBe('2026-08-31');
    expect(params.get('dateRange[0]')).toBe('2026-08-01');
    expect(params.get('dateRange[1]')).toBe('2026-08-31');

    request.flush(metaEnvelope([]));
  });

  /**
   * `SettlementRepository::listAll()` is
   * `filter()->with()->orderByDesc('period_end')->paginate()` — it never reads
   * sort params, so putting them on the wire would advertise control the
   * endpoint does not offer.
   */
  it('never sends sortBy or sortDirection', () => {
    service.listRecords({ sort: { field: 'net_amount', direction: 'asc' } }).subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/settlements'));
    expect(request.request.params.has('sortBy')).toBe(false);
    expect(request.request.params.has('sortDirection')).toBe(false);
    request.flush(metaEnvelope([]));
  });

  it('omits a malformed range instead of sending half of it', () => {
    service.listRecords({ dateRange: undefined }).subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/settlements'));
    expect(request.request.params.has('dateRange[0]')).toBe(false);
    expect(request.request.params.has('dateRange[1]')).toBe(false);
    request.flush(metaEnvelope([]));
  });

  /**
   * `SettlementCollection` wraps the page as `{data, meta{…}}` — the third
   * envelope on this API. `ApiClient.normalizeData()` accepts `meta` alongside
   * `pagination`; without that this list renders zero rows from a 200.
   */
  it('normalizes the `meta` pager envelope, not `pagination`', () => {
    let result: Paginated<Settlement> | undefined;
    service.listRecords().subscribe((value) => {
      result = value;
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/settlements'))
      .flush({
        success: true,
        statusCode: 200,
        data: {
          data: [settlementRow()],
          meta: { current_page: 2, last_page: 9, per_page: 15, total: 130 },
        },
      });

    expect(result?.items).toHaveLength(1);
    expect(result?.pagination).toEqual({
      total: 130,
      per_page: 15,
      current_page: 2,
      last_page: 9,
      // `meta` carries no from/to; the normalizer fills nulls rather than NaN.
      from: null,
      to: null,
    });
  });

  it('keeps money as the DECIMAL strings the API sent — never parsed', () => {
    let result: Paginated<Settlement> | undefined;
    service.listRecords().subscribe((value) => {
      result = value;
    });

    http
      .expectOne((candidate) => candidate.url === apiUrl('/settlements'))
      .flush(metaEnvelope([settlementRow()]));

    const row = result?.items[0];
    expect(row).toBeDefined();
    expect(row?.gross_amount).toBe('1240.50');
    expect(row?.commission_amount).toBe('124.05');
    expect(row?.net_amount).toBe('1116.45');
    expect(row?.carry_forward_amount).toBe('0.00');
  });

  it('never attaches X-Tenant-ID — cross-tenant scoping is ?tenantId= only', () => {
    service.listRecords({ tenantId: 4 }).subscribe();

    const request = http.expectOne((candidate) => candidate.url === apiUrl('/settlements'));
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    expect(request.request.params.get('tenantId')).toBe('4');
    request.flush(metaEnvelope([]));
  });

  it('loads and unwraps settlement detail without changing money strings', () => {
    const detail = {
      ...settlementRow(),
      lines_count: 1,
      lines_summary: [
        { line_type: SettlementLineType.SALE, line_type_label: 'Sale', amount: '1240.50' },
      ],
    };
    let result: SettlementDetail | undefined;
    service.getSettlement(501).subscribe((value) => (result = value));
    const request = http.expectOne(apiUrl('/settlements/501'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, statusCode: 200, data: detail });
    expect(result).toEqual(detail);
  });

  it('requests a filtered lines page and unwraps its pagination', () => {
    let result: Paginated<SettlementLine> | undefined;
    service
      .listSettlementLines(501, {
        page: 2,
        per_page: 25,
        lineType: SettlementLineType.REFUND,
        search: 'refund',
      })
      .subscribe((value) => (result = value));
    const request = http.expectOne((req) => req.url === apiUrl('/settlements/501/lines'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.get('per_page')).toBe('25');
    expect(request.request.params.get('lineType')).toBe(String(SettlementLineType.REFUND));
    expect(request.request.params.get('search')).toBe('refund');
    const line = { id: 7, amount: '-12.30', line_type: SettlementLineType.REFUND };
    const pagination = { total: 26, per_page: 25, current_page: 2, last_page: 2, from: 26, to: 26 };
    request.flush({ success: true, statusCode: 200, data: { data: [line], pagination } });
    expect(result).toEqual({ items: [line], pagination });
  });

  it('defaults lines paging and omits unset filters', () => {
    service.listSettlementLines(501).subscribe();
    const request = http.expectOne(apiUrl('/settlements/501/lines?page=1&per_page=15'));
    expect(request.request.params.has('lineType')).toBe(false);
    expect(request.request.params.has('search')).toBe(false);
    request.flush({
      success: true,
      statusCode: 200,
      data: { data: [], pagination: { total: 0, current_page: 1, last_page: 1, per_page: 15 } },
    });
  });
});

function metaEnvelope(items: readonly Settlement[]) {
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

function settlementRow(): Settlement {
  return {
    id: 501,
    tenant_id: 4,
    vendor_id: 12,
    currency_id: 1,
    settlement_number: 'STL-2026-08-0012',
    period_start: '2026-08-01',
    period_end: '2026-08-31',
    gross_amount: '1240.50',
    commission_amount: '124.05',
    net_amount: '1116.45',
    carry_forward_amount: '0.00',
    status: SettlementStatus.CLOSED,
    status_label: 'Closed',
    calculation_hash: 'a1b2c3d4e5f6',
    closed_at: '2026-09-01T00:10:00.000000Z',
    approved_at: null,
    disputed_at: null,
    paid_at: null,
    approval_note: null,
    dispute_reason: null,
    failure_reason: null,
    created_at: '2026-09-01T00:05:00.000000Z',
    updated_at: '2026-09-01T00:10:00.000000Z',
  };
}
