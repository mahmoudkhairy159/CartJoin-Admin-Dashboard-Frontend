import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { WalletAccountStatus } from '@domain/enums/wallet-account-status';
import { WalletReconciliationCaseType } from '@domain/enums/wallet-reconciliation-case-type';
import { WalletReconciliationSeverity } from '@domain/enums/wallet-reconciliation-severity';
import { WalletReconciliationStatus } from '@domain/enums/wallet-reconciliation-status';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  WalletPlatformInsights,
  WalletPlatformOverview,
  WalletReconciliationCaseRow,
} from '@domain/models/wallet.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { WalletApiService } from '../../services/wallet-api.service';
import { WalletOverviewComponent } from './wallet-overview.component';

const CASE_UUID = '5b0d0c1e-3f2a-4a44-9c8e-8f2d6c1a7b90';
const ACCOUNT_UUID = 'c1f4a2b3-8d55-4e77-b0a1-6f3c9d2e5a10';

/**
 * The screen composes **three** independent sources — the flat `overview`
 * totals, the additive `insights` aggregate and the reconciliation queue — so
 * the cases that matter most are the per-tile degradations: one source failing
 * must not take the others, or the page, down with it.
 */
describe('WalletOverviewComponent', () => {
  let fixture: ComponentFixture<WalletOverviewComponent>;
  let api: {
    overview: ReturnType<typeof vi.fn>;
    insights: ReturnType<typeof vi.fn>;
    listCases: ReturnType<typeof vi.fn>;
  };
  let navigate: Router['navigate'] & ReturnType<typeof vi.fn>;

  interface ConfigureOptions {
    overview?: Observable<WalletPlatformOverview | undefined | never>;
    insights?: Observable<WalletPlatformInsights | undefined | never>;
    cases?: Observable<Paginated<WalletReconciliationCaseRow> | undefined | never>;
    query?: Record<string, string>;
    canReconcile?: boolean;
  }

  function configure(options: ConfigureOptions = {}) {
    // A few cases re-configure mid-test to vary an aggregate; the module is
    // already instantiated by then, so it is torn down rather than
    // reconfigured in place.
    TestBed.resetTestingModule();

    api = {
      overview: vi.fn(() => options.overview ?? of(overview())),
      insights: vi.fn(() => options.insights ?? of(insights())),
      listCases: vi.fn(() => options.cases ?? of(casePage())),
    };
    const queryParamMap = convertToParamMap(options.query ?? {});
    navigate = vi.fn(() => Promise.resolve(true)) as typeof navigate;
    const canReconcile = options.canReconcile ?? true;

    TestBed.configureTestingModule({
      imports: [WalletOverviewComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: WalletApiService, useValue: api },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(dropdownPage()) } },
        { provide: CurrenciesApiService, useValue: { listDropdown: () => of(dropdownPage()) } },
        // `has` as well as `hasAny`: the top-balances tenant column renders an
        // `app-entity-link`, which gates its own destination through `has`.
        {
          provide: PermissionService,
          useValue: { has: () => canReconcile, hasAny: () => canReconcile },
        },
        { provide: SessionStore, useValue: { admin: () => ({ role: null }) } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of({}),
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();

    TestBed.inject(Router).navigate = navigate;

    fixture = TestBed.createComponent(WalletOverviewComponent);
    fixture.detectChanges();
  }

  it('loads all three sources on open, sending no scope params', () => {
    configure();

    expect(fixture.componentInstance.status('overview')).toBe('ready');
    expect(fixture.componentInstance.status('insights')).toBe('ready');
    expect(fixture.componentInstance.status('recentCases')).toBe('ready');
    expect(api.overview).toHaveBeenCalledWith({ tenant_id: undefined, currency_id: undefined });
    expect(api.insights).toHaveBeenCalledWith({
      tenant_id: undefined,
      currency_id: undefined,
      days: 30,
      limit: 5,
    });
    expect(api.listCases).toHaveBeenCalledWith({
      status: WalletReconciliationStatus.OPEN,
      per_page: 5,
      tenantId: undefined,
    });
  });

  /**
   * The money figures are bcmath strings (CLAUDE.md hard rule 6). They reach
   * the DOM byte-for-byte: no separator, no rounding, no `parseFloat`.
   */
  it('renders every money string verbatim, including the per-currency legend', () => {
    configure({ query: { currencyId: '1' } });
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('152340.75');
    expect(text).toContain('12000.00');
    expect(text).toContain('-42.10');
    expect(text).not.toContain('152,340.75');
    // The per-currency legend is the figure an operator actually reads; the
    // donut only plots a coerced number.
    expect(text).toContain('900.00');
  });

  it('tints a negative available balance without parsing it', () => {
    configure();

    expect(fixture.componentInstance.money('total_available')).toBe('-42.10');
    expect(fixture.componentInstance.availableTone()).toBe('danger');

    configure({ overview: of({ ...overview(), total_available: '140340.75' }) });
    expect(fixture.componentInstance.availableTone()).toBe('neutral');
  });

  it('degrades a missing money figure to the em-dash rather than coercing it', () => {
    configure({ overview: of({ ...overview(), total_held: undefined as unknown as string }) });

    expect(fixture.componentInstance.money('total_held')).toBe('wallet.emptyValue');
    expect(fixture.componentInstance.count('total_accounts')).toBe('812');
  });

  it('renders per-currency amounts and hides unscoped money totals and rankings', () => {
    configure();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="wallet-overview-currency-legend"]')).not.toBeNull();
    for (const key of [
      'posted',
      'held',
      'available',
      'credited',
      'movement-chart',
      'top-balances',
    ]) {
      expect(host.querySelector(`[data-testid="wallet-overview-${key}"]`)).toBeNull();
    }
  });

  it('exposes the credited/debited totals for the window as strings', () => {
    configure();

    expect(fixture.componentInstance.creditedThisPeriod()).toBe('100.00');
    expect(fixture.componentInstance.debitedThisPeriod()).toBe('40.00');
  });

  /**
   * Buckets are `YYYY-MM-DD` with no zone; labelling them through a `Date`
   * would shift the last bucket for any operator west of UTC.
   */
  it('labels ledger buckets by slicing the date string, not through a Date', () => {
    configure();

    expect(fixture.componentInstance.ledgerCategories()).toEqual(['09-03', '09-04']);
  });

  it('renders the full account-status breakdown, including ACTIVE and CLOSING', () => {
    configure();
    const statuses = fixture.componentInstance.byStatus().map((row) => row.status);

    expect(statuses).toContain(WalletAccountStatus.ACTIVE);
    expect(statuses).toContain(WalletAccountStatus.CLOSING);
    expect(fixture.componentInstance.statusTotal()).toBe(812);
    expect(fixture.componentInstance.statusShare({ status: 1, accounts: 780 })).toBeGreaterThan(90);
  });

  /**
   * The old screen hid its drill-down exactly when everything was healthy.
   * Every row is now rendered whatever the figures say.
   */
  it('always renders the attention list, including when every figure is zero', () => {
    const quiet = insights();
    configure({
      overview: of({ ...overview(), open_cases: 0 }),
      insights: of({
        ...quiet,
        hold_pressure: {
          active_holds: 0,
          active_amount: '0.00',
          expiring_24h: 0,
          expiring_24h_amount: '0.00',
          overdue: 0,
          overdue_amount: '0.00',
          pending_adjustments: 0,
          pending_adjustment_amount: '0.00',
        },
      }),
    });
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.attention().length).toBe(4);
    expect(host.querySelector('[data-testid="wallet-overview-attention"]')).not.toBeNull();
    expect(host.querySelectorAll('[data-testid="wallet-overview-attention"] li').length).toBe(4);
    expect(fixture.componentInstance.hasOpenCases()).toBe(false);
  });

  /** Only the open-cases row has a destination on this guard. */
  it('offers a link only on the attention row that has a screen to reach', () => {
    configure();
    const rows = fixture.componentInstance.attention();

    expect(rows.find((row) => row.id === 'open-cases')?.link).toEqual([
      '/wallet',
      'reconciliation-cases',
    ]);
    expect(rows.find((row) => row.id === 'overdue-holds')?.link).toBeNull();
    expect(rows.find((row) => row.id === 'pending-adjustments')?.permission).toBeNull();
  });

  /** No admin account-detail route exists, so the table must not be clickable. */
  it('renders the largest balances with no row link and no paginator', () => {
    configure({ query: { currencyId: '1' } });
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="wallet-overview-top-balances"]')).not.toBeNull();
    expect(host.querySelector('mat-paginator')).toBeNull();
    expect(host.querySelector('.mat-mdc-paginator')).toBeNull();
    expect(host.textContent).toContain('9000.00');
  });

  // ------------------------------------------------------------------
  // Scope and window
  // ------------------------------------------------------------------

  it('refetches with snake_case params and writes camelCase to the URL', () => {
    configure();

    fixture.componentInstance.tenantControl.setValue(4);
    fixture.detectChanges();

    expect(api.overview).toHaveBeenLastCalledWith({ tenant_id: 4, currency_id: undefined });
    expect(api.insights).toHaveBeenLastCalledWith({
      tenant_id: 4,
      currency_id: undefined,
      days: 30,
      limit: 5,
    });
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { tenantId: 4, currencyId: null, days: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );
    expect(fixture.componentInstance.isAllTenants()).toBe(false);
  });

  it('restores scope and window from the camelCase URL params on open', () => {
    configure({ query: { tenantId: '7', currencyId: '3', days: '90' } });

    expect(fixture.componentInstance.period()).toBe(90);
    expect(api.insights).toHaveBeenCalledWith({
      tenant_id: 7,
      currency_id: 3,
      days: 90,
      limit: 5,
    });
    expect(fixture.componentInstance.tenantControl.value).toBe(7);
  });

  /** A window the controller would 422 on degrades to the default. */
  it('ignores an out-of-range window in the URL', () => {
    configure({ query: { days: '365' } });

    expect(fixture.componentInstance.period()).toBe(30);
    expect(api.insights).toHaveBeenCalledWith(expect.objectContaining({ days: 30 }));
  });

  it('refetches only the windowed aggregate when the period changes', () => {
    configure();
    const overviewCalls = api.overview.mock.calls.length;

    fixture.componentInstance.selectPeriod(7);
    fixture.detectChanges();

    expect(api.insights).toHaveBeenLastCalledWith(expect.objectContaining({ days: 7 }));
    expect(api.overview.mock.calls.length).toBe(overviewCalls);
    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ queryParams: { tenantId: null, currencyId: null, days: 7 } }),
    );
  });

  it('drops a cleared param from the URL rather than leaving it empty', () => {
    configure({ query: { tenantId: '7' } });

    fixture.componentInstance.clearScope();
    fixture.detectChanges();

    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ queryParams: { tenantId: null, currencyId: null, days: null } }),
    );
  });

  // ------------------------------------------------------------------
  // Degradation
  // ------------------------------------------------------------------

  /** The whole point of splitting the aggregates: one failure, one tile. */
  it('keeps the flat totals when the insights aggregate fails', () => {
    configure({
      query: { currencyId: '1' },
      insights: throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError),
    });

    expect(fixture.componentInstance.status('overview')).toBe('ready');
    expect(fixture.componentInstance.status('insights')).toBe('error');
    expect(fixture.componentInstance.errorMessage('insights')).toBe('Boom');
    expect(fixture.componentInstance.money('total_posted_liability')).toBe('152340.75');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('152340.75');
  });

  it('keeps the insights tiles when the flat aggregate fails', () => {
    configure({ overview: throwError(() => ({ statusCode: 500, message: 'Down' }) as ApiError) });

    expect(fixture.componentInstance.status('overview')).toBe('error');
    expect(fixture.componentInstance.status('insights')).toBe('ready');
    expect(fixture.componentInstance.byCurrency().length).toBe(2);
  });

  it('retries one source without refetching the others', () => {
    configure();
    const overviewCalls = api.overview.mock.calls.length;

    fixture.componentInstance.retrySource('insights');
    fixture.detectChanges();

    expect(api.insights.mock.calls.length).toBe(2);
    expect(api.overview.mock.calls.length).toBe(overviewCalls);
  });

  it('refreshes every source on the header refresh', () => {
    configure();

    fixture.componentInstance.retry();
    fixture.detectChanges();

    expect(api.overview.mock.calls.length).toBe(2);
    expect(api.insights.mock.calls.length).toBe(2);
    expect(api.listCases.mock.calls.length).toBe(2);
  });

  /**
   * `wallet.reconciliation.show` is a grant independent of the overview's. An
   * operator without it must not even issue the request, or the interceptor
   * would toast a 403 for a panel they never asked for.
   */
  it('hides the case panel and issues no request without the reconciliation grant', () => {
    configure({ canReconcile: false });
    const host = fixture.nativeElement as HTMLElement;

    expect(api.listCases).not.toHaveBeenCalled();
    expect(fixture.componentInstance.status('recentCases')).toBe('hidden');
    expect(host.querySelector('[data-testid="wallet-overview-recent-cases"]')).toBeNull();
  });

  it('links a case row by its UUID and degrades a row without one', () => {
    configure();
    const row = fixture.componentInstance.recentCases()[0]!;

    expect(fixture.componentInstance.caseLink(row)).toEqual([
      '/wallet',
      'reconciliation-cases',
      CASE_UUID,
    ]);
    expect(fixture.componentInstance.caseLink({ public_id: null })).toBeNull();
  });

  it('renders an empty body as empty tiles rather than an error', () => {
    configure({ overview: of(undefined), insights: of(undefined) });

    expect(fixture.componentInstance.status('overview')).toBe('ready');
    expect(fixture.componentInstance.overview()).toBeNull();
    expect(fixture.componentInstance.byCurrency()).toEqual([]);
    expect(fixture.componentInstance.attention().length).toBe(4);
  });
});

