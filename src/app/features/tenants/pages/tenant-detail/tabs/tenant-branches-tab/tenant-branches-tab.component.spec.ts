import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { TenantBranchListItem } from '@domain/models/tenant-branch.model';
import { provideTranslateStub } from '../../../../../../../testing/translate.stub';
import { TenantBranchesApiService } from '../../../../../tenant-branches/services/tenant-branches-api.service';
import { TenantBranchesTabComponent } from './tenant-branches-tab.component';

describe('TenantBranchesTabComponent', () => {
  let fixture: ComponentFixture<TenantBranchesTabComponent>;
  let branchesApi: { listByTenant: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    branchesApi = {
      listByTenant: vi.fn(() =>
        of({
          items: [branch(11, 7), branch(12, 7)],
          pagination: {
            total: 2,
            per_page: 10,
            current_page: 1,
            last_page: 1,
            from: 1,
            to: 2,
          },
        }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [TenantBranchesTabComponent],
      providers: [
        provideRouter([
          { path: 'tenant-branches/new', children: [] },
          { path: 'tenant-branches/:id', children: [] },
        ]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantBranchesApiService, useValue: branchesApi },
      ],
    }).compileComponents();

    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([BRANCHES_SHOW, BRANCHES_CREATE]));
  });

  it('issues no branch request until the tab is selected (Principle IV)', () => {
    fixture = TestBed.createComponent(TenantBranchesTabComponent);
    fixture.componentRef.setInput('tenantId', 7);
    fixture.componentRef.setInput('active', false);
    fixture.detectChanges();

    expect(branchesApi.listByTenant).not.toHaveBeenCalled();
  });

  it('lists only the viewed tenant\'s branches with no owning-tenant column (FR-030)', () => {
    fixture = TestBed.createComponent(TenantBranchesTabComponent);
    fixture.componentRef.setInput('tenantId', 7);
    fixture.componentRef.setInput('active', true);
    fixture.detectChanges();

    expect(branchesApi.listByTenant).toHaveBeenCalledWith(7, expect.any(Object));
    const rendered = text();
    expect(rendered).toContain('Downtown');
    expect(rendered).not.toContain('tenantBranches.list.columns.owningTenant');
    expect(fixture.nativeElement.querySelector('[data-testid="branch-owning-tenant"]')).toBeNull();
  });

  it('offers to add the first branch from the empty state', () => {
    branchesApi.listByTenant.mockReturnValueOnce(
      of({
        items: [],
        pagination: {
          total: 0,
          per_page: 10,
          current_page: 1,
          last_page: 1,
          from: null,
          to: null,
        },
      }),
    );
    fixture = TestBed.createComponent(TenantBranchesTabComponent);
    fixture.componentRef.setInput('tenantId', 7);
    fixture.componentRef.setInput('active', true);
    fixture.detectChanges();

    expect(text()).toContain('tenantBranches.list.empty.title');
    expect(query('[data-testid="add-tenant-branch"]')).not.toBeNull();
  });

  it('pre-selects the tenant when adding a branch (FR-032)', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(TenantBranchesTabComponent);
    fixture.componentRef.setInput('tenantId', 7);
    fixture.componentRef.setInput('active', true);
    fixture.detectChanges();

    (query('[data-testid="add-tenant-branch"]') as HTMLElement | null)?.click();

    expect(navigate).toHaveBeenCalledWith(['/tenant-branches/new'], {
      queryParams: { tenantId: 7 },
    });
  });

  it('refetches from page one when the viewed tenant id changes', () => {
    fixture = TestBed.createComponent(TenantBranchesTabComponent);
    fixture.componentRef.setInput('tenantId', 7);
    fixture.componentRef.setInput('active', true);
    fixture.detectChanges();

    branchesApi.listByTenant.mockClear();
    fixture.componentInstance.onPage({ page: 2, per_page: 10 });
    expect(branchesApi.listByTenant).toHaveBeenCalledWith(7, {
      page: 2,
      per_page: 10,
    });

    branchesApi.listByTenant.mockClear();
    fixture.componentRef.setInput('tenantId', 8);
    fixture.detectChanges();

    expect(branchesApi.listByTenant).toHaveBeenCalledWith(8, {
      page: 1,
      per_page: 10,
    });
  });

  it('renders nothing without tenant-branches.show', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([]));
    fixture = TestBed.createComponent(TenantBranchesTabComponent);
    fixture.componentRef.setInput('tenantId', 7);
    fixture.componentRef.setInput('active', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent?.trim()).toBe('');
    expect(branchesApi.listByTenant).not.toHaveBeenCalled();
  });

  function query(selector: string): Element | null {
    return fixture.nativeElement.querySelector(selector) as Element | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

const BRANCHES_SHOW = 'tenant-branches.show' satisfies PermissionKey;
const BRANCHES_CREATE = 'tenant-branches.create' satisfies PermissionKey;

function branch(id: number, tenantId: number): TenantBranchListItem {
  return {
    id,
    tenant_id: tenantId,
    name: id === 11 ? 'Downtown' : `Branch ${id}`,
    slug: `branch-${id}`,
    address: {
      id: id,
      tenant_id: tenantId,
      branch_id: id,
      address: '1 Main St',
      translations: {
        en: { address: '1 Main St', label: null },
        ar: { address: '1 Main St', label: null },
      },
      latitude: '30.0000000',
      longitude: '31.0000000',
      type: null,
      label: null,
      phone: null,
      city_id: null,
      state_id: null,
      country_id: null,
      postal_code: null,
      created_at: '2026-08-01T09:12:44+00:00',
      updated_at: '2026-08-01T09:12:44+00:00',
    },
    tenant: {
      id: tenantId,
      name: 'Acme',
      slug: 'acme',
      email: null,
      phone: null,
      image_url: null,
    },
    translations: {
      en: { name: `Branch ${id}`, slug: `branch-${id}` },
      ar: { name: `Branch ${id}`, slug: `branch-${id}` },
    },
    created_by: null,
    updated_by: null,
  };
}

function adminWithPermissions(permissions: readonly PermissionKey[]): Administrator {
  return {
    id: 1,
    email: 'admin@example.com',
    username: 'admin_1',
    phone: '+201234567890',
    birth_date: null,
    name: 'Admin 1',
    is_active: 1,
    blocked: 0,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    image_url: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    role: {
      id: 99,
      name: 'Operator',
      description: null,
      permission_type: RolePermissionType.CUSTOM,
      permissions: [...permissions],
      admins_count: 1,
    },
  };
}
