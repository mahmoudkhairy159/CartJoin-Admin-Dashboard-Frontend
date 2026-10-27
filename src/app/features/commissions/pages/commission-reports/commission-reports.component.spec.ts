import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { CommissionReportsResponse } from '@domain/models/commission.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { CommissionReportsComponent } from './commission-reports.component';

describe('CommissionReportsComponent', () => {
  let fixture: ComponentFixture<CommissionReportsComponent>;
  let api: { reports: ReturnType<typeof vi.fn> };

  async function configure(query: Record<string, string> = {}) {
    const queryParamMap = convertToParamMap(query);
    api = { reports: vi.fn(() => of(reportsPayload())) };

    await TestBed.configureTestingModule({
      imports: [CommissionReportsComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: CommissionsApiService, useValue: api },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 4, name: 'Acme Retail' }])) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParamMap),
            queryParams: of(query),
            snapshot: { queryParamMap },
          },
        },
      ],
    }).compileComponents();
  }

  function host(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  describe('with no tenant chosen', () => {
    beforeEach(async () => {
      await configure();
      signInWith(['commission.report']);
      fixture = TestBed.createComponent(CommissionReportsComponent);
      fixture.detectChanges();
    });

    /**
     * Constraint 2: without `tenant_id` the endpoint answers **200** with a
     * different body carrying a hardcoded English sentence that will never be
     * Arabic. The request is therefore never issued.
     */
    it('renders the tenant prompt and never calls the endpoint', () => {
      expect(api.reports).not.toHaveBeenCalled();
      expect(fixture.componentInstance.status()).toBe('idle');
      expect(fixture.componentInstance.hasTenant()).toBe(false);
      expect(host().textContent).toContain('commissions.reports.tenantPrompt.title');
    });

    it('never displays the backend hardcoded English sentence', () => {
      expect(host().textContent).not.toContain('Specify a tenant_id');
      expect(host().textContent).not.toContain('cross-tenant aggregation');
    });

    /** Constraint 8: persistent, not a dismissible hint. */
    it('shows the currency-segregation caveat even before any data loads', () => {
      expect(
        host().querySelector('[data-testid="commission-reports-currency-caveat"]'),
      ).not.toBeNull();
    });
  });

  describe('with a tenant in the URL', () => {
    beforeEach(async () => {
      await configure({ tenantId: '4' });
      signInWith(['commission.report']);
      fixture = TestBed.createComponent(CommissionReportsComponent);
      fixture.detectChanges();
    });

    /** Constraint 2: snake_case at the wire edge, camelCase in the URL. */
    it('requests with snake_case tenant_id and no date range', () => {
      expect(api.reports).toHaveBeenCalledWith({ tenant_id: 4, from: undefined, to: undefined });
      expect(fixture.componentInstance.status()).toBe('ready');
    });

    it('renders the four flat sections with KPI tiles and no pager', () => {
      expect(host().querySelectorAll('app-stat-card').length).toBe(4);
      expect(host().textContent).toContain('10.00%');
      expect(host().textContent).toContain('5.08%');
      // A flat aggregate, not a paginated list (Constraint 6).
      expect(host().querySelector('mat-paginator')).toBeNull();
    });

    it('keeps the currency caveat visible alongside the numbers', () => {
      expect(
        host().querySelector('[data-testid="commission-reports-currency-caveat"]'),
      ).not.toBeNull();
    });

    /** `category_id` is genuinely nullable — the LEFT JOIN null bucket is real. */
    it('labels the null category bucket rather than rendering #null', () => {
      expect(
        fixture.componentInstance.categoryLabel({
          category_id: null,
          commission_count: 40,
          gross_commission: '900.00',
        }),
      ).toBe('commissions.reports.uncategorised');
      expect(host().textContent).not.toContain('#null');
    });

    it('prints every money and percentage string verbatim', () => {
      expect(host().textContent).toContain('2950.00');
      expect(host().textContent).toContain('150.00');
      // `take_rate` is already ×100 — it must not be multiplied again.
      expect(host().textContent).not.toContain('1000.00%');
    });
  });

  describe('when the payload has no take_rate', () => {
    beforeEach(async () => {
      await configure({ tenantId: '4' });
      api.reports.mockReturnValue(
        of({
          message:
            'Specify a tenant_id for per-tenant reports (cross-tenant aggregation not supported in v1).',
        } satisfies CommissionReportsResponse),
      );
      signInWith(['commission.report']);
      fixture = TestBed.createComponent(CommissionReportsComponent);
      fixture.detectChanges();
    });

    /**
     * Constraint 2: readiness is gated on `data.take_rate`, **not** on `success`
     * — the degraded body is a 200 with `success: true`.
     */
    it('re-renders the tenant prompt rather than an empty dashboard', () => {
      expect(fixture.componentInstance.status()).toBe('idle');
      expect(fixture.componentInstance.reports()).toBeNull();
      expect(host().textContent).toContain('commissions.reports.tenantPrompt.title');
      expect(host().textContent).not.toContain('Specify a tenant_id');
    });
  });

  describe('half-filled date range', () => {
    beforeEach(async () => {
      await configure({ tenantId: '4', from: '2026-07-01' });
      signInWith(['commission.report']);
      fixture = TestBed.createComponent(CommissionReportsComponent);
      // `syncUrl` writes the range back to the URL on every change; the route
      // here is a stub, so the navigation itself is not under test.
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      fixture.detectChanges();
    });

    /**
     * All four report queries apply `from`/`to` only when both are non-null, so
     * a half-filled range would silently produce all-time figures under the
     * operator's partial-range label.
     */
    it('warns and refuses to request until the range is complete or cleared', () => {
      fixture.componentInstance.toControl.setValue(null);
      fixture.detectChanges();

      expect(fixture.componentInstance.rangeIncomplete()).toBe(true);
      expect(
        host().querySelector('[data-testid="commission-reports-range-warning"]'),
      ).not.toBeNull();
      expect(api.reports).not.toHaveBeenCalled();
    });

    it('requests once the range is cleared entirely', () => {
      fixture.componentInstance.clearRange();
      fixture.detectChanges();

      expect(fixture.componentInstance.rangeIncomplete()).toBe(false);
      expect(api.reports).toHaveBeenCalledWith({ tenant_id: 4, from: undefined, to: undefined });
    });

    it('requests with both halves once the second date is supplied', () => {
      fixture.componentInstance.toControl.setValue('2026-07-31');
      fixture.detectChanges();

      expect(api.reports).toHaveBeenCalledWith({
        tenant_id: 4,
        from: '2026-07-01',
        to: '2026-07-31',
      });
    });
  });

  describe('when the request fails', () => {
    beforeEach(async () => {
      await configure({ tenantId: '4' });
      // The inline `$request->validate()` answers with Laravel's default shape:
      // `{message, errors}` with **no** `statusCode` (and no `success`).
      api.reports.mockReturnValue(
        throwError(() => ({ statusCode: 0, message: 'The tenant id must be an integer.' })),
      );
      signInWith(['commission.report']);
      fixture = TestBed.createComponent(CommissionReportsComponent);
      fixture.detectChanges();
    });

    it('renders an error state with retry and tolerates the missing statusCode', () => {
      expect(fixture.componentInstance.status()).toBe('error');
      expect(fixture.componentInstance.errorMessage()).toBe('The tenant id must be an integer.');
      expect(host().textContent).toContain('commissions.reports.error.title');
    });
  });
});

function dropdown(options: readonly { id: number; name: string }[]) {
  return {
    items: options,
    pagination: { total: options.length, per_page: 100, current_page: 1, last_page: 1 },
  };
}

function reportsPayload(): CommissionReportsResponse {
  return {
    by_vendor: [
      { vendor_id: 42, commission_count: 118, gross_commission: '2950.00', gross_base: '29500.00' },
    ],
    by_category: [{ category_id: null, commission_count: 40, gross_commission: '900.00' }],
    take_rate: { total_commission: '2950.00', total_gross: '29500.00', take_rate: '10.00' },
    clawback_ratio: {
      total_commission: '2950.00',
      total_clawback: '150.00',
      clawback_ratio: '5.08',
    },
  };
}
