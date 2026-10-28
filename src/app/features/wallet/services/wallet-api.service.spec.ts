import { HttpContext, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { Paginated } from '@core/models/paginated.model';
import { WalletAccountStatus } from '@domain/enums/wallet-account-status';
import { WalletReconciliationCaseType } from '@domain/enums/wallet-reconciliation-case-type';
import { WalletReconciliationSeverity } from '@domain/enums/wallet-reconciliation-severity';
import { WalletReconciliationStatus } from '@domain/enums/wallet-reconciliation-status';
import {
  WalletAccountLifecycleResult,
  WalletPlatformInsights,
  WalletPlatformOverview,
  WalletReconciliationCaseRow,
} from '@domain/models/wallet.model';
import { apiUrl } from '../../../../testing/api-url';
import { WalletApiService } from './wallet-api.service';

/**
 * Asserted against `Modules/Wallet/routes/admin-api.php` — five routes, three
 * GETs and two POSTs, each with its own `permission:` middleware:
 *
 * ```php
 * GET  wallet/overview                     wallet.overview.show
 * GET  wallet/reconciliation-cases         wallet.reconciliation.show
 * GET  wallet/reconciliation-cases/{case}  wallet.reconciliation.show   whereUuid
 * POST wallet/accounts/{account}/freeze    wallet.accounts.compliance-freeze
 * POST wallet/accounts/{account}/unfreeze  wallet.accounts.compliance-unfreeze
 * ```
 */
describe('WalletApiService', () => {
  const CASE_UUID = '5b0d0c1e-3f2a-4a44-9c8e-8f2d6c1a7b90';
  const ACCOUNT_UUID = 'c1f4a2b3-8d55-4e77-b0a1-6f3c9d2e5a10';

  let service: WalletApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(WalletApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('overview', () => {
    it('GETs /wallet/overview with no params when unscoped', () => {
      service.overview().subscribe();

      const request = http.expectOne(apiUrl('/wallet/overview'));
      expect(request.request.method).toBe('GET');
      expect(request.request.params.keys()).toEqual([]);
      request.flush(envelope(overviewPayload()));
    });

    /**
     * The controller reads `$request->only(['tenant_id', 'currency_id'])`, so
     * the camelCase spelling every `EloquentFilter` list uses would be dropped
     * silently. The URL keeps camelCase; the wire is snake_case.
     */
    it('sends tenant_id and currency_id in snake_case', () => {
      service.overview({ tenant_id: 4, currency_id: 2 }).subscribe();

      const request = http.expectOne((candidate) => candidate.url === apiUrl('/wallet/overview'));
      expect(request.request.params.get('tenant_id')).toBe('4');
      expect(request.request.params.get('currency_id')).toBe('2');
      expect(request.request.params.has('tenantId')).toBe(false);
      expect(request.request.params.has('currencyId')).toBe(false);
      request.flush(envelope(overviewPayload()));
    });

    /** Flat aggregate: no `data[]`, no `items[]`, no `pagination`. */
    it('returns the flat aggregate with its money strings untouched', () => {
      let result: WalletPlatformOverview | undefined;
      service.overview().subscribe((value) => {
        result = value;
      });

      http.expectOne(apiUrl('/wallet/overview')).flush(envelope(overviewPayload()));

      expect(result?.total_posted_liability).toBe('152340.75');
      expect(result?.total_held).toBe('12000.00');
      expect(result?.total_available).toBe('-42.10');
      expect(typeof result?.total_posted_liability).toBe('string');
      expect(result?.total_accounts).toBe(812);
      expect(result?.open_cases).toBe(3);
      expect(result?.as_of).toBe('2026-09-04T10:00:00+00:00');
    });
  });

  /**
   * `GET wallet/overview/insights` — additive, on the **same**
   * `wallet.overview.show` grant, with two extra window params the controller
   * validates (`days` 7..90, `limit` 3..10).
   */
  describe('insights', () => {
    it('GETs /wallet/overview/insights with no params when unscoped', () => {
      service.insights().subscribe();

      const request = http.expectOne(apiUrl('/wallet/overview/insights'));
      expect(request.request.method).toBe('GET');
      expect(request.request.params.keys()).toEqual([]);
      request.flush(envelope(insightsPayload()));
    });

    it('sends every param in snake_case, never camelCase', () => {
      service.insights({ tenant_id: 4, currency_id: 2, days: 7, limit: 5 }).subscribe();

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/wallet/overview/insights'),
      );
      expect(request.request.params.get('tenant_id')).toBe('4');
      expect(request.request.params.get('currency_id')).toBe('2');
      expect(request.request.params.get('days')).toBe('7');
      expect(request.request.params.get('limit')).toBe('5');
      expect(request.request.params.has('tenantId')).toBe(false);
      request.flush(envelope(insightsPayload()));
    });

    /** Flat aggregate, money strings untouched, no pagination anywhere. */
    it('returns the sections with their money strings untouched', () => {
      let result: WalletPlatformInsights | undefined;
      service.insights().subscribe((value) => {
        result = value;
      });

      http.expectOne(apiUrl('/wallet/overview/insights')).flush(envelope(insightsPayload()));

      expect(result?.by_currency?.[0]?.posted_liability).toBe('152340.75');
      expect(typeof result?.by_currency?.[0]?.available_liability).toBe('string');
      expect(result?.by_status?.length).toBe(4);
      expect(result?.ledger_volume?.buckets?.length).toBe(2);
      expect(result?.hold_pressure?.overdue).toBe(2);
      expect(result?.top_balances?.[0]?.public_id).toBe(ACCOUNT_UUID);
      expect(result?.cases?.oldest_detected_at).toBe('2026-09-01 08:00:00');
    });

    /** No PII: the query does not join `users`, so no row may carry one. */
    it('never surfaces a customer identity on a top balance row', () => {
      let result: WalletPlatformInsights | undefined;
      service.insights().subscribe((value) => {
        result = value;
      });

      http.expectOne(apiUrl('/wallet/overview/insights')).flush(envelope(insightsPayload()));

      const row = result?.top_balances?.[0] ?? {};
      expect(Object.keys(row)).not.toContain('user_id');
      expect(Object.keys(row)).not.toContain('email');
    });
  });

  describe('listCases', () => {
    it('GETs /wallet/reconciliation-cases with page 1 and the server default per_page', () => {
      service.listCases().subscribe();

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/wallet/reconciliation-cases'),
      );
      expect(request.request.method).toBe('GET');
      expect(request.request.params.get('page')).toBe('1');
      expect(request.request.params.get('per_page')).toBe('15');
      request.flush(casesEnvelope([]));
    });

    it('sends only status and severity — never case_type, search, sort or tenant_id', () => {
      service
        .listCases({
          page: 2,
          per_page: 25,
          search: 'drift',
          status: WalletReconciliationStatus.INVESTIGATING,
          severity: WalletReconciliationSeverity.CRITICAL,
          sort: { field: 'detected_at', direction: 'desc' },
        })
        .subscribe();

      const request = http.expectOne(
        (candidate) => candidate.url === apiUrl('/wallet/reconciliation-cases'),
      );
      const params = request.request.params;
      expect(params.get('page')).toBe('2');
      expect(params.get('per_page')).toBe('25');
      expect(params.get('status')).toBe('2');
      expect(params.get('severity')).toBe('4');
      // Accepted by the controller but not an agreed filter for this screen.
      expect(params.has('case_type')).toBe(false);
      expect(params.has('caseType')).toBe(false);
      // `platformCases()` has no tenant predicate at all.
      expect(params.has('tenant_id')).toBe(false);
      expect(params.has('tenantId')).toBe(false);
      // The queue never advertises a term it does not transmit.
      expect(params.has('search')).toBe(false);
      // `latest()` is fixed; sort params would advertise absent control.
      expect(params.has('sortBy')).toBe(false);
      expect(params.has('sortDirection')).toBe(false);
      request.flush(casesEnvelope([]));
    });

    it('clamps per_page to the server range of 1–100', () => {
      service.listCases({ per_page: 500 }).subscribe();
      const tooLarge = http.expectOne(
        (candidate) => candidate.url === apiUrl('/wallet/reconciliation-cases'),
      );
      expect(tooLarge.request.params.get('per_page')).toBe('100');
      tooLarge.flush(casesEnvelope([]));

      service.listCases({ per_page: 0 }).subscribe();
      const tooSmall = http.expectOne(
        (candidate) => candidate.url === apiUrl('/wallet/reconciliation-cases'),
      );
      expect(tooSmall.request.params.get('per_page')).toBe('15');
      tooSmall.flush(casesEnvelope([]));
    });

    /**
     * `platformCases()` returns `{ items, pagination: { current_page,
     * last_page, total } }` — an `items` envelope with **no `per_page`**, no
     * `from` and no `to`. `ApiClient` normalizes it (falling back to the row
     * count), and `withRequestedPageSize` restores the size actually requested
     * so the page-size selector cannot jump to the short last page's row count.
     */
    it('parses the items envelope whose pagination block omits per_page', () => {
      let result: Paginated<WalletReconciliationCaseRow> | undefined;
      service.listCases({ page: 3, per_page: 25 }).subscribe((value) => {
        result = value;
      });

      http
        .expectOne((candidate) => candidate.url === apiUrl('/wallet/reconciliation-cases'))
        .flush({
          success: true,
          statusCode: 200,
          data: {
            items: [caseRow(), caseRow()],
            pagination: { current_page: 3, last_page: 3, total: 52 },
          },
        });

      expect(result?.items).toHaveLength(2);
      expect(result?.pagination.total).toBe(52);
      expect(result?.pagination.current_page).toBe(3);
      expect(result?.pagination.last_page).toBe(3);
      // Not `2` — the requested size is restored over the row-count fallback.
      expect(result?.pagination.per_page).toBe(25);
    });

    it('keeps the raw int enums on a row, with no *_label anywhere', () => {
      let result: Paginated<WalletReconciliationCaseRow> | undefined;
      service.listCases().subscribe((value) => {
        result = value;
      });

      http
        .expectOne((candidate) => candidate.url === apiUrl('/wallet/reconciliation-cases'))
        .flush(casesEnvelope([caseRow()]));

      const row = result?.items[0];
      expect(row?.status).toBe(WalletReconciliationStatus.OPEN);
      expect(row?.severity).toBe(WalletReconciliationSeverity.HIGH);
      expect(row?.case_type).toBe(WalletReconciliationCaseType.BALANCE_DRIFT);
      expect(row?.['status_label']).toBeUndefined();
      expect(row?.difference_amount).toBe('12.50');
    });
  });

  describe('showCase', () => {
    it('GETs the UUID path and unwraps the { case } payload', () => {
      let result: WalletReconciliationCaseRow | undefined;
      service.showCase(CASE_UUID).subscribe((value) => {
        result = value;
      });

      const request = http.expectOne(apiUrl(`/wallet/reconciliation-cases/${CASE_UUID}`));
      expect(request.request.method).toBe('GET');
      request.flush(envelope({ case: caseRow() }));

      expect(result?.public_id).toBe(CASE_UUID);
    });

    it('yields undefined when the envelope carries no case', () => {
      let result: WalletReconciliationCaseRow | undefined = caseRow();
      service.showCase(CASE_UUID).subscribe((value) => {
        result = value;
      });

      http.expectOne(apiUrl(`/wallet/reconciliation-cases/${CASE_UUID}`)).flush(envelope({}));
      expect(result).toBeUndefined();
    });
  });

  describe('freeze / unfreeze', () => {
    it('POSTs the freeze path with a snake_case body', () => {
      service
        .freeze(ACCOUNT_UUID, { tenant_id: 4, reason_code: 'AML_REVIEW', note: 'Ticket 8891' })
        .subscribe();

      const request = http.expectOne(apiUrl(`/wallet/accounts/${ACCOUNT_UUID}/freeze`));
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({
        tenant_id: 4,
        reason_code: 'AML_REVIEW',
        note: 'Ticket 8891',
      });
      // The camelCase spelling would come back as a 422 on `reason_code`.
      expect(Object.keys(request.request.body as object)).not.toContain('reasonCode');
      request.flush(envelope({ account: lifecycleAccount() }));
    });

    it('POSTs the unfreeze path and omits a blank note rather than sending null', () => {
      let result: WalletAccountLifecycleResult | undefined;
      service
        .unfreeze(ACCOUNT_UUID, { tenant_id: 4, reason_code: 'CLEARED', note: '   ' })
        .subscribe((value) => {
          result = value;
        });

      const request = http.expectOne(apiUrl(`/wallet/accounts/${ACCOUNT_UUID}/unfreeze`));
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ tenant_id: 4, reason_code: 'CLEARED' });
      request.flush(envelope({ account: lifecycleAccount() }));

      expect(result?.public_id).toBe(ACCOUNT_UUID);
      expect(result?.status?.value).toBe(WalletAccountStatus.FROZEN);
      expect(result?.status?.name).toBe('FROZEN');
    });

    it('forwards the caller HttpContext so a dialog can suppress the global 403 toast', () => {
      service
        .freeze(
          ACCOUNT_UUID,
          { tenant_id: 4, reason_code: 'AML_REVIEW' },
          { context: new HttpContext() },
        )
        .subscribe();

      const request = http.expectOne(apiUrl(`/wallet/accounts/${ACCOUNT_UUID}/freeze`));
      expect(request.request.context).toBeInstanceOf(HttpContext);
      request.flush(envelope({ account: lifecycleAccount() }));
    });

    /**
     * Freeze is allowed only from `ACTIVE` and unfreeze only from `FROZEN`;
     * anything else raises `WalletStateConflictException` → 409
     * `wallet-state-conflict`. These two assert the **transport** only —
     * normalizing an `HttpErrorResponse` into the `ApiError` shape is the error
     * interceptor's job, covered in its own spec. What matters here is that 409
     * and 404 are real, propagated statuses on this surface and are never
     * swallowed into a success.
     */
    it('propagates a 409 wallet-state-conflict to the caller', async () => {
      const result = firstValueFrom(
        service.freeze(ACCOUNT_UUID, { tenant_id: 4, reason_code: 'AML_REVIEW' }),
      );

      http.expectOne(apiUrl(`/wallet/accounts/${ACCOUNT_UUID}/freeze`)).flush(
        {
          data: null,
          success: false,
          statusCode: 409,
          message: 'The wallet account is not in a state that allows this transition.',
          errors: ['wallet-state-conflict'],
        },
        { status: 409, statusText: 'Conflict' },
      );

      await expect(result).rejects.toMatchObject({
        status: 409,
        error: { errors: ['wallet-state-conflict'] },
      });
    });

    /** A wrong (account, tenant) pair is deliberately a 404, never a 403. */
    it('propagates a 404 for an account that does not belong to the body tenant', async () => {
      const result = firstValueFrom(
        service.freeze(ACCOUNT_UUID, { tenant_id: 999, reason_code: 'AML_REVIEW' }),
      );

      http.expectOne(apiUrl(`/wallet/accounts/${ACCOUNT_UUID}/freeze`)).flush(
        {
          data: null,
          success: false,
          statusCode: 404,
          message: 'Not found',
          errors: ['wallet-not-found'],
        },
        { status: 404, statusText: 'Not Found' },
      );

      await expect(result).rejects.toMatchObject({ status: 404 });
    });
  });

  /**
   * `X-Tenant-ID` belongs to the vendor portal and the guest storefront. On this
   * surface the tenant travels in the query (overview) or the body
   * (freeze/unfreeze) — never in a header.
   */
  it('never attaches X-Tenant-ID on any of the five routes', () => {
    service.overview({ tenant_id: 4 }).subscribe();
    const overview = http.expectOne((candidate) => candidate.url === apiUrl('/wallet/overview'));
    expect(overview.request.headers.has('X-Tenant-ID')).toBe(false);
    overview.flush(envelope(overviewPayload()));

    service.listCases().subscribe();
    const cases = http.expectOne(
      (candidate) => candidate.url === apiUrl('/wallet/reconciliation-cases'),
    );
    expect(cases.request.headers.has('X-Tenant-ID')).toBe(false);
    cases.flush(casesEnvelope([]));

    service.showCase(CASE_UUID).subscribe();
    const show = http.expectOne(apiUrl(`/wallet/reconciliation-cases/${CASE_UUID}`));
    expect(show.request.headers.has('X-Tenant-ID')).toBe(false);
    show.flush(envelope({ case: caseRow() }));

    service.freeze(ACCOUNT_UUID, { tenant_id: 4, reason_code: 'AML' }).subscribe();
    const freeze = http.expectOne(apiUrl(`/wallet/accounts/${ACCOUNT_UUID}/freeze`));
    expect(freeze.request.headers.has('X-Tenant-ID')).toBe(false);
    freeze.flush(envelope({ account: lifecycleAccount() }));

    service.unfreeze(ACCOUNT_UUID, { tenant_id: 4, reason_code: 'AML' }).subscribe();
    const unfreeze = http.expectOne(apiUrl(`/wallet/accounts/${ACCOUNT_UUID}/unfreeze`));
    expect(unfreeze.request.headers.has('X-Tenant-ID')).toBe(false);
    unfreeze.flush(envelope({ account: lifecycleAccount() }));
  });
});

