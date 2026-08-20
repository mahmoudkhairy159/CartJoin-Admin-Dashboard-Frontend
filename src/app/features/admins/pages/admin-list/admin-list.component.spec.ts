import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router, UrlTree } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { Pagination } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator, AdministratorListItem } from '@domain/models/admin.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { Role } from '@domain/models/role.model';
import { permissionGuard } from '@core/guards/permission.guard';
import { RolesApiService } from '@features/roles/services/roles-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { adminsRoutes } from '../../admins.routes';
import { AdminsApiService } from '../../services/admins-api.service';
import { AdminListComponent } from './admin-list.component';

describe('AdminListComponent', () => {
  let fixture: ComponentFixture<AdminListComponent>;
  let adminsApi: {
    list: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    deactivate: ReturnType<typeof vi.fn>;
    reactivate: ReturnType<typeof vi.fn>;
    toggleStatus: ReturnType<typeof vi.fn>;
    startExport: ReturnType<typeof vi.fn>;
    exportStatus: ReturnType<typeof vi.fn>;
    downloadExport: ReturnType<typeof vi.fn>;
    startImport: ReturnType<typeof vi.fn>;
    startImportValidation: ReturnType<typeof vi.fn>;
    importValidationStatus: ReturnType<typeof vi.fn>;
  };
  let rolesApi: {
    listDropdown: ReturnType<typeof vi.fn>;
  };
  let dialog: {
    open: ReturnType<typeof vi.fn>;
  };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    adminsApi = {
      list: vi.fn(() => of(page([]))),
      destroy: vi.fn(() => of(undefined)),
      deactivate: vi.fn(() => of(undefined)),
      reactivate: vi.fn(() => of(undefined)),
      toggleStatus: vi.fn(() => of(undefined)),
      startExport: vi.fn(() => new Subject()),
      exportStatus: vi.fn(() => new Subject()),
      downloadExport: vi.fn(() => new Subject()),
      startImport: vi.fn(() => new Subject()),
      startImportValidation: vi.fn(() => new Subject()),
      importValidationStatus: vi.fn(() => new Subject()),
    };
    rolesApi = {
      listDropdown: vi.fn(() => of(roleOptions())),
    };
    dialog = {
      open: vi.fn(() => ({
        afterClosed: () => of(true),
      })),
    };

    await TestBed.configureTestingModule({
      imports: [AdminListComponent],
      providers: [
        provideRouter([{ path: 'admins', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: AdminsApiService, useValue: adminsApi },
        { provide: RolesApiService, useValue: rolesApi },
        { provide: MatDialog, useValue: dialog },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: queryParamMap$.asObservable(),
            snapshot: { queryParamMap: queryParamMap$.value },
          },
        },
      ],
    }).compileComponents();

    TestBed.inject(SessionStore).setAdmin(adminWithPermissions(ADMIN_PERMISSIONS));
  });

  it('renders loading while the first page is in flight', () => {
    adminsApi.list.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(text()).toContain('admins.list.loading');
  });

  it('renders an empty state with create affordance when no admins exist', () => {
    adminsApi.list.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(text()).toContain('admins.list.empty.title');
    expect(query('[data-testid="create-admin"]')).not.toBeNull();
  });

  it('renders a distinct filtered-empty state with clear filters', () => {
    queryParamMap$.next(
      convertToParamMap({ search: 'missing', isActive: '1', roleId: '3', blocked: '0' }),
    );
    adminsApi.list.mockReturnValueOnce(of(page([], { total: 0 })));

    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(text()).toContain('admins.list.filteredEmpty.title');
    expect(text()).toContain('admins.list.filteredEmpty.action');
  });

  it('renders error with retry and refetches when retry is clicked', () => {
    adminsApi.list
      .mockReturnValueOnce(throwError(() => ({ statusCode: 500, message: 'errors.server' })))
      .mockReturnValueOnce(of(page([adminListItem(7)])));

    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(text()).toContain('admins.list.error.title');
    buttonContaining('actions.retry')?.click();
    fixture.detectChanges();

    expect(adminsApi.list).toHaveBeenCalledTimes(2);
  });

  it('derives all four filters from the URL and resets page on filter change', () => {
    queryParamMap$.next(
      convertToParamMap({
        search: 'ops',
        isActive: '0',
        roleId: '3',
        blocked: '1',
        page: '4',
        per_page: '25',
      }),
    );
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(adminsApi.list).toHaveBeenCalledWith({
      search: 'ops',
      isActive: 0,
      roleId: 3,
      blocked: 1,
      page: 4,
      per_page: 25,
    });

    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.applyFilters({
      search: 'catalog',
      isActive: 1,
      roleId: 9,
      blocked: 0,
    });

    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: {
        search: 'catalog',
        isActive: 1,
        roleId: 9,
        blocked: 0,
        page: 1,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('leaves every mutating list control absent for a view-only actor', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([ADMINS_SHOW_PERMISSION]));
    adminsApi.list.mockReturnValueOnce(of(page([adminListItem(7)])));

    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();
    openRowMenu(7);

    expect(query('[data-testid="create-admin"]')).toBeNull();
    expect(queryOverlay('[data-testid="edit-admin-7"]')).toBeNull();
    expect(queryOverlay('[data-testid="delete-admin-7"]')).toBeNull();
    expect(queryOverlay('[data-testid="deactivate-admin-7"]')).toBeNull();
    expect(queryOverlay('[data-testid="reactivate-admin-7"]')).toBeNull();
    expect(query('[data-testid="toggle-admin-status-7"]')).toBeNull();
    expect(query('[data-testid="export-start"]')).toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).toBeNull();
    expect(queryOverlay('[data-testid="admin-detail-7"]')).not.toBeNull();
  });

  it('gates the export and import toolbar controls by their own permissions', () => {
    adminsApi.list.mockReturnValue(of(page([adminListItem(7)])));

    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([
        ADMINS_SHOW_PERMISSION,
        ADMINS_EXPORT_PERMISSION,
        ADMINS_IMPORT_PERMISSION,
      ]),
    );
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(query('[data-testid="export-start"]')).not.toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).not.toBeNull();

    fixture.destroy();
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([ADMINS_SHOW_PERMISSION, ADMINS_IMPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(query('[data-testid="export-start"]')).toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).not.toBeNull();

    fixture.destroy();
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([ADMINS_SHOW_PERMISSION, ADMINS_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(query('[data-testid="export-start"]')).not.toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).toBeNull();
  });

  it('starts the export with the current list filters so the file matches the screen', () => {
    queryParamMap$.next(convertToParamMap({ search: 'ops', isActive: '1', page: '2' }));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([ADMINS_SHOW_PERMISSION, ADMINS_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    (query('[data-testid="export-start"]') as HTMLButtonElement).click();

    expect(adminsApi.startExport).toHaveBeenCalledTimes(1);
    expect(adminsApi.startExport).toHaveBeenCalledWith({
      search: 'ops',
      isActive: 1,
      page: 2,
    });
  });

  it('opens the import dialog through MatDialog for a permitted actor', () => {
    adminsApi.list.mockReturnValue(of(page([adminListItem(7)])));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([ADMINS_SHOW_PERMISSION, ADMINS_IMPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    (query('[data-testid="open-import-dialog"]') as HTMLButtonElement).click();

    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({ api: expect.any(Object) }),
      }),
    );
  });

  it('gates deactivate, reactivate, and active-state switch independently', () => {
    adminsApi.list.mockReturnValue(of(page([adminListItem(7)])));

    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([ADMINS_SHOW_PERMISSION, ADMINS_DEACTIVATE_PERMISSION]),
    );
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();
    openRowMenu(7);

    expect(queryOverlay('[data-testid="deactivate-admin-7"]')).not.toBeNull();
    expect(queryOverlay('[data-testid="reactivate-admin-7"]')).toBeNull();
    expect(query('[data-testid="toggle-admin-status-7"]')).toBeNull();

    fixture.destroy();
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([ADMINS_SHOW_PERMISSION, ADMINS_REACTIVATE_PERMISSION]),
    );
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();
    openRowMenu(7);

    expect(queryOverlay('[data-testid="deactivate-admin-7"]')).toBeNull();
    expect(queryOverlay('[data-testid="reactivate-admin-7"]')).toBeNull();
    expect(query('[data-testid="toggle-admin-status-7"]')).toBeNull();

    fixture.destroy();
    adminsApi.list.mockReturnValue(of(page([adminListItem(7, { is_active: 0 })])));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([ADMINS_SHOW_PERMISSION, ADMINS_REACTIVATE_PERMISSION]),
    );
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();
    openRowMenu(7);

    expect(queryOverlay('[data-testid="deactivate-admin-7"]')).toBeNull();
    expect(queryOverlay('[data-testid="reactivate-admin-7"]')).not.toBeNull();
    expect(query('[data-testid="toggle-admin-status-7"]')).toBeNull();

    fixture.destroy();
    adminsApi.list.mockReturnValue(of(page([adminListItem(7)])));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([ADMINS_SHOW_PERMISSION, ADMINS_UPDATE_PERMISSION]),
    );
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();
    openRowMenu(7);

    expect(queryOverlay('[data-testid="deactivate-admin-7"]')).toBeNull();
    expect(queryOverlay('[data-testid="reactivate-admin-7"]')).toBeNull();
    expect(query('[data-testid="toggle-admin-status-7"]')).not.toBeNull();
  });

  it('routes the active-state switch only to toggle-status and refreshes the list', () => {
    adminsApi.list.mockReturnValue(of(page([adminListItem(7)])));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([
        ADMINS_SHOW_PERMISSION,
        ADMINS_UPDATE_PERMISSION,
        ADMINS_DEACTIVATE_PERMISSION,
      ]),
    );
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    // mat-slide-toggle renders a button[role="switch"]; the click bubbles to
    // the host's confirm interceptor.
    (query('[data-testid="toggle-admin-status-7"] button') as HTMLElement | null)?.click();
    fixture.detectChanges();

    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'admins.statusActions.toggle.title',
          confirmLabel: 'admins.actions.toggleStatus',
        }),
      }),
    );
    expect(adminsApi.toggleStatus).toHaveBeenCalledWith(7);
    expect(adminsApi.deactivate).not.toHaveBeenCalled();
    expect(adminsApi.list).toHaveBeenCalledTimes(2);
  });

  it('toasts cannot-delete-self without navigating or removing the row optimistically', () => {
    adminsApi.list.mockReturnValue(of(page([adminListItem(1)])));
    adminsApi.destroy.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 403,
        message: 'You cannot delete your own administrator account.',
      })),
    );
    const toastError = vi
      .spyOn(TestBed.inject(ToastService), 'error')
      .mockImplementation(() => undefined);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const session = authenticatedSession();
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    openRowMenu(1);
    queryOverlay('[data-testid="delete-admin-1"]')?.dispatchEvent(new MouseEvent('click'));
    fixture.detectChanges();

    expect(adminsApi.destroy.mock.calls[0]).toEqual([1]);
    expect(toastError).toHaveBeenCalledWith('You cannot delete your own administrator account.');
    expect(textWithoutResponsiveCards()).toContain('Admin 1');
    expect(adminsApi.list).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
  });

  it('toasts cannot-disable-last-privileged-admin without navigating or changing the row', () => {
    adminsApi.list.mockReturnValue(of(page([adminListItem(7)])));
    adminsApi.deactivate.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 403,
        message: 'At least one fully privileged administrator must remain active.',
      })),
    );
    const toastError = vi
      .spyOn(TestBed.inject(ToastService), 'error')
      .mockImplementation(() => undefined);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const session = authenticatedSession();
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    openRowMenu(7);
    queryOverlay('[data-testid="deactivate-admin-7"]')?.dispatchEvent(new MouseEvent('click'));
    fixture.detectChanges();

    expect(adminsApi.deactivate.mock.calls[0]).toEqual([7]);
    expect(toastError).toHaveBeenCalledWith(
      'At least one fully privileged administrator must remain active.',
    );
    expect(textWithoutResponsiveCards()).toContain('Admin 7');
    expect(textWithoutResponsiveCards()).toContain('admins.status.active');
    expect(adminsApi.list).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
  });

  it('does not offer the empty-state create action to a view-only actor', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([ADMINS_SHOW_PERMISSION]));
    adminsApi.list.mockReturnValueOnce(of(page([])));

    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(query('[data-testid="create-admin"]')).toBeNull();
    expect(text()).toContain('admins.list.empty.title');
    expect(text()).not.toContain('admins.actions.create');
  });

  it('applies permissionGuard with each admins child route permission', () => {
    expectRouteGuard('', ADMINS_SHOW_PERMISSION);
    expectRouteGuard('new', ADMINS_CREATE_PERMISSION);
    expectRouteGuard(':id', ADMINS_SHOW_PERMISSION);
    expectRouteGuard(':id/edit', ADMINS_UPDATE_PERMISSION);
  });

  it('routes denied direct admin mutations to forbidden without ending the session', () => {
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    session.setAdmin(adminWithPermissions([ADMINS_SHOW_PERMISSION]));
    const createRoute = routeByPath('new');

    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(createRoute, [], {} as never),
    );

    expect(result instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/forbidden');
    expect(session.isAuthenticated()).toBe(true);
  });

  it('allows a permitted direct admin route', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([ADMINS_CREATE_PERMISSION]));
    const createRoute = routeByPath('new');

    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(createRoute, [], {} as never),
    );

    expect(result).toBe(true);
  });

  it('renders each administrator record exactly once in the table layout', () => {
    adminsApi.list.mockReturnValueOnce(of(page([adminListItem(7), adminListItem(8)])));

    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    const tableText = textWithoutResponsiveCards();

    expect(countOccurrences(tableText, 'Admin 7')).toBe(1);
    expect(countOccurrences(tableText, 'admin_7')).toBe(1);
    expect(countOccurrences(tableText, 'Admin 8')).toBe(1);
    expect(countOccurrences(tableText, 'admin_8')).toBe(1);
  });

  it('renders the plain empty state and not the filtered-empty state when no filter is active', () => {
    adminsApi.list.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(text()).toContain('admins.list.empty.title');
    expect(text()).toContain('admins.list.empty.description');
    expect(text()).not.toContain('admins.list.filteredEmpty.title');
    expect(text()).not.toContain('admins.list.filteredEmpty.description');
    expect(text()).not.toContain('admins.list.filteredEmpty.action');
  });

  it('renders the filtered-empty state and not the plain empty state when filters exclude all records', () => {
    queryParamMap$.next(convertToParamMap({ search: 'missing', isActive: '1', blocked: '0' }));
    adminsApi.list.mockReturnValueOnce(of(page([], { total: 0 })));

    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(text()).toContain('admins.list.filteredEmpty.title');
    expect(text()).toContain('admins.list.filteredEmpty.description');
    expect(text()).toContain('admins.list.filteredEmpty.action');
    expect(text()).not.toContain('admins.list.empty.title');
    expect(text()).not.toContain('admins.list.empty.description');
  });

  it('routes the filtered-empty action through clearFilters so the query loses every filter', () => {
    queryParamMap$.next(
      convertToParamMap({ search: 'missing', isActive: '1', roleId: '3', blocked: '0' }),
    );
    adminsApi.list.mockReturnValueOnce(of(page([], { total: 0 })));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    buttonContaining('admins.list.filteredEmpty.action')?.click();
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: { search: null, isActive: null, roleId: null, blocked: null, page: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('derives the sort from the URL query and reflects sort changes back with a page reset', () => {
    queryParamMap$.next(
      convertToParamMap({ sortBy: 'created_at', sortDirection: 'desc', page: '3' }),
    );
    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.sortState()).toEqual({
      field: 'created_at',
      direction: 'desc',
    });

    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.applySort({ field: 'email', direction: 'asc' });

    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: { sortBy: 'email', sortDirection: 'asc', page: 1 },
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
    (query(`[data-testid="admin-row-menu-${id}"]`) as HTMLButtonElement | null)?.click();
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

const ADMINS_SHOW_PERMISSION = 'admins.show' satisfies PermissionKey;
const ADMINS_CREATE_PERMISSION = 'admins.create' satisfies PermissionKey;
const ADMINS_UPDATE_PERMISSION = 'admins.update' satisfies PermissionKey;
const ADMINS_DESTROY_PERMISSION = 'admins.destroy' satisfies PermissionKey;
const ADMINS_DEACTIVATE_PERMISSION = 'admins.deactivate' satisfies PermissionKey;
const ADMINS_REACTIVATE_PERMISSION = 'admins.reactivate' satisfies PermissionKey;
const ADMINS_EXPORT_PERMISSION = 'admins.export' satisfies PermissionKey;
const ADMINS_IMPORT_PERMISSION = 'admins.import' satisfies PermissionKey;
const ADMIN_PERMISSIONS = [
  ADMINS_SHOW_PERMISSION,
  ADMINS_CREATE_PERMISSION,
  ADMINS_UPDATE_PERMISSION,
  ADMINS_DESTROY_PERMISSION,
  ADMINS_DEACTIVATE_PERMISSION,
  ADMINS_REACTIVATE_PERMISSION,
] as const satisfies readonly PermissionKey[];

function routeByPath(path: string) {
  const route = adminsRoutes.find((candidate) => candidate.path === path);
  if (!route) {
    throw new Error(`Missing admins route: ${path}`);
  }
  return route;
}

function expectRouteGuard(path: string, permission: PermissionKey): void {
  const route = routeByPath(path);
  expect(route.canMatch).toEqual([permissionGuard]);
  expect(route.data?.['permission']).toBe(permission);
}

function role(id = 3): Role {
  return {
    id,
    name: `Role ${id}`,
    description: null,
    permission_type: RolePermissionType.CUSTOM,
    permissions: [ADMINS_SHOW_PERMISSION],
    admins_count: 1,
  };
}

function adminListItem(
  id: number,
  overrides: Partial<AdministratorListItem> = {},
): AdministratorListItem {
  return {
    id,
    email: `admin${id}@example.com`,
    username: `admin_${id}`,
    phone: '+201234567890',
    name: `Admin ${id}`,
    is_active: 1,
    blocked: 0,
    image_url: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    role: role(),
    ...overrides,
  };
}

function page(items: AdministratorListItem[], overrides: Partial<Pagination> = {}) {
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

function roleOptions() {
  const items: DropdownOption[] = [{ id: 3, name: 'Operations' }];
  return {
    items,
    pagination: {
      total: 1,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: 1,
      to: 1,
    },
  };
}

function adminWithPermissions(permissions: readonly PermissionKey[]): Administrator {
  return {
    ...adminListItem(1),
    birth_date: null,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    role: {
      ...role(99),
      permissions: [...permissions],
    },
  };
}

function authenticatedSession(): SessionStore {
  const session = TestBed.inject(SessionStore);
  session.setCredential({
    token: 'token',
    expiresAt: Date.now() + 60_000,
    refreshableUntil: Date.now() + 60_000,
  });
  session.setAdmin(adminWithPermissions(ADMIN_PERMISSIONS));
  return session;
}
