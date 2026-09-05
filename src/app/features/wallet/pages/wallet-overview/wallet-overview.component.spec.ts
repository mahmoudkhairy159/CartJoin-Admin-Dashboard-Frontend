import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { WalletPlatformOverview } from '@domain/models/wallet.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { WalletApiService } from '../../services/wallet-api.service';
import { WalletOverviewComponent } from './wallet-overview.component';

describe('WalletOverviewComponent', () => {
  let fixture: ComponentFixture<WalletOverviewComponent>;
  let api: { overview: ReturnType<typeof vi.fn> };
  let navigate: Router['navigate'] & ReturnType<typeof vi.fn>;

  function configure(
    response: Observable<WalletPlatformOverview | undefined | never>,
    initialQuery: Record<string, string> = {},
  ) {
    // A couple of cases re-configure mid-test to vary the aggregate; the module
    // is already instantiated by then, so it is torn down rather than
    // reconfigured in place.
    TestBed.resetTestingModule();

    api = { overview: vi.fn(() => response) };
    const queryParamMap = convertToParamMap(initialQuery);
    navigate = vi.fn(() => Promise.resolve(true)) as typeof navigate;

    TestBed.configureTestingModule({
      imports: [WalletOverviewComponent],
      providers: [
        provideRouter([]),
        provideTranslateStub(),
        { provide: WalletApiService, useValue: api },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(dropdownPage()) } },
        { provide: CurrenciesApiService, useValue: { listDropdown: () => of(dropdownPage()) } },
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

  it('loads the unscoped aggregate on open, sending neither param', () => {
    configure(of(overview()));

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(api.overview).toHaveBeenCalledWith({ tenant_id: undefined, currency_id: undefined });
  });

  /**
   * A flat, non-paginated aggregate — there is nothing to page and no list
   * envelope, so none of the list chrome may appear.
   */
  it('renders no paginator, data-table, filter-bar or export control', () => {
    configure(of(overview()));
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('mat-paginator')).toBeNull();
    expect(host.querySelector('.mat-mdc-paginator')).toBeNull();
    expect(host.querySelector('app-data-table')).toBeNull();
    expect(host.querySelector('app-filter-bar')).toBeNull();
    expect(host.querySelector('app-export-button')).toBeNull();
  });

  /**
   * The three liability figures are bcmath money strings (CLAUDE.md hard rule
   * 6). They reach the DOM byte-for-byte: no thousands separator, no rounding,
   * no locale reshaping, no `parseFloat`.
   */
  it('renders the money strings verbatim', () => {
    configure(of(overview()));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('152340.75');
    expect(text).toContain('12000.00');
    expect(text).toContain('-42.10');
    expect(text).not.toContain('152,340.75');
  });

  it('tints a negative available balance without parsing it', () => {
    configure(of(overview()));
    const instance = fixture.componentInstance;

    expect(instance.money('total_available')).toBe('-42.10');
    expect(instance.availableTone()).toBe('danger');
  });

  it('keeps a non-negative available balance neutral', () => {
    configure(of({ ...overview(), total_available: '140340.75' }));

    expect(fixture.componentInstance.availableTone()).toBe('neutral');
  });

  it('renders the counters as plain integers in their own tiles', () => {
    configure(of(overview()));
    const instance = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;

    expect(instance.count('total_accounts')).toBe('812');
    expect(instance.count('open_cases')).toBe('3');
    expect(
      host.querySelectorAll('[data-testid="wallet-overview-money"] app-stat-card').length,
    ).toBe(3);
    expect(
      host.querySelectorAll('[data-testid="wallet-overview-counts"] app-stat-card').length,
    ).toBe(4);
  });

  it('degrades a missing or non-string money figure to the em-dash rather than coercing it', () => {
    configure(of({ ...overview(), total_held: undefined as unknown as string }));

    expect(fixture.componentInstance.money('total_held')).toBe('wallet.emptyValue');
    expect(fixture.componentInstance.count('total_accounts')).toBe('812');
  });

  it('shows the all-tenants badge while unscoped and the as-of stamp', () => {
    configure(of(overview()));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.isAllTenants()).toBe(true);
    expect(host.querySelector('[data-testid="wallet-overview-all-tenants"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="wallet-overview-as-of"]')).not.toBeNull();
  });

  /**
   * `platformOverview()` reads `tenant_id` / `currency_id` off the request, so
   * the wire spelling is snake_case — while the URL keeps the dashboard-wide
   * camelCase, which is what makes a narrowed view shareable.
   */
  it('refetches with snake_case params and writes camelCase to the URL', () => {
    configure(of(overview()));

    fixture.componentInstance.tenantControl.setValue(4);
    fixture.detectChanges();

    expect(api.overview).toHaveBeenLastCalledWith({ tenant_id: 4, currency_id: undefined });
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { tenantId: 4, currencyId: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      }),
    );
    expect(fixture.componentInstance.isAllTenants()).toBe(false);

    fixture.componentInstance.currencyControl.setValue(2);
    fixture.detectChanges();
    expect(api.overview).toHaveBeenLastCalledWith({ tenant_id: 4, currency_id: 2 });
  });

  it('restores the scope from the camelCase URL params on open', () => {
    configure(of(overview()), { tenantId: '7', currencyId: '3' });

    expect(api.overview).toHaveBeenCalledWith({ tenant_id: 7, currency_id: 3 });
    expect(fixture.componentInstance.tenantControl.value).toBe(7);
    expect(fixture.componentInstance.currencyControl.value).toBe(3);
    expect(fixture.componentInstance.isAllTenants()).toBe(false);
  });

  it('drops a cleared param from the URL rather than leaving it empty', () => {
    configure(of(overview()), { tenantId: '7' });

    fixture.componentInstance.clearScope();
    fixture.detectChanges();

    expect(navigate).toHaveBeenLastCalledWith(
      [],
      expect.objectContaining({ queryParams: { tenantId: null, currencyId: null } }),
    );
  });

  /**
   * The queue link is gated on `wallet.reconciliation.show`, a grant
   * independent of the overview's — so it is rendered through
   * `*appHasPermission` and never as an unconditional link.
   */
  it('offers the reconciliation queue link only when open cases exist', () => {
    configure(of(overview()));
    expect(fixture.componentInstance.hasOpenCases()).toBe(true);
    expect(fixture.componentInstance.openCasesTone()).toBe('danger');

    configure(of({ ...overview(), open_cases: 0 }));
    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.hasOpenCases()).toBe(false);
    expect(fixture.componentInstance.openCasesTone()).toBe('neutral');
    expect(host.querySelector('[data-testid="wallet-overview-cases-link"]')).toBeNull();
  });

  it('renders an empty state rather than an error when the body is missing', () => {
    configure(of(undefined));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.overview()).toBeNull();
    expect(host.textContent).toContain('wallet.overview.empty.title');
  });

  it('renders the error state with the API message and retries on demand', () => {
    configure(throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError));
    const host = fixture.nativeElement as HTMLElement;

    expect(fixture.componentInstance.status()).toBe('error');
    expect(host.textContent).toContain('wallet.overview.error.title');
    expect(fixture.componentInstance.errorMessage()).toBe('Boom');

    fixture.componentInstance.retry();
    expect(api.overview).toHaveBeenCalledTimes(2);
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

function dropdownPage(): Paginated<DropdownOption> {
  return {
    items: [],
    pagination: { total: 0, per_page: 100, current_page: 1, last_page: 1, from: null, to: null },
  };
}
