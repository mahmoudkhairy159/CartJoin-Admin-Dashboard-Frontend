import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router, UrlTree } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { PermissionKey } from '@core/authorization/permission-keys';
import { Pagination } from '@core/models/paginated.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { Role } from '@domain/models/role.model';
import { RolesApiService } from '@features/roles/services/roles-api.service';
import { permissionGuard } from '@core/guards/permission.guard';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { rolesRoutes } from '../../roles.routes';
import { RoleListComponent } from './role-list.component';

describe('RoleListComponent', () => {
  let fixture: ComponentFixture<RoleListComponent>;
  let rolesApi: {
    list: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    rolesApi = {
      list: vi.fn(() => of(page([]))),
      destroy: vi.fn(() => of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [RoleListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: RolesApiService, useValue: rolesApi },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParamMap$.asObservable(),
            snapshot: { queryParamMap: queryParamMap$.value },
          },
        },
      ],
    }).compileComponents();

    TestBed.inject(SessionStore).setAdmin(adminWithPermissions(ROLE_PERMISSIONS));
  });

  it('renders loading while the first page is in flight', () => {
    rolesApi.list.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(RoleListComponent);
    fixture.detectChanges();

    expect(text()).toContain('roles.list.loading');
  });

  it('renders an empty state with create affordance when no roles exist', () => {
    rolesApi.list.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(RoleListComponent);
    fixture.detectChanges();

    expect(text()).toContain('roles.list.empty.title');
    expect(query('[data-testid="create-role"]')).not.toBeNull();
  });

  it('renders a distinct filtered-empty state with clear filters', () => {
    queryParamMap$.next(convertToParamMap({ search: 'missing' }));
    rolesApi.list.mockReturnValueOnce(of(page([], { total: 0 })));

    fixture = TestBed.createComponent(RoleListComponent);
    fixture.detectChanges();

    expect(text()).toContain('roles.list.filteredEmpty.title');
    expect(text()).toContain('roles.list.filteredEmpty.action');
  });

  it('renders error with retry and refetches when retry is clicked', () => {
    rolesApi.list
      .mockReturnValueOnce(throwError(() => ({ statusCode: 500, message: 'errors.server' })))
      .mockReturnValueOnce(of(page([role(2)])));

    fixture = TestBed.createComponent(RoleListComponent);
    fixture.detectChanges();

    expect(text()).toContain('roles.list.error.title');
    buttonContaining('actions.retry')?.click();
    fixture.detectChanges();

    expect(rolesApi.list).toHaveBeenCalledTimes(2);
  });

  it('derives search from the URL and writes filter changes back with page reset', () => {
    queryParamMap$.next(convertToParamMap({ search: 'manager', page: '3', per_page: '25' }));
    fixture = TestBed.createComponent(RoleListComponent);
    fixture.detectChanges();

    expect(rolesApi.list).toHaveBeenCalledWith({ search: 'manager', page: 3, per_page: 25 });

    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.applyFilters({ search: 'catalog' });

    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: { search: 'catalog', page: 1 },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('leaves every mutating list control absent for a view-only actor', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([ROLES_SHOW_PERMISSION]));
    rolesApi.list.mockReturnValueOnce(of(page([role(2)])));

    fixture = TestBed.createComponent(RoleListComponent);
    fixture.detectChanges();
    openRowMenu(2);

    expect(query('[data-testid="create-role"]')).toBeNull();
    expect(queryOverlay('[data-testid="edit-role-2"]')).toBeNull();
    expect(queryOverlay('[data-testid="delete-role-2"]')).toBeNull();
    expect(queryOverlay('[data-testid="role-detail-2"]')).not.toBeNull();
  });

  it('does not offer the empty-state create action to a view-only actor', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([ROLES_SHOW_PERMISSION]));
    rolesApi.list.mockReturnValueOnce(of(page([])));

    fixture = TestBed.createComponent(RoleListComponent);
    fixture.detectChanges();

    expect(query('[data-testid="create-role"]')).toBeNull();
    expect(text()).toContain('roles.list.empty.title');
    expect(text()).not.toContain('roles.actions.create');
  });

  it('applies permissionGuard with each roles child route permission', () => {
    expectRouteGuard('', ROLES_SHOW_PERMISSION);
    expectRouteGuard('new', ROLES_CREATE_PERMISSION);
    expectRouteGuard(':id', ROLES_SHOW_PERMISSION);
    expectRouteGuard(':id/edit', ROLES_UPDATE_PERMISSION);
  });

  it('routes denied direct role mutations to forbidden without ending the session', () => {
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    session.setAdmin(adminWithPermissions([ROLES_SHOW_PERMISSION]));
    const createRoute = routeByPath('new');

    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(createRoute, [], {} as never),
    );

    expect(result instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/forbidden');
    expect(session.isAuthenticated()).toBe(true);
  });

  it('allows a permitted direct role route', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([ROLES_CREATE_PERMISSION]));
    const createRoute = routeByPath('new');

    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(createRoute, [], {} as never),
    );

    expect(result).toBe(true);
  });

  it('renders each role record exactly once in the table layout', () => {
    rolesApi.list.mockReturnValueOnce(of(page([role(2), role(3)])));

    fixture = TestBed.createComponent(RoleListComponent);
    fixture.detectChanges();

    const tableText = textWithoutResponsiveCards();

    expect(countOccurrences(tableText, 'Role 2')).toBe(1);
    expect(countOccurrences(tableText, 'Role 3')).toBe(1);
  });

  it('renders the plain empty state and not the filtered-empty state when no filter is active', () => {
    rolesApi.list.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(RoleListComponent);
    fixture.detectChanges();

    expect(text()).toContain('roles.list.empty.title');
    expect(text()).toContain('roles.list.empty.description');
    expect(text()).not.toContain('roles.list.filteredEmpty.title');
    expect(text()).not.toContain('roles.list.filteredEmpty.description');
    expect(text()).not.toContain('roles.list.filteredEmpty.action');
  });

  it('renders the filtered-empty state and not the plain empty state when search excludes all records', () => {
    queryParamMap$.next(convertToParamMap({ search: 'missing' }));
    rolesApi.list.mockReturnValueOnce(of(page([], { total: 0 })));

    fixture = TestBed.createComponent(RoleListComponent);
    fixture.detectChanges();

    expect(text()).toContain('roles.list.filteredEmpty.title');
    expect(text()).toContain('roles.list.filteredEmpty.description');
    expect(text()).toContain('roles.list.filteredEmpty.action');
    expect(text()).not.toContain('roles.list.empty.title');
    expect(text()).not.toContain('roles.list.empty.description');
  });

  it('routes the filtered-empty action through clearFilters so the query loses the search filter', () => {
    queryParamMap$.next(convertToParamMap({ search: 'missing', page: '2' }));
    rolesApi.list.mockReturnValueOnce(of(page([], { total: 0 })));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(RoleListComponent);
    fixture.detectChanges();

    buttonContaining('roles.list.filteredEmpty.action')?.click();
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: { search: null, page: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('derives the sort from the URL query and reflects sort changes back with a page reset', () => {
    queryParamMap$.next(convertToParamMap({ sortBy: 'name', sortDirection: 'desc', page: '3' }));
    fixture = TestBed.createComponent(RoleListComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.sortState()).toEqual({ field: 'name', direction: 'desc' });

    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.applySort({ field: 'admins_count', direction: 'asc' });

    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: { sortBy: 'admins_count', sortDirection: 'asc', page: 1 },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });

    fixture.componentInstance.applySort(null);

    expect(navigate).toHaveBeenLastCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: { sortBy: null, sortDirection: null, page: 1 },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  /**
   * Row actions live behind an overflow menu (Tagus members-list pattern), so
   * a test that wants them must open the menu first; the items then render in
   * the CDK overlay attached to `document.body`, outside the fixture element.
   */
  function openRowMenu(id: number): void {
    (query(`[data-testid="role-row-menu-${id}"]`) as HTMLButtonElement | null)?.click();
    fixture.detectChanges();
  }

  function queryOverlay(selector: string): Element | null {
    return document.querySelector(selector) as Element | null;
  }

  function query(selector: string): Element | null {
    return fixture.nativeElement.querySelector(selector) as Element | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function textWithoutResponsiveCards(): string {
    const clone = (fixture.nativeElement as HTMLElement).cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.tagus-table-cards').forEach((element) => element.remove());
    return clone.textContent ?? '';
  }

  function buttonContaining(label: string): HTMLButtonElement | null {
    return (
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((button) =>
        button.textContent?.includes(label),
      ) ?? null
    );
  }
});

function countOccurrences(value: string, search: string): number {
  return value.split(search).length - 1;
}

const ROLES_SHOW_PERMISSION = 'roles.show' satisfies PermissionKey;
const ROLES_CREATE_PERMISSION = 'roles.create' satisfies PermissionKey;
const ROLES_UPDATE_PERMISSION = 'roles.update' satisfies PermissionKey;
const ROLES_DESTROY_PERMISSION = 'roles.destroy' satisfies PermissionKey;
const ROLE_PERMISSIONS = [
  ROLES_SHOW_PERMISSION,
  ROLES_CREATE_PERMISSION,
  ROLES_UPDATE_PERMISSION,
  ROLES_DESTROY_PERMISSION,
] as const satisfies readonly PermissionKey[];

function routeByPath(path: string) {
  const route = rolesRoutes.find((candidate) => candidate.path === path);
  if (!route) {
    throw new Error(`Missing roles route: ${path}`);
  }
  return route;
}

function expectRouteGuard(path: string, permission: PermissionKey): void {
  const route = routeByPath(path);
  expect(route.canMatch).toEqual([permissionGuard]);
  expect(route.data?.['permission']).toBe(permission);
}

function role(id: number, overrides: Partial<Role> = {}): Role {
  return {
    id,
    name: `Role ${id}`,
    description: null,
    permission_type: RolePermissionType.CUSTOM,
    permissions: [ROLES_SHOW_PERMISSION],
    admins_count: 0,
    ...overrides,
  };
}

function page(items: Role[], overrides: Partial<Pagination> = {}) {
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

function adminWithPermissions(permissions: readonly PermissionKey[]): Administrator {
  return {
    id: 1,
    email: 'admin@example.com',
    username: 'admin',
    phone: '+201001001001',
    birth_date: null,
    name: 'Admin',
    is_active: 1,
    blocked: 0,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    image_url: null,
    created_at: '2026-08-17T00:00:00.000000Z',
    updated_at: '2026-08-17T00:00:00.000000Z',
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