function overview(): WalletPlatformOverview {
  return {
    total_posted_liability: '152340.75',
    total_held: '12000.00',
    total_available: '-42.10',
    total_accounts: 812,
    frozen_accounts: 6,
    closed_accounts: 21,
    open_cases: 3,
    as_of: '2026-09-04T10:00:00+00:00',
  };
}

function insights(): WalletPlatformInsights {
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
        public_id: ACCOUNT_UUID,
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
      oldest_detected_at: '2026-09-01 08:00:00',
    },
    as_of: '2026-09-04T10:00:00+00:00',
  };
}

function casePage(): Paginated<WalletReconciliationCaseRow> {
  return {
    items: [
      {
        public_id: CASE_UUID,
        tenant_id: 4,
        severity: WalletReconciliationSeverity.CRITICAL,
        status: WalletReconciliationStatus.OPEN,
        case_type: WalletReconciliationCaseType.BALANCE_DRIFT,
        detected_at: '2026-09-01 08:00:00',
      },
    ],
    pagination: { total: 1, per_page: 5, current_page: 1, last_page: 1, from: 1, to: 1 },
  };
}

function dropdownPage(): Paginated<DropdownOption> {
  return {
    items: [],
    pagination: { total: 0, per_page: 100, current_page: 1, last_page: 1, from: null, to: null },
  };
}
