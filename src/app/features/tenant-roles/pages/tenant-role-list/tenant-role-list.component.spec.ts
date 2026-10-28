import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { Pagination } from '@core/models/paginated.model';
import { PermissionService } from '@core/authorization/permission.service';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantRoleListItem } from '@domain/models/tenant-role.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantRolesApiService } from '../../services/tenant-roles-api.service';
import { TENANT_ROLE_SORTABLE_COLUMNS } from './tenant-role-list-view';
import { TenantRoleListComponent } from './tenant-role-list.component';

describe('TenantRoleListComponent', () => {
  let fixture: ComponentFixture<TenantRoleListComponent>;
  let query$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let rolesApi: { list: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> };
  let grants: Set<string>;

  beforeEach(async () => {
    query$ = new BehaviorSubject(convertToParamMap({}));
    rolesApi = { list: vi.fn(() => of(page([]))), destroy: vi.fn(() => of(undefined)) };
    grants = new Set([
      'tenant-roles.show',
      'tenant-roles.create',
      'tenant-roles.update',
      'tenant-roles.destroy',
    ]);
    await TestBed.configureTestingModule({
      imports: [TenantRoleListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantRolesApiService, useValue: rolesApi },
        { provide: TenantsApiService, useValue: { listDropdown: vi.fn(() => of(page([]))) } },
        {
          provide: TenantLookup,
          useValue: { nameFor: (id: number) => (id === 7 ? 'Acme' : undefined) },
        },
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

  it('shows the choose-tenant state and does not request role rows without a selection', () => {
    fixture = TestBed.createComponent(TenantRoleListComponent);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="choose-tenant-prompt"]'),
    ).not.toBeNull();
    expect(text()).toContain('tenantRoles.list.chooseTenant.title');
    expect(rolesApi.list).not.toHaveBeenCalled();
  });

  it('loads only after URL tenant selection, names that tenant, and exposes only allowed sorting', () => {
    query$.next(convertToParamMap({ tenantId: '7', sortBy: 'updated_at', sortDirection: 'desc' }));
    rolesApi.list.mockReturnValueOnce(of(page([role(2)])));
    fixture = TestBed.createComponent(TenantRoleListComponent);
    fixture.detectChanges();

    expect(rolesApi.list).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 7,
        sort: { field: 'updated_at', direction: 'desc' },
      }),
    );
    expect(fixture.componentInstance.selectedTenantName()).toBe('Acme');
    expect(fixture.componentInstance.sortableColumns).toEqual(['id', 'created_at', 'updated_at']);
    expect(TENANT_ROLE_SORTABLE_COLUMNS).not.toContain('name');
  });

  it('uses the same role list with a fixed tenant and no tenant selector', () => {
    rolesApi.list.mockReturnValueOnce(of(page([role(2)])));
    fixture = TestBed.createComponent(TenantRoleListComponent);
    fixture.componentRef.setInput('scopedTenantId', 7);
    fixture.componentRef.setInput('scopedTenantName', 'Acme');
    fixture.detectChanges();

    expect(rolesApi.list).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 7 }));
    expect(fixture.componentInstance.selectedTenantName()).toBe('Acme');
    expect(fixture.componentInstance.filters()).toEqual([]);
    expect(fixture.nativeElement.querySelector('[data-testid="choose-tenant-prompt"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="create-tenant-role"]'),
    ).not.toBeNull();
    expect(fixture.componentInstance.columns().map((column) => column.key)).toContain('id');
    expect(fixture.nativeElement.querySelector('.tenant-role-list__sort')).toBeNull();
    expect(fixture.nativeElement.querySelector('.filter-bar__pill--filters')).not.toBeNull();
  });

  it('round-trips tenant and search filters through the URL and resets the page', () => {
    query$.next(convertToParamMap({ tenantId: '7', page: '3' }));
    fixture = TestBed.createComponent(TenantRoleListComponent);
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.applyFilters({ tenantId: 9, search: 'support' });

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { search: 'support', page: 1, tenantId: 9 },
      }),
    );
  });

  it('renders loading, error, empty, filtered-empty and populated states', () => {
    query$.next(convertToParamMap({ tenantId: '7' }));
    rolesApi.list.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(TenantRoleListComponent);
    fixture.detectChanges();
    expect(text()).toContain('tenantRoles.list.loading');

    fixture.destroy();
    rolesApi.list.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    fixture = TestBed.createComponent(TenantRoleListComponent);
    fixture.detectChanges();
    expect(text()).toContain('tenantRoles.list.error.title');

    fixture.destroy();
    rolesApi.list.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(TenantRoleListComponent);
    fixture.detectChanges();
    expect(text()).toContain('tenantRoles.list.empty.title');

    fixture.destroy();
    query$.next(convertToParamMap({ tenantId: '7', search: 'missing' }));
    rolesApi.list.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(TenantRoleListComponent);
    fixture.detectChanges();
    expect(text()).toContain('tenantRoles.list.filteredEmpty.title');

    fixture.destroy();
    query$.next(convertToParamMap({ tenantId: '7' }));
    rolesApi.list.mockReturnValueOnce(of(page([role(3)])));
    fixture = TestBed.createComponent(TenantRoleListComponent);
    fixture.detectChanges();
    expect(text()).toContain('Role 3');
  });

  it('hides role mutations for view-only access and reveals create only with its grant', () => {
    grants = new Set(['tenant-roles.show']);
    query$.next(convertToParamMap({ tenantId: '7' }));
    rolesApi.list.mockReturnValueOnce(of(page([role(2)])));
    fixture = TestBed.createComponent(TenantRoleListComponent);
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector(
        '[data-testid="tenant-role-row-menu-2"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="create-tenant-role"]')).toBeNull();
    expect(document.querySelector('[data-testid="edit-tenant-role-2"]')).toBeNull();
    expect(document.querySelector('[data-testid="delete-tenant-role-2"]')).toBeNull();
    expect(document.querySelector('[data-testid="tenant-role-detail-2"]')).not.toBeNull();
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function role(id: number): TenantRoleListItem {
  return {
    id,
    name: `Role ${id}`,
    description: null,
    permission_type: TenantRolePermissionType.CUSTOM,
    admins_count: 2,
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
