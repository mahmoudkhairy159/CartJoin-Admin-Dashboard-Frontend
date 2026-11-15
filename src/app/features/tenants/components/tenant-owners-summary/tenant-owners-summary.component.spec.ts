import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TenantOwner } from '@domain/models/tenant-admin.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantOwnersSummaryComponent } from './tenant-owners-summary.component';

describe('TenantOwnersSummaryComponent', () => {
  let fixture: ComponentFixture<TenantOwnersSummaryComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TenantOwnersSummaryComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(TenantOwnersSummaryComponent);
  });

  it('shows the none-assigned empty state', () => {
    render([]);

    expect(query('app-empty-state')).not.toBeNull();
    expect(text()).toContain('tenants.owners.noneAssigned.title');
  });

  it('renders each owner as an identity row with a mailto link', () => {
    render([owner({ id: 4, name: 'Owner Four', email: 'owner4@acme.com' })]);

    expect(query('[data-testid="tenant-owner-4"]')).not.toBeNull();
    expect(query('app-user-info')).not.toBeNull();
    expect(text()).toContain('Owner Four');
    expect(query('a.tenant-owners-summary__email')?.getAttribute('title')).toBe('owner4@acme.com');
    expect(query('a.tenant-owners-summary__email')?.getAttribute('href')).toBe(
      'mailto:owner4@acme.com',
    );
  });

  it('isolates the email so it reads LTR inside an RTL page', () => {
    render([owner({ id: 4, email: 'owner4@acme.com' })]);

    expect(query('.tenant-owners-summary__email bdi')?.getAttribute('dir')).toBe('ltr');
  });

  /* An owner who cannot sign in is the state worth surfacing on this panel. */
  it('flags a blocked owner ahead of an inactive one', () => {
    render([owner({ id: 4, blocked: 1, is_active: 0 })]);

    expect(text()).toContain('tenantAdmins.status.blocked');
    expect(text()).not.toContain('tenantAdmins.status.inactive');
  });

  it('flags an inactive owner', () => {
    render([owner({ id: 4, is_active: 0 })]);

    expect(text()).toContain('tenantAdmins.status.inactive');
  });

  it('flags nothing for a healthy owner', () => {
    render([owner({ id: 4 })]);

    expect(query('app-status-chip')).toBeNull();
  });

  function render(owners: readonly TenantOwner[]): void {
    fixture.componentRef.setInput('owners', owners);
    fixture.detectChanges();
  }

  function owner(overrides: Partial<TenantOwner> & { id: number }): TenantOwner {
    return {
      name: 'Owner',
      email: 'owner@example.com',
      image_url: null,
      tenant_id: 7,
      role_id: 1,
      is_active: 1,
      blocked: 0,
      is_owner: 1,
      deleted_by_user_at: null,
      created_at: '2026-01-01T00:00:00.000000Z',
      updated_at: '2026-01-01T00:00:00.000000Z',
      ...overrides,
    };
  }

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});
