import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { Paginated } from '@core/models/paginated.model';
import { LoyaltyRiskAlertStatus } from '@domain/enums/loyalty-risk-alert-status';
import {
  LoyaltyPlatformOverview,
  LoyaltyPlatformReconciliation,
  LoyaltyRiskAlert,
} from '@domain/models/loyalty.model';
import { apiUrl } from '../../../../testing/api-url';
import { LOYALTY_PERMISSIONS } from '../loyalty.permissions';
import { LoyaltyApiService } from './loyalty-api.service';

describe('LoyaltyApiService', () => {
  let service: LoyaltyApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(LoyaltyApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /**
   * `Modules/Loyalty/routes/admin-api.php:39-41` — three routes, three
   * **different** inline permissions. Asserted together so a copy-paste of one
   * key onto another route cannot pass unnoticed.
   */
  describe('routes and permissions', () => {
    it('maps each method to its verified path', () => {
      service.overview().subscribe();
      const overview = http.expectOne(apiUrl('/loyalty/overview?page=1&per_page=15'));
      expect(overview.request.method).toBe('GET');
      overview.flush(envelope(emptyOverview()));

      service.reconciliation().subscribe();
      const reconciliation = http.expectOne(apiUrl('/loyalty/reconciliation'));
      expect(reconciliation.request.method).toBe('GET');
      reconciliation.flush(envelope(emptyReconciliation()));

      service.riskAlerts().subscribe();
      const alerts = http.expectOne(
        (candidate) => candidate.url === apiUrl('/loyalty/risk-alerts'),
      );
      expect(alerts.request.method).toBe('GET');
      alerts.flush(envelope(alertPage([])));
    });

    it('declares the three independent ACL keys, none implying another', () => {
      expect(LOYALTY_PERMISSIONS.overview).toBe('loyalty.programs.show-all');
      expect(LOYALTY_PERMISSIONS.reconcile).toBe('loyalty.reconcile');
      expect(LOYALTY_PERMISSIONS.riskMonitor).toBe('loyalty.risk-monitor');
      expect(new Set(Object.values(LOYALTY_PERMISSIONS)).size).toBe(3);
    });
  });

  describe('overview', () => {
    it('sends the page, size and explicit tenant scope', () => {
      service.overview(2, 25, 4).subscribe();
      const request = http.expectOne(apiUrl('/loyalty/overview?page=2&per_page=25&tenantId=4'));
      expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
      request.flush(envelope(emptyOverview()));
    });

    it('preserves the page and portfolio totals', () => {
      let result: LoyaltyPlatformOverview | undefined;
      service.overview().subscribe((value) => {
        result = value;
      });

      const overview: LoyaltyPlatformOverview = {
        ...emptyOverview(),
        summary: {
          outstanding_points: 160000,
          reserved_points: 4200,
          available_points: 155800,
          negative_points: -320,
          negative_tenants: 1,
        },
        tenants: [
          {
            tenant_id: 4,
            outstanding_points: 152340,
            reserved_points: 4200,
            available_points: 148140,
            negative_points: -320,
            currency_id: null,
          },
        ],
      };
      http.expectOne(apiUrl('/loyalty/overview?page=1&per_page=15')).flush(envelope(overview));

      expect(result).toEqual(overview);
      // Constraint 5: permanently null, never a currency to look up.
      expect(result?.tenants[0]?.currency_id).toBeNull();
    });
  });

  describe('queueReconciliation (POST → 202)', () => {
    it('POSTs tenant_id in snake_case for a narrowed run', () => {
      service.queueReconciliation(4).subscribe();
      const request = http.expectOne(apiUrl('/loyalty/reconciliation'));
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ tenant_id: 4 });
      request.flush({ success: true, statusCode: 202, data: { tenants_queued: 1, jobs: [] } });
    });

    it('POSTs an empty body for a platform-wide run and drops an invalid id', () => {
      service.queueReconciliation('abc' as unknown as number).subscribe();
      const request = http.expectOne(apiUrl('/loyalty/reconciliation'));
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({});
      request.flush({ success: true, statusCode: 202, data: { tenants_queued: 0, jobs: [] } });
    });
  });

  describe('reconciliation (read-only preview)', () => {
    it('serialises tenant_id in snake_case and never emits tenantId', () => {
      service.reconciliation(4).subscribe();
      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/loyalty/reconciliation'),
      );
      expect(request.request.params.get('tenant_id')).toBe('4');
      expect(request.request.params.has('tenantId')).toBe(false);
      request.flush(envelope(emptyReconciliation()));
    });

    it('omits tenant_id entirely for an all-tenants run', () => {
      service.reconciliation().subscribe();
      const request = http.expectOne(apiUrl('/loyalty/reconciliation'));
      expect(request.request.params.has('tenant_id')).toBe(false);
      request.flush(envelope(emptyReconciliation()));
    });

    /**
     * No validation exists on this endpoint: `(int) 'abc'` is `0`, which
     * matches no tenant and returns an empty `results` with a 200 —
     * indistinguishable from a clean platform. So an invalid value is dropped
     * client-side rather than sent.
     */
    it('drops an invalid tenant_id rather than sending a value that silently matches nothing', () => {
      service.reconciliation('abc' as unknown as number).subscribe();
      const request = http.expectOne(apiUrl('/loyalty/reconciliation'));
      expect(request.request.params.has('tenant_id')).toBe(false);
      request.flush(envelope(emptyReconciliation()));
    });

    it('returns the flat aggregate with no pagination envelope', () => {
      let result: LoyaltyPlatformReconciliation | undefined;
      service.reconciliation(4).subscribe((value) => {
        result = value;
      });

      const run: LoyaltyPlatformReconciliation = {
        tenants_checked: 1,
        mismatches: 3,
        results: [{ tenant_id: 4, mismatches: 3 }],
      };
      http
        .expectOne((candidate) => candidate.url === apiUrl('/loyalty/reconciliation'))
        .flush(envelope(run));

      expect(result).toEqual(run);
      expect(result).not.toHaveProperty('pagination');
    });

    /**
     * Constraint 4 — the load-bearing assertions of this suite.
     *
     * `GET /loyalty/reconciliation` is a heavy write disguised as a GET. Any
     * caching, replay, prefetch or auto-retry around it would re-run the whole
     * job: it rewrites `evidence` on open alerts and can flip alerts a human is
     * mid-investigation on to RESOLVED. The three tests below pin the
     * observable's shape rather than trusting a comment.
     */
    it('issues exactly one request per call — no speculative second fire', () => {
      service.reconciliation(4).subscribe();
      const requests = http.match(
        (candidate) => candidate.url === apiUrl('/loyalty/reconciliation'),
      );
      expect(requests.length).toBe(1);
      requests[0]!.flush(envelope(emptyReconciliation()));
    });

    /**
     * The observable must stay **cold**. A `shareReplay`, a memoised cache
     * entry or a reference-data registration would hand a later subscriber the
     * previous run's numbers — reporting a stale result as a fresh one — and is
     * exactly what this asserts is absent.
     */
    it('never replays a completed run to a later subscriber', () => {
      let first: LoyaltyPlatformReconciliation | undefined;
      service.reconciliation(4).subscribe((value) => {
        first = value;
      });
      http
        .expectOne((candidate) => candidate.url === apiUrl('/loyalty/reconciliation'))
        .flush(envelope({ tenants_checked: 1, mismatches: 3, results: [] }));
      expect(first?.mismatches).toBe(3);

      let second: LoyaltyPlatformReconciliation | undefined;
      service.reconciliation(4).subscribe((value) => {
        second = value;
      });
      // Nothing was emitted from a cache: the value only arrives once a fresh
      // request the caller explicitly asked for is answered.
      expect(second).toBeUndefined();
      http
        .expectOne((candidate) => candidate.url === apiUrl('/loyalty/reconciliation'))
        .flush(envelope({ tenants_checked: 1, mismatches: 0, results: [] }));
      expect(second?.mismatches).toBe(0);
    });

    /**
     * The complement of the test above, and the one that would catch a
     * `shareReplay` bolted on "to avoid a duplicate request": the returned
     * observable is plain-cold, so it holds no buffered value to hand out and
     * is registered in no cache or prefetch path. Two subscriptions therefore
     * mean two runs — which is exactly why the component subscribes once, from
     * behind a ConfirmDialog, and never re-subscribes to a stored observable.
     */
    it('returns a cold observable holding no replayable buffer', () => {
      const run$ = service.reconciliation(4);
      run$.subscribe();
      run$.subscribe();

      const requests = http.match(
        (candidate) => candidate.url === apiUrl('/loyalty/reconciliation'),
      );
      expect(requests.length).toBe(2);
      requests.forEach((request) => request.flush(envelope(emptyReconciliation())));
    });

    /**
     * A 5xx here may mean the run exhausted time or memory **after** writing
     * some alerts. Re-issuing it automatically would repeat the whole job, so
     * recovery is a deliberate re-run through the confirm dialog — never a
     * `retry` operator.
     */
    it('does not auto-retry a failed run', () => {
      let failed = false;
      service.reconciliation(4).subscribe({ error: () => (failed = true) });

      http
        .expectOne((candidate) => candidate.url === apiUrl('/loyalty/reconciliation'))
        .flush(
          { success: false, statusCode: 500, message: 'Server Error' },
          {
            status: 500,
            statusText: 'Server Error',
          },
        );

      expect(failed).toBe(true);
      // `http.verify()` in afterEach fails the test if a retry was issued.
      http.expectNone((candidate) => candidate.url === apiUrl('/loyalty/reconciliation'));
    });
  });

  describe('riskAlerts', () => {
    it('serialises tenant_id and status in snake_case and never emits tenantId', () => {
      service
        .riskAlerts({ page: 2, per_page: 25, tenantId: 4, status: LoyaltyRiskAlertStatus.OPEN })
        .subscribe();

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/loyalty/risk-alerts'),
      );
      expect(request.request.params.get('page')).toBe('2');
      expect(request.request.params.get('per_page')).toBe('25');
      expect(request.request.params.get('tenant_id')).toBe('4');
      expect(request.request.params.get('status')).toBe('1');
      expect(request.request.params.has('tenantId')).toBe(false);
      request.flush(envelope(alertPage([])));
    });

    /** Only `tenant_id` and `status` are implemented; anything else is dropped. */
    it('emits only page, per_page, tenant_id and status', () => {
      service
        .riskAlerts({
          tenantId: 4,
          status: LoyaltyRiskAlertStatus.RESOLVED,
          search: 'drift',
          sort: { field: 'created_at', direction: 'asc' },
        } as never)
        .subscribe();

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/loyalty/risk-alerts'),
      );
      expect(request.request.params.keys().sort()).toEqual([
        'page',
        'per_page',
        'status',
        'tenant_id',
      ]);
      request.flush(envelope(alertPage([])));
    });

    /** `$request->integer('per_page', 15)` has no upper bound server-side. */
    it('clamps per_page to a whitelisted size', () => {
      service.riskAlerts({ per_page: 100000 }).subscribe();
      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/loyalty/risk-alerts'),
      );
      expect(request.request.params.get('per_page')).toBe('15');
      request.flush(envelope(alertPage([])));
    });

    /** A status outside 1–4 is accepted server-side and matches nothing. */
    it('drops an out-of-range status rather than emptying the queue silently', () => {
      service.riskAlerts({ status: 99 as never }).subscribe();
      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/loyalty/risk-alerts'),
      );
      expect(request.request.params.has('status')).toBe(false);
      request.flush(envelope(alertPage([])));
    });

    /**
     * Constraint 3: the block is `{current_page, last_page, total}` — no
     * `per_page`, no `from`, no `to`. It must normalize without throwing, and
     * `withRequestedPageSize` must restore the size the caller asked for
     * (`ApiClient` otherwise falls back to the row count, which is short on the
     * last page and makes the pager's size selector jump).
     */
    it('parses a pagination block lacking per_page, from and to', () => {
      let result: Paginated<LoyaltyRiskAlert> | undefined;
      service.riskAlerts({ page: 4, per_page: 25 }).subscribe((value) => {
        result = value;
      });

      http
        .expectOne((candidate) => candidate.url === apiUrl('/loyalty/risk-alerts'))
        .flush({
          success: true,
          statusCode: 200,
          data: {
            items: [alertRow()],
            pagination: { current_page: 4, last_page: 4, total: 76 },
          },
        });

      expect(result?.items.length).toBe(1);
      expect(result?.pagination.total).toBe(76);
      expect(result?.pagination.current_page).toBe(4);
      expect(result?.pagination.last_page).toBe(4);
      expect(result?.pagination.from).toBeNull();
      expect(result?.pagination.to).toBeNull();
      // Restored from the request, not inferred from the one row returned.
      expect(result?.pagination.per_page).toBe(25);
    });

    /** Raw Eloquent rows: unknown columns must survive, not break the parse. */
    it('passes an unrecognised column through untouched', () => {
      let result: Paginated<LoyaltyRiskAlert> | undefined;
      service.riskAlerts().subscribe((value) => {
        result = value;
      });

      http
        .expectOne((candidate) => candidate.url === apiUrl('/loyalty/risk-alerts'))
        .flush({
          success: true,
          statusCode: 200,
          data: {
            items: [{ ...alertRow(), a_column_added_upstream: 'surprise' }],
            pagination: { current_page: 1, last_page: 1, total: 1 },
          },
        });

      expect(result?.items[0]?.['a_column_added_upstream']).toBe('surprise');
      expect(result?.items[0]?.public_id).toBe('1e5a0000-0000-4000-8000-000000000000');
    });
  });

  it('never attaches X-Tenant-ID on any of the three endpoints', () => {
    service.overview().subscribe();
    const overview = http.expectOne(apiUrl('/loyalty/overview?page=1&per_page=15'));
    expect(overview.request.headers.has('X-Tenant-ID')).toBe(false);
    overview.flush(envelope(emptyOverview()));

    service.reconciliation(4).subscribe();
    const reconciliation = http.expectOne(
      (candidate) => candidate.url === apiUrl('/loyalty/reconciliation'),
    );
    expect(reconciliation.request.headers.has('X-Tenant-ID')).toBe(false);
    reconciliation.flush(envelope(emptyReconciliation()));

    service.riskAlerts({ tenantId: 4 }).subscribe();
    const alerts = http.expectOne((candidate) => candidate.url === apiUrl('/loyalty/risk-alerts'));
    expect(alerts.request.headers.has('X-Tenant-ID')).toBe(false);
    alerts.flush(envelope(alertPage([])));
  });
});