function envelope(data: unknown) {
  return { success: true, statusCode: 200, data };
}

function casesEnvelope(items: readonly WalletReconciliationCaseRow[]) {
  return {
    success: true,
    statusCode: 200,
    data: {
      items,
      pagination: { current_page: 1, last_page: 1, total: items.length },
    },
  };
}

function insightsPayload(): WalletPlatformInsights {
  return {
    by_currency: [
      {
        currency_id: 1,
        currency_code: 'SAR',
        posted_liability: '152340.75',
        held_amount: '12000.00',
        available_liability: '140340.75',
        accounts: 800,
      },
      {
        currency_id: 2,
        currency_code: 'USD',
        posted_liability: '900.00',
        held_amount: '0.00',
        available_liability: '900.00',
        accounts: 12,
      },
    ],
    // Every case of the enum, including the empty ones.
    by_status: [
      {
        status: WalletAccountStatus.ACTIVE,
        accounts: 780,
        posted_liability: '150000.00',
        held_amount: '12000.00',
      },
      {
        status: WalletAccountStatus.FROZEN,
        accounts: 6,
        posted_liability: '2340.75',
        held_amount: '0.00',
      },
      {
        status: WalletAccountStatus.CLOSING,
        accounts: 5,
        posted_liability: '900.00',
        held_amount: '0.00',
      },
      {
        status: WalletAccountStatus.CLOSED,
        accounts: 21,
        posted_liability: '0.00',
        held_amount: '0.00',
      },
    ],
    ledger_volume: {
      days: 30,
      from: '2026-08-06',
      to: '2026-09-04',
      buckets: [
        {
          bucket: '2026-09-03',
          credit_amount: '100.00',
          debit_amount: '40.00',
          credit_count: 3,
          debit_count: 1,
        },
        {
          bucket: '2026-09-04',
          credit_amount: '0.00',
          debit_amount: '0.00',
          credit_count: 0,
          debit_count: 0,
        },
      ],
      totals: {
        credit_amount: '100.00',
        debit_amount: '40.00',
        credit_count: 3,
        debit_count: 1,
        net_amount: '60.00',
      },
    },
    hold_pressure: {
      active_holds: 9,
      active_amount: '12000.00',
      expiring_24h: 4,
      expiring_24h_amount: '500.00',
      overdue: 2,
      overdue_amount: '120.00',
      pending_adjustments: 1,
      pending_adjustment_amount: '10.00',
    },
    top_balances: [
      {
        public_id: 'c1f4a2b3-8d55-4e77-b0a1-6f3c9d2e5a10',
        tenant_id: 4,
        tenant_name: 'Northwind',
        currency_code: 'SAR',
        balance: '9000.00',
        held_balance: '250.00',
        status: WalletAccountStatus.ACTIVE,
      },
    ],
    cases: {
      by_severity: [
        { severity: WalletReconciliationSeverity.LOW, cases: 0 },
        { severity: WalletReconciliationSeverity.CRITICAL, cases: 3 },
      ],
      by_type: [{ case_type: WalletReconciliationCaseType.BALANCE_DRIFT, cases: 3 }],
      // Raw SQL datetime — `DB::table()` bypasses every cast.
      oldest_detected_at: '2026-09-01 08:00:00',
    },
    as_of: '2026-09-04T10:00:00+00:00',
  };
}

