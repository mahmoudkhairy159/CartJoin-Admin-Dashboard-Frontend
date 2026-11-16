import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ToastService } from '@core/notifications/toast.service';
import { ShippingProvider } from '@domain/models/shipping-provider.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import { ShippingProviderDetailComponent } from './shipping-provider-detail.component';

describe('ShippingProviderDetailComponent', () => {
  let fixture: ComponentFixture<ShippingProviderDetailComponent>;
  let api: { show: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '7' }));
    api = {
      show: vi.fn(() => of(providerRow())),
      destroy: vi.fn(() => of(undefined)),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };

    await TestBed.configureTestingModule({
      imports: [ShippingProviderDetailComponent],
      providers: [
        provideRouter([{ path: 'shipping-providers', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ShippingProvidersApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        // The tenant cells fall back to the session-wide TenantLookup.
        { provide: TenantsApiService, useValue: { listDropdown: () => of({ items: [] }) } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({})),
            paramMap: paramMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value },
          },
        },
      ],
    }).compileComponents();

    signInWith([
      'shipping-providers.show',
      'shipping-providers.update',
      'shipping-providers.destroy',
      'shipments.show',
    ]);
  });

  it('renders the name, code and only supported capability chips', () => {
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    const rendered = text();
    expect(rendered).toContain('manual');
    expect(rendered).toContain('Manual carrier');
    expect(rendered).toContain('shippingProviders.status.active');
    expect(rendered).toContain('shippingProviders.capabilities.labels');
    expect(rendered).not.toContain('shippingProviders.capabilities.tracking');
    expect(rendered).toContain('shippingProviders.boolean.no');
  });

  /**
   * No `relatedTabs`: no admin list endpoint accepts a `providerId`. The
   * embedded label/rate-quote sets take their place, so the tab strip is
   * Overview + the two embedded collections and nothing else.
   */
  it('renders the embedded collection tabs and no related-list tabs', () => {
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    const ids = fixture.componentInstance.tabs().map((tab) => tab.id);
    expect(ids).toEqual(['overview', 'labels', 'rate-quotes']);
    expect(query('app-related-list')).toBeNull();
  });

  it('renders aggregates once in the summary and activity definitions', () => {
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    const rendered = text();
    expect(rendered).toContain('shippingProviders.detail.tenantsEnabled');
    expect(rendered).toContain('shippingProviders.detail.labelsIssued');
    expect(rendered).toContain('shippingProviders.detail.rateQuotesRecorded');
    expect(rendered).toContain('shippingProviders.detail.kpis.lastUsed');
    expect(query('app-stat-card')).toBeNull();
    expect(rendered.split('shippingProviders.detail.labelsIssued').length - 1).toBe(1);
  });

  /**
   * The webhook address is public, unauthenticated and POST-only, so it is
   * rendered as plain text — never as a link the admin could click into a 405.
   */
  it('renders the webhook endpoint as plain text and the driver binding', () => {
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    const endpoint = query('.shipping-provider-detail__endpoint');
    expect(endpoint?.textContent).toContain('/api/webhooks/shipping-providers/manual');
    expect(endpoint?.closest('a')).toBeNull();
    expect(text()).toContain('carrier.manual');
    expect(text()).toContain('shippingProviders.detail.driverFallback');
  });

  it('renders the tenant activation roster without ever exposing credentials', () => {
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    expect(query('app-shipping-provider-tenants-summary')).not.toBeNull();
    expect(query('[data-testid="shipping-provider-tenant-31"]')).not.toBeNull();
    const rendered = text();
    expect(rendered).toContain('shippingProviders.tenants.credentialsSet');
    expect(rendered).toContain('shippingProviders.tenants.credentialsMissing');
    expect(rendered).not.toContain('super-secret');
  });

  it('zero-fills the labelled-shipment status breakdown', () => {
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    const rows = fixture.componentInstance.shipmentBreakdown();
    expect(rows).toHaveLength(7);
    expect(rows.find((row) => row.status === 6)?.count).toBe(2);
    expect(rows.find((row) => row.status === 1)?.count).toBe(0);
  });

  it('shows a single quiet line for a provider with no activity', () => {
    api.show.mockReturnValue(
      of(
        providerRow({
          shipments_count: 0,
          recent_labels: [],
          recent_rate_quotes: [],
          tenant_bindings: [],
          shipment_status_breakdown: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 0, '7': 0 },
        }),
      ),
    );
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    expect(text()).toContain('shippingProviders.detail.noActivity');
    expect(query('app-empty-state')).toBeNull();
  });

  /**
   * The embedded sets are hard-capped at 10 by the backend and are never
   * paginated, so each tab must say so rather than imply more pages exist.
   */
  it('renders the embedded rate quotes with the money string untouched', () => {
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    const quote = providerRow().recent_rate_quotes![0]!;
    expect(fixture.componentInstance.quoteAmount(quote)).toBe('USD 12.50');
  });

  /**
   * A shipment reference is canonical but unreadable: the column links to the
   * shipment while the readable text is the row's `order_number` (the muted
   * `#shipment_id` is the entity-label fallback when no order number rode the
   * nested load). Both embedded tables resolve names through `referenceName`.
   */
  it('renders shipment references as order number + muted shipment id, linked to the shipment', () => {
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    const labelShipment = fixture.componentInstance
      .labelColumns()
      .find((column) => column.key === 'shipment_id');
    const quoteShipment = fixture.componentInstance
      .rateQuoteColumns()
      .find((column) => column.key === 'shipment_id');
    const label = providerRow().recent_labels![0]!;
    const quote = providerRow().recent_rate_quotes![0]!;

    expect(labelShipment?.reference?.(label)).toEqual({ type: 'shipment', id: 501 });
    expect(labelShipment?.referenceName?.(label)).toBe('ORD-2026-1001');
    expect(quoteShipment?.reference?.(quote)).toEqual({ type: 'shipment', id: 501 });
    expect(quoteShipment?.referenceName?.(quote)).toBe('ORD-2026-1001');

    // A row with no order number degrades to the muted `#shipment_id`.
    expect(labelShipment?.referenceName?.({ ...label, order_number: null })).toBeNull();

    // The tenant column resolves the payload name first.
    const tenantColumn = fixture.componentInstance
      .labelColumns()
      .find((column) => column.key === 'tenant_name');
    expect(tenantColumn?.referenceName?.(label)).toBe('Acme Retail');
    expect(tenantColumn?.referenceName?.({ ...label, tenant_name: null })).toBeNull();
  });

  it('renders the not-found state on a 404 without navigating or ending the session', () => {
    api.show.mockReturnValueOnce(throwError(() => ({ statusCode: 404, message: 'Not found.' })));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    expect(query('app-not-found-state')).not.toBeNull();
    expect(text()).toContain('shippingProviders.detail.notFound.title');
    expect(query('app-error-state')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('leaves every mutating detail control absent for a view-only actor', () => {
    TestBed.resetTestingModule();
    return setup().then(() => {
      signInWith(['shipping-providers.show']);
      fixture = TestBed.createComponent(ShippingProviderDetailComponent);
      fixture.detectChanges();

      expect(query('[data-testid="shipping-provider-edit-7"]')).toBeNull();
      expect(query('[data-testid="shipping-provider-delete-7"]')).toBeNull();
    });
  });

  it('dispatches delete only after confirmation and returns to the list', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="shipping-provider-delete-7"]') as HTMLElement | null)?.click();

    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'shippingProviders.delete.title',
          body: 'shippingProviders.delete.prompt',
          bodyParams: { code: 'manual', name: 'Manual carrier' },
          confirmLabel: 'shippingProviders.actions.delete',
          destructive: true,
        }),
      }),
    );
    expect(api.destroy).toHaveBeenCalledWith(7);
    expect(navigate).toHaveBeenCalledWith(['/shipping-providers']);
  });

  /**
   * SHIPPROV-OPEN-2: destroy on an unknown id returns 500, not 404, after a
   * successful GET — the detail screen treats that as "vanished, refresh"
   * rather than a crash.
   */
  it('treats a 500 from delete after a successful load as vanished, not a crash', () => {
    api.destroy.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'Failed to delete.' })),
    );
    fixture = TestBed.createComponent(ShippingProviderDetailComponent);
    fixture.detectChanges();

    (query('[data-testid="shipping-provider-delete-7"]') as HTMLElement | null)?.click();

    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  function setup() {
    return TestBed.configureTestingModule({
      imports: [ShippingProviderDetailComponent],
      providers: [
        provideRouter([{ path: 'shipping-providers', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ShippingProvidersApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        // The tenant cells fall back to the session-wide TenantLookup.
        { provide: TenantsApiService, useValue: { listDropdown: () => of({ items: [] }) } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(convertToParamMap({})),
            paramMap: paramMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value },
          },
        },
      ],
    }).compileComponents();
  }

  function query(selector: string): Element | null {
    const inline = fixture.nativeElement.querySelector(selector) as Element | null;
    if (inline) return inline;
    const trigger = fixture.nativeElement.querySelector(
      '.app-detail-header__overflow > button',
    ) as HTMLButtonElement | null;
    if (trigger?.getAttribute('aria-expanded') === 'false') {
      trigger.click();
      TestBed.tick();
    }
    return (
      document
        .getElementById(trigger?.getAttribute('aria-controls') ?? '')
        ?.querySelector(selector) ?? null
    );
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function providerRow(overrides: Partial<ShippingProvider> = {}): ShippingProvider {
  return {
    id: 7,
    code: 'manual',
    name: 'Manual carrier',
    status: 1,
    supports_labels: 1,
    supports_tracking: 0,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',

    // Detail-only aggregates. The list endpoint never sends these.
    tenant_bindings_count: 2,
    active_tenant_bindings_count: 1,
    credentialed_tenant_bindings_count: 1,
    vendor_label_purchase_tenants_count: 1,
    labels_count: 12,
    rate_quotes_count: 3,
    active_rate_quotes_count: 1,
    last_label_at: '2026-08-10T10:00:00+00:00',
    last_rate_quote_at: '2026-08-09T10:00:00+00:00',
    last_used_at: '2026-08-10T10:00:00+00:00',
    shipments_count: 2,
    shipment_status_breakdown: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0, '6': 2, '7': 0 },
    webhook_url: 'https://api.example.test/api/webhooks/shipping-providers/manual',
    driver: { binding: 'carrier.manual', bound: false, default: 'manual' },
    tenant_bindings: [
      {
        id: 31,
        tenant_id: 4,
        tenant: { id: 4, code: 'ACME', name: 'Acme Retail' },
        is_active: 1,
        // Boolean only — the encrypted blob is never on the wire.
        has_credentials: true,
        vendor_label_purchase_enabled: 1,
        created_at: '2026-07-01T09:00:00+00:00',
        updated_at: '2026-08-01T09:00:00+00:00',
      },
      {
        id: 32,
        tenant_id: 5,
        tenant: { id: 5, code: 'BETA', name: 'Beta Foods' },
        is_active: 0,
        has_credentials: false,
        vendor_label_purchase_enabled: 0,
        created_at: '2026-07-02T09:00:00+00:00',
        updated_at: '2026-08-02T09:00:00+00:00',
      },
    ],
    recent_labels: [
      {
        id: 91,
        tenant_id: 4,
        tenant_name: 'Acme Retail',
        shipment_id: 501,
        order_number: 'ORD-2026-1001',
        tracking_number: 'TRK-501',
        created_at: '2026-08-10T10:00:00+00:00',
      },
    ],
    recent_rate_quotes: [
      {
        id: 71,
        tenant_id: 4,
        tenant_name: 'Acme Retail',
        shipment_id: 501,
        order_number: 'ORD-2026-1001',
        amount: '12.50',
        currency_code: 'USD',
        expires_at: '2026-09-01T10:00:00+00:00',
        is_expired: false,
        created_at: '2026-08-09T10:00:00+00:00',
      },
    ],
    ...overrides,
  };
}