function envelope(data: unknown) {
  // All three actions call `successResponse($payload)` with no message argument.
  return { success: true, statusCode: 200, data };
}

function emptyOverview(): LoyaltyPlatformOverview {
  return {
    tenants: [],
    pagination: {
      mode: 'offset',
      current_page: 1,
      per_page: 15,
      last_page: 1,
      total: 0,
      from: null,
      to: null,
    },
    summary: {
      outstanding_points: 0,
      reserved_points: 0,
      available_points: 0,
      negative_points: 0,
      negative_tenants: 0,
    },
  };
}

function emptyReconciliation(): LoyaltyPlatformReconciliation {
  return { tenants_checked: 0, mismatches: 0, results: [] };
}

function alertPage(items: readonly LoyaltyRiskAlert[]) {
  return {
    items,
    pagination: { current_page: 1, last_page: 1, total: items.length },
  };
}

function alertRow(): LoyaltyRiskAlert {
  return {
    id: 88,
    public_id: '1e5a0000-0000-4000-8000-000000000000',
    tenant_id: 4,
    loyalty_account_id: 512,
    order_id: null,
    refund_id: null,
    adjustment_request_id: null,
    type: 1,
    severity: 2,
    status: LoyaltyRiskAlertStatus.OPEN,
    evidence: {
      cached_balance: 1200,
      ledger_sum: 1150,
      difference: 50,
      lot_remaining_sum: 1100,
      lot_difference: 100,
      cached_reserved: 0,
      active_reservation_sum: 25,
      reserved_difference: -25,
    },
    assigned_type: null,
    assigned_id: null,
    resolver_type: null,
    resolver_id: null,
    resolved_at: null,
    resolution_note: null,
    created_at: '2026-08-05T10:00:00.000000Z',
    updated_at: '2026-08-05T10:00:00.000000Z',
  };
}
