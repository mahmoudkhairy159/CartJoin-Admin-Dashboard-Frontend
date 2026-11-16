import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { VendorTenantRelationship } from '@domain/models/vendor.model';
import { signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { VendorTenantsSummaryComponent } from './vendor-tenants-summary.component';

describe('VendorTenantsSummaryComponent', () => {
  let fixture: ComponentFixture<VendorTenantsSummaryComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VendorTenantsSummaryComponent],
      providers: [provideRouter([]), provideTranslateStub()],
    }).compileComponents();

    // Both link destinations (tenant detail, tenant-vendor workflow) are
    // permission-gated `app-entity-link`s.
    signInWith(['tenants.show', 'tenant-vendors.show']);
    fixture = TestBed.createComponent(VendorTenantsSummaryComponent);
  });

  it('renders the empty state when a vendor is approved onto no tenant', () => {
    render([]);
    expect(text()).toContain('vendors.tenantVendors.empty.title');
  });

  it('renders one row per relationship, ordered approved first', () => {
    render([
      relationship(1, { tenant_id: 11, status: TenantVendorStatus.REJECTED }),
      relationship(2, { tenant_id: 12, status: TenantVendorStatus.APPROVED }),
      relationship(3, { tenant_id: 13, status: TenantVendorStatus.PENDING }),
    ]);

    expect(fixture.componentInstance.ordered().map((row) => row.id)).toEqual([2, 3, 1]);
    // The status chip's `vendor-tenant-status-{id}` must not collide with the
    // row marker, so the exact per-id testids are asserted.
    for (const id of [1, 2, 3]) {
      expect(all(`[data-testid="vendor-tenant-${id}"]`)).toHaveLength(1);
    }
  });

  it('falls back to the muted tenant id when the nested tenant is absent', () => {
    render([relationship(1, { tenant_id: 11 })]);

    // The shared name+ID treatment degrades to the muted `#id` — never an
    // interpolated "undefined" and never the translated fallback text.
    expect(text()).toContain('#11');
    expect(text()).not.toContain('undefined');
    expect(text()).not.toContain('vendors.tenantVendors.tenantFallback');
  });

  it('prefers a real tenant name when one is present', () => {
    render([relationship(1, { tenant_id: 11, tenant: { id: 11, name: 'Acme Storefront' } })]);

    expect(text()).toContain('Acme Storefront');
    expect(text()).not.toContain('#11');
  });

  it('links to tenant detail and the approval workflow instead of editing inline', () => {
    render([relationship(1, { tenant_id: 11, tenant: { id: 11, name: 'Acme Storefront' } })]);

    const links = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('a[href]'),
    ) as HTMLAnchorElement[];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/tenants/11',
      '/tenant-vendors/1',
    ]);
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it('renders the commission as the exact string the API sent, never a parsed float', () => {
    render([relationship(1, { commission_percentage: '12.50' })]);

    expect(text()).toContain('12.50');
    expect(text()).not.toContain('12.5%');
  });

  it('omits commission and approval date when the API returned neither', () => {
    render([relationship(1, { commission_percentage: null, approved_at: null })]);

    expect(text()).not.toContain('vendors.tenantVendors.commission');
    expect(text()).not.toContain('vendors.tenantVendors.approvedAt');
  });

  it('gives each status its own tone so approved and rejected never read alike', () => {
    const component = fixture.componentInstance;

    expect(component.statusVariant(TenantVendorStatus.APPROVED)).toBe('success');
    expect(component.statusVariant(TenantVendorStatus.PENDING)).toBe('warning');
    expect(component.statusVariant(TenantVendorStatus.REJECTED)).toBe('danger');
    expect(component.statusVariant(TenantVendorStatus.SUSPENDED)).not.toBe('success');
  });

  it('renders the status as the shared chip treatment, not a hand-rolled span', () => {
    render([relationship(1)]);

    const chip = fixture.nativeElement.querySelector(
      '[data-testid="vendor-tenant-status-1"]',
    ) as HTMLElement | null;
    expect(chip?.classList.contains('app-status-chip--success')).toBe(true);
  });

  it('offers a quiet link to the approval workflow', () => {
    render([relationship(1)]);
    expect(text()).toContain('vendors.tenantVendors.openWorkflow');
    expect(text()).not.toContain('vendors.tenantVendors.associationId');
  });

  function render(relationships: readonly VendorTenantRelationship[]): void {
    fixture.componentRef.setInput('relationships', relationships);
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function all(selector: string): Element[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll(selector));
  }
});

function relationship(
  id: number,
  overrides: Partial<VendorTenantRelationship> = {},
): VendorTenantRelationship {
  return {
    id,
    tenant_id: 11,
    vendor_id: 7,
    status: TenantVendorStatus.APPROVED,
    commission_percentage: '10.00',
    approved_by_id: 1,
    approved_by_type: 1,
    approved_at: '2026-08-01T09:12:44+00:00',
    first_approved_by_id: 1,
    first_approved_by_type: 1,
    first_approved_at: '2026-07-01T09:12:44+00:00',
    notes: null,
    created_at: '2026-07-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    ...overrides,
  };
}
