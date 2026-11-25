import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { Administrator } from '@domain/models/admin.model';
import { TenantAdminOption } from '@domain/models/tenant-admin.model';
import { Tenant } from '@domain/models/tenant.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantAdminsApiService } from '../../../tenant-admins/services/tenant-admins-api.service';
import { TenantsApiService } from '../../services/tenants-api.service';
import { TenantOwnersComponent } from './tenant-owners.component';

describe('TenantOwnersComponent', () => {
  let fixture: ComponentFixture<TenantOwnersComponent>;
  let tenantsApi: {
    show: ReturnType<typeof vi.fn>;
    updateOwners: ReturnType<typeof vi.fn>;
  };
  let tenantAdminsApi: {
    listByTenant: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '7' }));
    tenantsApi = {
      show: vi.fn(() => of(tenantDetail(7))),
      updateOwners: vi.fn(() => of(undefined)),
    };
    tenantAdminsApi = {
      listByTenant: vi.fn(() =>
        of({
          items: [adminOption(4), adminOption(9)],
          pagination: {
            total: 2,
            per_page: 100,
            current_page: 1,
            last_page: 1,
            from: 1,
            to: 2,
          },
        }),
      ),
    };
    dialog = {
      open: vi.fn(() => ({ afterClosed: () => of(true) })),
    };

    await TestBed.configureTestingModule({
      imports: [TenantOwnersComponent],
      providers: [
        provideRouter([{ path: 'tenants/:id', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantsApiService, useValue: tenantsApi },
        { provide: TenantAdminsApiService, useValue: tenantAdminsApi },
        { provide: MatDialog, useValue: dialog },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value },
          },
        },
      ],
    }).compileComponents();

    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([TENANTS_UPDATE, TENANT_ADMINS_SHOW]),
    );
  });

  it('pre-selects current owners by name and email while sourcing addable candidates by tenant', () => {
    fixture = TestBed.createComponent(TenantOwnersComponent);
    fixture.detectChanges();

    expect(tenantAdminsApi.listByTenant).toHaveBeenCalledWith(7, expect.any(Object));
    expect(fixture.componentInstance.candidates().map((admin) => admin.name)).toContain('Ali 4');
    expect(fixture.componentInstance.selected()).toEqual([adminOption(4)]);
    expect(query('[data-testid="owners-selected-chips"]')?.textContent).toContain('Ali 4');
    expect(query('[data-testid="owners-selected-chips"]')?.textContent).toContain('ali4@acme.com');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  it('shows the replace-not-amend notice before any selection (FR-043)', () => {
    fixture = TestBed.createComponent(TenantOwnersComponent);
    fixture.detectChanges();

    expect(query('[data-testid="owners-replace-notice"]')).not.toBeNull();
    expect(text()).toContain('tenants.owners.replaceNotice');
  });

  it('blocks saving once the final owner is removed, mirroring the backend min:1 rule', () => {
    // updateOwners replaces the whole set, so an empty selection would orphan
    // the tenant. UpdateTenantOwnerRequest rejects it with `min:1`; the UI must
    // say so up front instead of letting the operator earn a 422.
    fixture = TestBed.createComponent(TenantOwnersComponent);
    fixture.detectChanges();

    fixture.componentInstance.removeOwner(4);
    fixture.detectChanges();

    expect(query('[data-testid="owners-none-assigned"]')).not.toBeNull();
    expect(query('[data-testid="owners-last-owner-blocked"]')).not.toBeNull();
    expect(fixture.componentInstance.canSave()).toBe(false);

    fixture.componentInstance.confirmSave();

    expect(dialog.open).not.toHaveBeenCalled();
    expect(tenantsApi.updateOwners).not.toHaveBeenCalled();
  });

  it('renders a clear zero-owner state when no owners are configured', () => {
    tenantsApi.show.mockReturnValueOnce(of(tenantDetail(7, [])));
    fixture = TestBed.createComponent(TenantOwnersComponent);
    fixture.detectChanges();

    expect(query('[data-testid="owners-none-assigned"]')).not.toBeNull();
    expect(text()).toContain('tenants.owners.noneAssigned.title');
    expect(query('[data-testid="owners-search"]')).not.toBeNull();
  });

  it('renders the no-administrators state when the tenant has no owner or candidates', () => {
    tenantsApi.show.mockReturnValueOnce(of(tenantDetail(7, [])));
    tenantAdminsApi.listByTenant.mockReturnValueOnce(
      of({
        items: [],
        pagination: {
          total: 0,
          per_page: 100,
          current_page: 1,
          last_page: 1,
          from: null,
          to: null,
        },
      }),
    );
    fixture = TestBed.createComponent(TenantOwnersComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenants.owners.noAdmins');
    expect(query('[data-testid="save-owners"]')).not.toBeNull();
  });

  it('renders cannot-view-administrators when the operator lacks tenant-admins.show (R-103)', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([TENANTS_UPDATE]));
    fixture = TestBed.createComponent(TenantOwnersComponent);
    fixture.detectChanges();

    expect(tenantAdminsApi.listByTenant).not.toHaveBeenCalled();
    expect(text()).toContain('tenants.owners.cannotViewAdmins');
  });

  it('replaces the pre-selected owner with the one chosen for transfer', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(TenantOwnersComponent);
    fixture.detectChanges();

    fixture.componentInstance.selectOwner(adminOption(9));
    fixture.componentInstance.confirmSave();
    fixture.detectChanges();

    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'tenants.owners.confirmSave.title',
        }),
      }),
    );
    expect(tenantsApi.updateOwners).toHaveBeenCalledWith(7, { owner_ids: [9] });
    expect(navigate).toHaveBeenCalledWith(['/tenants', 7]);
  });

  function query(selector: string): Element | null {
    return fixture.nativeElement.querySelector(selector) as Element | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

const TENANTS_UPDATE = 'tenants.update' satisfies PermissionKey;
const TENANT_ADMINS_SHOW = 'tenant-admins.show' satisfies PermissionKey;

function tenantDetail(id: number, owners = [tenantOwner(id, 4)]): Tenant {
  return {
    id,
    code: `acme-${id}`,
    type: TenantTypeEnum.RETAILER,
    is_active: 1,
    image_url: null,
    name: `Acme ${id}`,
    slug: `acme-${id}`,
    created_at: '2026-08-01T09:12:44+00:00',
    users_count: 4,
    email: `ops@acme${id}.com`,
    phone: '+201234567890',
    updated_at: '2026-08-02T09:12:44+00:00',
    translations: [
      { locale: 'en', name: `Acme ${id}`, slug: `acme-${id}` },
      { locale: 'ar', name: 'أكمي', slug: 'اكمی' },
    ],
    working_hours: [],
    owners,
  };
}

function tenantOwner(tenantId: number, id: number) {
  return {
    ...adminOption(id),
    tenant_id: tenantId,
    role_id: 2,
    is_active: 1 as const,
    blocked: 0 as const,
    is_owner: 1 as const,
    deleted_by_user_at: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
  };
}

function adminOption(id: number): TenantAdminOption {
  return {
    id,
    name: `Ali ${id}`,
    email: `ali${id}@acme.com`,
    image_url: null,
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
