import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { ShippingProviderTenantBinding } from '@domain/models/shipping-provider.model';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShippingProviderTenantsSummaryComponent } from './shipping-provider-tenants-summary.component';

describe('ShippingProviderTenantsSummaryComponent', () => {
  let fixture: ComponentFixture<ShippingProviderTenantsSummaryComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ShippingProviderTenantsSummaryComponent],
      providers: [provideRouter([{ path: 'tenants', children: [] }]), provideTranslateStub()],
    }).compileComponents();

    signInWith(['shipping-providers.show', 'tenants.show']);
    fixture = TestBed.createComponent(ShippingProviderTenantsSummaryComponent);
  });

  it('renders an empty state when no tenant has activated the provider', () => {
    fixture.componentRef.setInput('bindings', []);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-empty-state')).not.toBeNull();
    expect(text()).toContain('shippingProviders.tenants.empty.title');
  });

  it('orders active activations first and links each tenant by its real id', () => {
    fixture.componentRef.setInput('bindings', [inactive(), active()]);
    fixture.detectChanges();

    expect(fixture.componentInstance.ordered().map((binding) => binding.id)).toEqual([31, 32]);
    expect(fixture.nativeElement.querySelector('app-entity-link')).not.toBeNull();
    expect(text()).toContain('Acme Retail');
  });

  /**
   * The whole point of the panel's read-only contract: the encrypted
   * credentials blob never reaches the client, so the roster can only ever
   * report *whether* a tenant configured the carrier.
   */
  it('reports credentials as a boolean chip and exposes no credential value', () => {
    fixture.componentRef.setInput('bindings', [active(), inactive()]);
    fixture.detectChanges();

    const rendered = text();
    expect(rendered).toContain('shippingProviders.tenants.credentialsSet');
    expect(rendered).toContain('shippingProviders.tenants.credentialsMissing');
    expect(rendered).toContain('shippingProviders.tenants.vendorPurchaseOn');
    expect(rendered).toContain('shippingProviders.tenants.readOnlyHint');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it('falls back to the muted tenant id when the relation is missing', () => {
    fixture.componentRef.setInput('bindings', [{ ...active(), tenant: null }]);
    fixture.detectChanges();

    // The header keeps the translated fallback text…
    expect(text()).toContain('shippingProviders.tenants.tenantFallback');
    // …while the meta row degrades to the shared muted `#id` treatment.
    expect(text()).toContain('#4');
  });

  /** The payload embeds the tenant, so the meta row shows name + muted id. */
  it('renders the tenant meta reference as the shared readable name label', () => {
    fixture.componentRef.setInput('bindings', [active()]);
    fixture.detectChanges();

    const meta = fixture.nativeElement.querySelector('.app-card-list__meta');
    expect(meta?.textContent).toContain('Acme Retail');
    expect(meta?.textContent).not.toContain('#4');
    expect(meta?.querySelector('.app-entity-label__id')).toBeNull();
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function active(): ShippingProviderTenantBinding {
  return {
    id: 31,
    tenant_id: 4,
    tenant: { id: 4, code: 'ACME', name: 'Acme Retail' },
    is_active: 1,
    has_credentials: true,
    vendor_label_purchase_enabled: 1,
    created_at: '2026-07-01T09:00:00+00:00',
    updated_at: '2026-08-01T09:00:00+00:00',
  };
}

function inactive(): ShippingProviderTenantBinding {
  return {
    id: 32,
    tenant_id: 5,
    tenant: { id: 5, code: 'BETA', name: 'Beta Foods' },
    is_active: 0,
    has_credentials: false,
    vendor_label_purchase_enabled: 0,
    created_at: '2026-07-02T09:00:00+00:00',
    updated_at: '2026-08-02T09:00:00+00:00',
  };
}
