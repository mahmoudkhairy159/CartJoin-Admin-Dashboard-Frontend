import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { LoyaltyPlatformOverview, LoyaltyTenantLiability } from '@domain/models/loyalty.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { LoyaltyApiService } from '../../services/loyalty-api.service';
import { LoyaltyOverviewComponent } from './loyalty-overview.component';

describe('LoyaltyOverviewComponent', () => {
  let fixture: ComponentFixture<LoyaltyOverviewComponent>;
  let api: { overview: ReturnType<typeof vi.fn> };

  /** Keeps `TenantLookup` off the network and gives it a name to resolve. */
  function tenantsApiStub() {
    return {
      listDropdown: vi.fn(() =>
        of({
          items: [{ id: 4, name: 'Acme' }],
          pagination: { total: 1, per_page: 100, current_page: 1, last_page: 1 },
        }),
      ),
    };
  }

  function configure(response: Observable<LoyaltyPlatformOverview | undefined | never>) {
    api = { overview: vi.fn(() => response) };

    TestBed.configureTestingModule({
      imports: [LoyaltyOverviewComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: LoyaltyApiService, useValue: api },
        { provide: TenantsApiService, useValue: tenantsApiStub() },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoyaltyOverviewComponent);
    fixture.detectChanges();
    TestBed.tick();
    fixture.detectChanges();
  }

  afterEach(() => TestBed.resetTestingModule());

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('loads the cross-tenant aggregate on open and renders one row per tenant', () => {
    configure(of(overview()));

    expect(api.overview).toHaveBeenCalledTimes(1);
    expect(api.overview).toHaveBeenCalledWith(1, 15, undefined);
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(host().querySelectorAll('tbody tr').length).toBe(2);
  });

  it('uses the page selected in the table and retains the portfolio summary', () => {
    const initial = overview();
    configure(of(initial));
    const instance = fixture.componentInstance;
    api.overview.mockReturnValue(of({ ...initial, tenants: [initial.tenants[0]] }));

    instance.applyPage({ page: 2, per_page: 25 });

    expect(api.overview).toHaveBeenLastCalledWith(2, 25, undefined);
    expect(instance.totals().negative).toBe(-320);
    expect(instance.negativeTenantCount()).toBe(1);
  });

  it('always shows the all-tenants badge', () => {
    configure(of(overview()));

    expect(host().querySelector('[data-testid="loyalty-overview-all-tenants"]')).not.toBeNull();
    expect(host().textContent).toContain('loyalty.allTenants');
  });

  it('resolves the owning tenant name from the cached lookup, falling back to the id', () => {
    configure(of(overview()));

    expect(fixture.componentInstance.tenantName(overview().tenants[0]!)).toBe('Acme');
    // No `with('tenant')` anywhere (Constraint 9) — an id with no cached name
    // stays an id rather than becoming a blank cell.
    expect(fixture.componentInstance.tenantName(overview().tenants[1]!)).toBe('#9');
    expect(host().textContent).toContain('Acme');
  });

  /**
   * Constraint 5: `currency_id` is a hardcoded `null` and there is no
   * points-to-currency rate on this API. Every figure is an integer point
   * count formatted with the locale integer formatter.
   */
  it('formats points as integers and never as money', () => {
    configure(of(overview()));
    const text = host().textContent ?? '';

    expect(fixture.componentInstance.points(152340)).toBe('152,340');
    expect(text).toContain('152,340');
    expect(text).not.toMatch(/[$€£]|EGP|\.00\b/);
    expect(text).not.toContain('currency');
    expect(host().querySelector('th.loyalty-overview__cell--currency')).toBeNull();
  });

  /** A non-zero `negative_points` is a data-integrity signal, not a stat. */
  it('highlights a non-zero negative balance and counts the tenants holding one', () => {
    configure(of(overview()));

    expect(fixture.componentInstance.totals().negative).toBe(-320);
    expect(fixture.componentInstance.negativeTenantCount()).toBe(1);
    expect(fixture.componentInstance.signedPoints(-320)).toBe('-320');
    // The shared table renders each row twice (table row + stacked mobile card).
    expect(host().querySelectorAll('tr.loyalty-overview__row--negative').length).toBe(1);
    expect(host().querySelector('.loyalty-overview__negative')).not.toBeNull();
    expect(host().textContent).toContain('loyalty.overview.kpis.negativeHint');
  });

  it('reports a clean platform when no tenant holds a negative balance', () => {
    configure(of(overview([overview().tenants[0]!])));

    expect(fixture.componentInstance.negativeTenantCount()).toBe(0);
    expect(host().textContent).toContain('loyalty.overview.kpis.negativeNone');
    expect(host().querySelector('.loyalty-overview__row--negative')).toBeNull();
  });

  /**
   * `available_points` is `max(0, outstanding − reserved)` server-side, so a
   * reservation overhang reads as a healthy `0`. The raw signed figure is
   * recomputed purely to warn about that clamp.
   */
  it('surfaces the raw signed figure when the server clamped available points', () => {
    const clamped = overview([{ ...overview().tenants[0]!, reserved_points: 200000 }]);
    configure(of(clamped));

    expect(fixture.componentInstance.rawAvailable(clamped.tenants[0]!)).toBe(-47660);
    expect(fixture.componentInstance.isClamped(clamped.tenants[0]!)).toBe(true);
    expect(host().querySelector('.loyalty-overview__clamped')?.textContent).toContain('-47,660');
  });

  /**
   * A leading minus must stay leading under RTL, so every numeric cell is
   * isolated in `<bdi dir="ltr">` rather than inheriting the page direction.
   */
  it('isolates every signed and grouped figure in an ltr bdi', () => {
    configure(of(overview()));
    const cells = Array.from(host().querySelectorAll('td.app-datatable__cell--end'));

    expect(cells.length).toBeGreaterThan(0);
    cells.forEach((cell) => {
      expect(cell.querySelector('bdi[dir="ltr"]')).not.toBeNull();
    });
  });

  it('links each row to its owning tenant', () => {
    configure(of(overview()));

    expect(host().querySelectorAll('table app-entity-link').length).toBe(2);
  });

  it('treats a missing body as an empty aggregate rather than an error', () => {
    configure(of(undefined));

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.rows()).toEqual([]);
  });

  /**
   * Nothing can narrow this endpoint, so an empty result has exactly one
   * meaning — there is deliberately no filtered-empty variant to choose from.
   */
  it('renders a single plain empty state, with no filtered-empty variant', () => {
    configure(of(overview([])));

    expect(host().textContent).toContain('loyalty.overview.empty.title');
    expect(host().textContent).not.toContain('filteredEmpty');
    expect(host().querySelector('app-empty-state')).not.toBeNull();
    expect(host().querySelector('app-stat-card')?.textContent).toContain('—');
  });

  it('renders the error state with the API message and refetches on retry', () => {
    configure(throwError(() => ({ statusCode: 500, message: 'Boom' }) as ApiError));

    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.componentInstance.errorMessage()).toBe('Boom');
    expect(host().textContent).toContain('loyalty.overview.error.title');

    fixture.componentInstance.retry();
    expect(api.overview).toHaveBeenCalledTimes(2);
  });

  it('falls back to the generic error key when the API sends no message', () => {
    configure(throwError(() => ({ statusCode: 500, message: '' }) as ApiError));

    expect(fixture.componentInstance.errorMessage()).toBe('errors.generic');
  });
});

function overview(
  tenants: LoyaltyTenantLiability[] = [
    {
      tenant_id: 4,
      outstanding_points: 152340,
      reserved_points: 4200,
      available_points: 148140,
      negative_points: 0,
      currency_id: null,
    },
    {
      tenant_id: 9,
      outstanding_points: 800,
      reserved_points: 0,
      available_points: 800,
      negative_points: -320,
      currency_id: null,
    },
  ],
): LoyaltyPlatformOverview {
  return {
    tenants,
    pagination: {
      mode: 'offset',
      current_page: 1,
      per_page: 15,
      last_page: 1,
      total: tenants.length,
      from: tenants.length ? 1 : null,
      to: tenants.length || null,
    },
    summary: {
      outstanding_points: tenants.reduce((total, row) => total + row.outstanding_points, 0),
      reserved_points: tenants.reduce((total, row) => total + row.reserved_points, 0),
      available_points: tenants.reduce((total, row) => total + row.available_points, 0),
      negative_points: tenants.reduce((total, row) => total + row.negative_points, 0),
      negative_tenants: tenants.filter((row) => row.negative_points < 0).length,
    },
  };
}
