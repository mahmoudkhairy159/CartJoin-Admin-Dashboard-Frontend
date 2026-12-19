import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, firstValueFrom, of, throwError } from 'rxjs';

import { Pagination } from '@core/models/paginated.model';
import { PermissionService } from '@core/authorization/permission.service';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { TenantAdminListItem } from '@domain/models/tenant-admin.model';
import { TenantRolesApiService } from '@features/tenant-roles/services/tenant-roles-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantAdminsApiService } from '../../services/tenant-admins-api.service';
import { TenantAdminListComponent } from './tenant-admin-list.component';

describe('TenantAdminListComponent', () => {
  let fixture: ComponentFixture<TenantAdminListComponent>;
  let query$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let adminsApi: {
    list: ReturnType<typeof vi.fn>;
    listByTenant: ReturnType<typeof vi.fn>;
    deactivate: ReturnType<typeof vi.fn>;
    restoreAccount: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let rolesApi: { listAll: ReturnType<typeof vi.fn> };
  let grants: Set<string>;

  beforeEach(async () => {
    query$ = new BehaviorSubject(convertToParamMap({}));
    adminsApi = {
      list: vi.fn(() => of(page([]))),
      listByTenant: vi.fn(() => of(page([]))),
      deactivate: vi.fn(() => of(undefined)),
      restoreAccount: vi.fn(() => of(undefined)),
      destroy: vi.fn(() => of(undefined)),
    };
    rolesApi = { listAll: vi.fn(() => of(rolePage(roleCollection()))) };
    grants = new Set([
      'tenant-admins.show',
      'tenant-admins.create',
      'tenant-admins.update',
      'tenant-admins.destroy',
    ]);
    await TestBed.configureTestingModule({
      imports: [TenantAdminListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantAdminsApiService, useValue: adminsApi },
        { provide: TenantRolesApiService, useValue: rolesApi },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(tenantPage()) } },
        {
          provide: PermissionService,
          useValue: {
            has: (_role: unknown, permission: string) => grants.has(permission),
            hasAny: (_role: unknown, permissions: string | readonly string[]) =>
              (Array.isArray(permissions) ? permissions : [permissions]).some((permission) =>
                grants.has(permission),
              ),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: query$.asObservable(),
            snapshot: { queryParamMap: query$.value },
          },
        },
      ],
    }).compileComponents();
  });

  it('renders tenant names for every row while keeping detail-only columns and bulk controls absent', () => {
    adminsApi.list.mockReturnValueOnce(of(page([admin(1, 7), admin(2, 8)])));
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();
    expect(text()).toContain('Acme');
    expect(text()).toContain('Globex');
    const keys = fixture.componentInstance.columns().map((column) => column.key);
    expect(keys).not.toEqual(
      expect.arrayContaining(['phone', 'username', 'last_login_at', 'created_at', 'updated_at']),
    );
    expect(fixture.nativeElement.querySelector('app-export-button')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-import-dialog')).toBeNull();
    expect(fixture.componentInstance.sortableColumns).toEqual(['id', 'created_at', 'updated_at']);
    expect(fixture.nativeElement.querySelector('.tenant-admin-list__sort')).toBeNull();
    expect(
      fixture.componentInstance.sortDefinition().options.map((option) => option.value),
    ).toEqual(['id', 'created_at', 'updated_at']);
  });

  it('round-trips all six filters, clears role when tenant changes, and resets the page', () => {
    query$.next(convertToParamMap({ tenantId: '7', roleId: '2', page: '3' }));
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.applyFilters({
      search: 'sam',
      tenantId: 8,
      roleId: 3,
      isActive: 1,
      blocked: 0,
      deletedByUser: 1,
    });
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: {
          search: 'sam',
          page: 1,
          tenantId: 8,
          roleId: null,
          isActive: 1,
          blocked: 0,
          deletedByUser: 1,
        },
      }),
    );
  });

  it('uses the canonical admin list in fixed-tenant mode minus only tenant UI', () => {
    adminsApi.listByTenant.mockReturnValueOnce(of(page([admin(1, 7)])));
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.componentRef.setInput('scopedTenantId', 7);
    fixture.detectChanges();

    expect(adminsApi.listByTenant).toHaveBeenCalledWith(7, expect.any(Object));
    expect(adminsApi.list).not.toHaveBeenCalled();
    const email = fixture.nativeElement.querySelector(
      '.mat-column-email .tenant-admin-list__email',
    ) as HTMLAnchorElement;
    expect(email.title).toBe(admin(1, 7).email);
    expect(email.href).toBe('mailto:' + admin(1, 7).email);
    expect(
      fixture.nativeElement.querySelector(
        '.mat-column-actions [data-testid="tenant-admin-row-menu-1"]',
      ),
    ).not.toBeNull();
    expect(fixture.componentInstance.columns().map((column) => column.key)).toEqual([
      'id',
      'image',
      'identity',
      'email',
      'role',
      'is_active',
      'blocked',
      'actions',
    ]);
    expect(fixture.componentInstance.filters().map((filter) => filter.key)).toEqual([
      'roleId',
      'isActive',
      'blocked',
      'deletedByUser',
    ]);
    expect(
      fixture.nativeElement.querySelector('[data-testid="create-tenant-admin"]'),
    ).not.toBeNull();
  });

  it('offers tenant-scoped role options only after a tenant is selected', async () => {
    query$.next(convertToParamMap({ tenantId: '7' }));
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();
    await firstValueFrom(
      fixture.componentInstance.roleSource({ search: 'support', per_page: 100 }),
    );
    expect(rolesApi.listAll).toHaveBeenCalledWith(7, { search: 'support', per_page: 100 });
    const scopedRequestCount = rolesApi.listAll.mock.calls.length;

    fixture.destroy();
    query$.next(convertToParamMap({}));
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.filters().map((filter) => filter.key)).not.toContain('roleId');
    expect(rolesApi.listAll).toHaveBeenCalledTimes(scopedRequestCount);
  });

  it('renders loading, error, empty, filtered-empty and ready states', () => {
    adminsApi.list.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();
    expect(text()).toContain('tenantAdmins.list.loading');
    fixture.destroy();

    adminsApi.list.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();
    expect(text()).toContain('tenantAdmins.list.error.title');
    fixture.destroy();

    adminsApi.list.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();
    expect(text()).toContain('tenantAdmins.list.empty.title');
    fixture.destroy();

    query$.next(convertToParamMap({ search: 'missing' }));
    adminsApi.list.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();
    expect(text()).toContain('tenantAdmins.list.filteredEmpty.title');
    fixture.destroy();

    query$.next(convertToParamMap({}));
    adminsApi.list.mockReturnValueOnce(of(page([admin(1, 7)])));
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();
    expect(text()).toContain('Admin 1');
  });

  it('hides every mutation for view-only access and reveals controls only for their own grants', () => {
    grants = new Set(['tenant-admins.show']);
    adminsApi.list.mockReturnValueOnce(of(page([admin(1, 7)])));
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector(
        '[data-testid="tenant-admin-row-menu-1"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="create-tenant-admin"]')).toBeNull();
    expect(document.querySelector('[data-testid="edit-tenant-admin-1"]')).toBeNull();
    expect(document.querySelector('[data-testid="delete-tenant-admin-1"]')).toBeNull();
    expect(document.querySelector('[data-testid="tenant-admin-detail-1"]')).not.toBeNull();

    fixture.destroy();
    document.querySelectorAll('.cdk-overlay-container').forEach((node) => node.replaceChildren());
    grants = new Set(['tenant-admins.show', 'tenant-admins.create']);
    adminsApi.list.mockReturnValueOnce(of(page([admin(1, 7)])));
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="create-tenant-admin"]'),
    ).not.toBeNull();
  });

  it('offers mutually exclusive restore, deactivate, and activate row actions', () => {
    const selfDeleted = {
      ...admin(2, 7),
      is_active: 0 as const,
      deleted_by_user_at: '2026-08-20T00:00:00Z',
    };
    const inactive = { ...admin(3, 7), is_active: 0 as const };
    adminsApi.list.mockReturnValueOnce(of(page([admin(1, 7), selfDeleted, inactive])));
    fixture = TestBed.createComponent(TenantAdminListComponent);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector(
        '[data-testid="tenant-admin-row-menu-1"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(document.querySelector('[data-testid="deactivate-tenant-admin-1"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="restore-tenant-admin-1"]')).toBeNull();
    expect(document.querySelector('[data-testid="activate-tenant-admin-1"]')).toBeNull();

    document.querySelectorAll('.cdk-overlay-container').forEach((node) => node.replaceChildren());
    (
      fixture.nativeElement.querySelector(
        '[data-testid="tenant-admin-row-menu-2"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(document.querySelector('[data-testid="restore-tenant-admin-2"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="deactivate-tenant-admin-2"]')).toBeNull();
    expect(document.querySelector('[data-testid="activate-tenant-admin-2"]')).toBeNull();

    document.querySelectorAll('.cdk-overlay-container').forEach((node) => node.replaceChildren());
    (
      fixture.nativeElement.querySelector(
        '[data-testid="tenant-admin-row-menu-3"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(document.querySelector('[data-testid="activate-tenant-admin-3"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="deactivate-tenant-admin-3"]')).toBeNull();
    expect(document.querySelector('[data-testid="restore-tenant-admin-3"]')).toBeNull();
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function admin(id: number, tenantId: number): TenantAdminListItem {
  return {
    id,
    tenant_id: tenantId,
    role_id: 2,
    name: `Admin ${id}`,
    email: `a${id}@example.com`,
    image_url: null,
    is_active: 1,
    blocked: 0,
    is_owner: 0,
    deleted_by_user_at: null,
    created_at: '2026-01-01',
    updated_at: '2026-08-01',
    role: {
      id: 2,
      name: 'Support',
      description: null,
      permission_type: TenantRolePermissionType.CUSTOM,
      admins_count: 2,
    },
    tenant: {
      id: tenantId,
      code: tenantId === 7 ? 'ACME' : 'GLOBEX',
      type: TenantTypeEnum.RETAILER,
      is_active: 1,
      email: null,
      phone: '+201000000000',
      image_url: null,
      name: tenantId === 7 ? 'Acme' : 'Globex',
      slug: tenantId === 7 ? 'acme' : 'globex',
      created_at: '2026-01-01',
      updated_at: '2026-08-01',
    },
  };
}

function page<T>(items: T[], overrides: Partial<Pagination> = {}) {
  return {
    items,
    pagination: {
      total: items.length,
      per_page: 10,
      current_page: 1,
      last_page: 1,
      from: items.length ? 1 : null,
      to: items.length || null,
      ...overrides,
    },
  };
}

function roleCollection() {
  return [
    {
      id: 2,
      name: 'Support',
      description: null,
      permission_type: TenantRolePermissionType.CUSTOM,
      admins_count: 2,
    },
  ];
}
function tenantPage() {
  return page([
    { id: 7, name: 'Acme' },
    { id: 8, name: 'Globex' },
  ]);
}

function rolePage<T>(items: T[]) {
  return {
    items,
    pagination: {
      total: items.length,
      per_page: 20,
      current_page: 1,
      last_page: 1,
      from: null,
      to: null,
    },
  };
}
