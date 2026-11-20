import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';

import { GiftCardReconciliationRow, GiftCardSecurityAlerts } from '@domain/models/gift-card.model';
import { apiUrl } from '../../../../testing/api-url';
import { GiftCardOverviewPage, GiftCardsApiService } from './gift-cards-api.service';

describe('GiftCardsApiService', () => {
  let service: GiftCardsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(GiftCardsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests the selected tenant and page and preserves the liability strings', () => {
    let received: GiftCardOverviewPage | undefined;
    service.overview(2, 1, 7).subscribe((page) => (received = page));

    const request = http.expectOne(apiUrl('/gift-card-overview?page=2&per_page=1&tenantId=7'));
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    const response: GiftCardOverviewPage = {
      rows: [{ tenant_id: 7, currency_id: 2, cards: 3, liability: '90.50' }],
      pagination: {
        mode: 'offset',
        current_page: 2,
        per_page: 1,
        last_page: 2,
        total: 2,
        from: 2,
        to: 2,
      },
      summary: { cards: 15, tenants: 1, currencies: 2 },
    };
    request.flush({ success: true, statusCode: 200, data: response });

    expect(received).toEqual(response);
  });

  it('GETs /gift-card-reconciliation and unwraps the bare array', () => {
    let received: GiftCardReconciliationRow[] | undefined;
    service.reconciliation().subscribe((rows) => (received = rows));

    const request = http.expectOne(apiUrl('/gift-card-reconciliation'));
    expect(request.request.method).toBe('GET');

    request.flush({ success: true, statusCode: 200, data: reconciliationRows() });

    expect(received?.length).toBe(1);
    expect(received?.[0]?.cached_balance).toBe('50.00');
    expect(received?.[0]?.differences).toEqual(['cached_balance_diverges_from_ledger']);
  });

  it('GETs /gift-card-security-alerts and unwraps the flat object', () => {
    let received: GiftCardSecurityAlerts | undefined;
    service.securityAlerts().subscribe((alerts) => (received = alerts));

    const request = http.expectOne(apiUrl('/gift-card-security-alerts'));
    expect(request.request.method).toBe('GET');

    request.flush({
      success: true,
      statusCode: 200,
      data: { quarantined_cards: 3, raw_code_fields_pending_cleanup: true },
    });

    expect(received).toEqual({ quarantined_cards: 3, raw_code_fields_pending_cleanup: true });
  });

  describe('on the wire', () => {
    const cases: ReadonlyArray<{
      name: string;
      path: string;
      call: (api: GiftCardsApiService) => Observable<unknown>;
    }> = [
      {
        name: 'securityAlerts',
        path: '/gift-card-security-alerts',
        call: (api) => api.securityAlerts(),
      },
    ];

    for (const { name, path, call } of cases) {
      it(`sends no query parameters and no X-Tenant-ID for ${name}()`, () => {
        call(service).subscribe(() => undefined);

        const request = http.expectOne(apiUrl(path));

        expect(request.request.params.keys()).toEqual([]);
        expect(request.request.urlWithParams).toBe(apiUrl(path));
        expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
        // Guard against every casing the header could sneak in as.
        expect(request.request.headers.keys().map((key) => key.toLowerCase())).not.toContain(
          'x-tenant-id',
        );

        request.flush({ success: true, statusCode: 200, data: [] });
      });
    }

    it('keeps the unscoped reconciliation call parameter-free and header-free', () => {
      service.reconciliation().subscribe(() => undefined);

      const request = http.expectOne(apiUrl('/gift-card-reconciliation'));

      expect(request.request.params.keys()).toEqual([]);
      expect(request.request.urlWithParams).toBe(apiUrl('/gift-card-reconciliation'));
      expect(request.request.headers.has('X-Tenant-ID')).toBe(false);

      request.flush({ success: true, statusCode: 200, data: [] });
    });

    it('scopes the report with ?tenantId= as the only query parameter', () => {
      service.reconciliation(7).subscribe(() => undefined);

      const request = http.expectOne(apiUrl('/gift-card-reconciliation?tenantId=7'));

      expect(request.request.params.keys()).toEqual(['tenantId']);
      expect(request.request.headers.has('X-Tenant-ID')).toBe(false);

      request.flush({ success: true, statusCode: 200, data: [] });
    });
  });

  it('treats a missing body as undefined rather than throwing', () => {
    let received: GiftCardOverviewPage | undefined | 'unset' = 'unset';
    service.overview(1, 15).subscribe((page) => (received = page));

    http
      .expectOne(apiUrl('/gift-card-overview?page=1&per_page=15'))
      .flush({ success: true, statusCode: 200 });

    expect(received).toBeUndefined();
  });
});

function reconciliationRows(): GiftCardReconciliationRow[] {
  return [
    {
      tenant_id: 4,
      public_id: 'gc_01HZ',
      masked_code: '****-****-4821',
      currency_id: 1,
      cached_balance: '50.00',
      ledger_balance: '45.00',
      active_reserved: '0.00',
      redeemed_ledger: '5.00',
      redeemed_allocated: '5.00',
      restored_ledger: '0.00',
      restored_allocated: '0.00',
      differences: ['cached_balance_diverges_from_ledger'],
    },
  ];
}
