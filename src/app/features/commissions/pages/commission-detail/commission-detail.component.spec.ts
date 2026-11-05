import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { CommissionResolutionSource } from '@domain/enums/commission-resolution-source';
import { CommissionStatus } from '@domain/enums/commission-status';
import { Commission } from '@domain/models/commission.model';
import { CurrenciesApiService } from '@features/currencies/services/currencies-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CommissionsApiService } from '../../services/commissions-api.service';
import { CommissionDetailComponent } from './commission-detail.component';

describe('CommissionDetailComponent', () => {
  let fixture: ComponentFixture<CommissionDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn> };
  let paramMap: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  async function configure(record: Commission | undefined = commissionRow(), id = '91') {
    paramMap = new BehaviorSubject(convertToParamMap({ id }));
    api = { show: vi.fn(() => of(record)) };

    await TestBed.configureTestingModule({
      imports: [CommissionDetailComponent],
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
          provide: CurrenciesApiService,
          useValue: { listDropdown: () => of(dropdown([{ id: 1, name: 'Egyptian Pound' }])) },
        },
        {
          provide: ActivatedRoute,
          // `queryParamMap` must be an observable: the detail-tabs contract
          // pipes it for the ?tab= mirror.
          useValue: {
            paramMap,
            queryParamMap: of(convertToParamMap({})),
            snapshot: { paramMap: convertToParamMap({ id }), queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();
  }

  beforeEach(async () => {
    await configure();
    signInWith(['commission.show', 'commission.adjust']);
    fixture = TestBed.createComponent(CommissionDetailComponent);
    fixture.detectChanges();
  });

  it('loads the record for the route id', () => {
    expect(api.show).toHaveBeenCalledWith(91);
    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.record()?.id).toBe(91);
  });

  /**
   * Constraint 4: no `tenant` object is serialised, so the tenant/currency
   * names come from the cached dropdowns; vendor and order come from the
   * admin show's eager loads and degrade to the muted `#id`.
   */
  it('resolves readable references from payload names and cached dropdowns', () => {
    const component = fixture.componentInstance;
    expect(component.tenantLabel(commissionRow())).toBe('Acme Retail');
    expect(component.tenantLabel({ ...commissionRow(), tenant_id: 88 })).toBeNull();
    expect(component.currencyLabel(commissionRow())).toBe('Egyptian Pound');
    expect(component.vendorLabel({ ...commissionRow(), vendor_name: 'Acme Corp' })).toBe(
      'Acme Corp',
    );
    expect(component.vendorLabel(commissionRow())).toBeNull();
    expect(component.orderLabel({ ...commissionRow(), order_number: 'ORD-2026-0042' })).toBe(
      'ORD-2026-0042',
    );
    expect(component.orderLabel(commissionRow())).toBeNull();
    // The checkout snapshot names the order item; the muted id is the fallback.
    expect(
      component.orderItemName({
        ...commissionRow(),
        product_name: 'Trail Shoes',
        variant_name: 'Size 42',
      }),
    ).toBe('Trail Shoes · Size 42');
    expect(component.orderItemName(commissionRow())).toBeNull();
    // Without enrichment the plain ids are the only text on the page.
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('#42');
  });

  /** A commission's readable identity is its order; the id is the fallback. */
  it('titles the header with the order number when the payload carries one', async () => {
    TestBed.resetTestingModule();
    await configure({
      ...commissionRow(),
      vendor_name: 'Acme Corp',
      order_number: 'ORD-2026-0042',
      product_name: 'Trail Shoes',
      variant_name: 'Size 42',
    });
    signInWith(['commission.show', 'commission.adjust']);
    const fresh = TestBed.createComponent(CommissionDetailComponent);
    fresh.detectChanges();

    const component = fresh.componentInstance;
    expect(component.title()).toBe('ORD-2026-0042');
    const host = fresh.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Acme Corp');
    expect(host.textContent).toContain('Trail Shoes · Size 42');
  });

  /**
   * Constraint 9: `commission_type` never round-trips. The rate panel reads
   * `commission_percentage !== null` instead, and flipping the type field alone
   * must change nothing.
   */
  it('never branches the rate panel on commission_type', () => {
    const component = fixture.componentInstance;
    expect(component.isPercentageBased(commissionRow())).toBe(true);
    expect(component.isPercentageBased({ ...commissionRow(), commission_type: 'fixed' })).toBe(
      true,
    );
    expect(component.rateLabel({ ...commissionRow(), commission_type: 'fixed' })).toBe('10.00%');
    expect(
      component.rateLabel({
        ...commissionRow(),
        commission_type: 'percentage',
        commission_percentage: null,
      }),
    ).toBe('10.00');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'commissions.ruleType',
    );
  });

  it('renders the collapsible trace viewers rather than table cells', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('app-json-viewer').length).toBe(2);
    expect(host.textContent).toContain('commissions.detail.resolutionTrace');
    expect(host.textContent).toContain('commissions.detail.baseComponents');
  });

  /** Commissions are immutable: index + show only, so no edit and no delete. */
  it('offers no edit or delete action, only the adjustment hand-off', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="commission-edit"]')).toBeNull();
    expect(host.querySelector('[data-testid="commission-delete"]')).toBeNull();
    expect(host.querySelector('[data-testid="commission-record-adjustment"]')).not.toBeNull();
  });

  /** Pre-scopes the form so the operator never retypes a scope the server checks. */
  it('hands the adjustment form the tenant, vendor, currency and commission', () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.recordAdjustment();

    expect(navigate).toHaveBeenCalledWith(['/commission-adjustments', 'new'], {
      queryParams: { tenantId: 4, vendorId: 42, currencyId: 1, orderItemCommissionId: 91 },
    });
  });

  describe('without commission.adjust', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure();
      signInWith(['commission.show']);
      fixture = TestBed.createComponent(CommissionDetailComponent);
      fixture.detectChanges();
    });

    it('hides the record-adjustment action', () => {
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '[data-testid="commission-record-adjustment"]',
        ),
      ).toBeNull();
    });
  });

  describe('settled commission', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure({ ...commissionRow(), status: CommissionStatus.SETTLED });
      signInWith(['commission.show', 'commission.adjust']);
      fixture = TestBed.createComponent(CommissionDetailComponent);
      fixture.detectChanges();
    });

    /**
     * Constraint 13: the adjustment path has no settled check, so the banner is
     * informational — it must not disable the hand-off.
     */
    it('shows an informational settled banner and still allows an adjustment', () => {
      const host = fixture.nativeElement as HTMLElement;
      expect(fixture.componentInstance.isSettled()).toBe(true);
      expect(host.querySelector('[data-testid="commission-settled-banner"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="commission-record-adjustment"]')).not.toBeNull();
    });
  });

  describe('unknown id', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure(commissionRow());
      signInWith(['commission.show']);
      // `abort(404, …)` here emits a bare `{"message": "…"}` body — not the
      // `{data, success, statusCode}` envelope — but still a 404.
      api.show.mockReturnValue(
        throwError(() => ({ statusCode: 404, message: 'Commission not found.' })),
      );
      fixture = TestBed.createComponent(CommissionDetailComponent);
      fixture.detectChanges();
    });

    /** CLAUDE.md hard rule 3: a 404 is "not found", never a logout. */
    it('renders the not-found state and keeps the session', () => {
      expect(fixture.componentInstance.status()).toBe('not-found');
      expect(fixture.componentInstance.record()).toBeNull();
      expect(TestBed.inject(SessionStore).credential()).not.toBeNull();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain(
        'commissions.detail.notFound',
      );
    });
  });

  describe('non-numeric id', () => {
    beforeEach(async () => {
      TestBed.resetTestingModule();
      await configure(commissionRow(), 'reports');
      signInWith(['commission.show']);
      fixture = TestBed.createComponent(CommissionDetailComponent);
      fixture.detectChanges();
    });

    /**
     * The backend constrains its wildcard with `->whereNumber('commission')`;
     * Angular cannot, so a non-numeric segment must never reach the API.
     */
    it('short-circuits to not-found without issuing a request', () => {
      expect(api.show).not.toHaveBeenCalled();
      expect(fixture.componentInstance.status()).toBe('not-found');
    });
  });
});

function dropdown(options: readonly { id: number; name: string }[]) {
  return {
    items: options,
    pagination: { total: options.length, per_page: 100, current_page: 1, last_page: 1 },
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