function overviewPayload(): WalletPlatformOverview {
  return {
    total_posted_liability: '152340.75',
    total_held: '12000.00',
    // `bcsub` may legitimately go negative — an over-held account set.
    total_available: '-42.10',
    total_accounts: 812,
    frozen_accounts: 6,
    closed_accounts: 21,
    open_cases: 3,
    as_of: '2026-09-04T10:00:00+00:00',
  };
}

function caseRow(): WalletReconciliationCaseRow {
  return {
    id: 41,
    public_id: '5b0d0c1e-3f2a-4a44-9c8e-8f2d6c1a7b90',
    tenant_id: 4,
    wallet_account_id: 1207,
    case_type: WalletReconciliationCaseType.BALANCE_DRIFT,
    severity: WalletReconciliationSeverity.HIGH,
    status: WalletReconciliationStatus.OPEN,
    deduplication_key: 'balance_drift:1207',
    expected_amount: '500.00',
    actual_amount: '487.50',
    difference_amount: '12.50',
    evidence: { ledger_sum: '487.50', account_balance: '500.00' },
    assigned_to_type: null,
    assigned_to_id: null,
    resolution_note: null,
    compensating_ledger_entry_id: null,
    detected_at: '2026-09-01T08:15:00+00:00',
    last_detected_at: '2026-09-04T08:15:00+00:00',
    resolved_at: null,
    created_at: '2026-09-01T08:15:00+00:00',
    updated_at: '2026-09-04T08:15:00+00:00',
  };
}

function lifecycleAccount(): WalletAccountLifecycleResult {
  return {
    public_id: 'c1f4a2b3-8d55-4e77-b0a1-6f3c9d2e5a10',
    status: {
      value: WalletAccountStatus.FROZEN,
      name: 'FROZEN',
      // A translation key, not display copy — the frontend owns the wording.
      label: 'wallet::app.account-status.frozen',
    },
    frozen_at: '2026-09-04T10:05:00+00:00',
    closing_at: null,
    closed_at: null,
  };
}
