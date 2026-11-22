import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ActionReasonDialogComponent } from '@shared/components/action-reason-dialog/action-reason-dialog.component';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, UrlTree, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { permissionGuard } from '@core/guards/permission.guard';
import { SessionStore } from '@core/auth/session.store';
import { Pagination } from '@core/models/paginated.model';
import { ToastService } from '@core/notifications/toast.service';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { Administrator } from '@domain/models/admin.model';
import { Role } from '@domain/models/role.model';
import { Tenant, TenantListItem } from '@domain/models/tenant.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { tenantsRoutes } from '../../tenants.routes';
import { TenantsApiService } from '../../services/tenants-api.service';
import { TenantListComponent } from './tenant-list.component';

describe('TenantListComponent', () => {
  let fixture: ComponentFixture<TenantListComponent>;
  let tenantsApi: {
    list: ReturnType<typeof vi.fn>;
    show: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    lifecycle: ReturnType<typeof vi.fn>;
    deletionPreview: ReturnType<typeof vi.fn>;
    changeLifecycle: ReturnType<typeof vi.fn>;
    startExport: ReturnType<typeof vi.fn>;
    exportStatus: ReturnType<typeof vi.fn>;
    downloadExport: ReturnType<typeof vi.fn>;
    startImport: ReturnType<typeof vi.fn>;
    startImportValidation: ReturnType<typeof vi.fn>;
    importValidationStatus: ReturnType<typeof vi.fn>;
  };
  let dialog: {
    open: ReturnType<typeof vi.fn>;
  };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    tenantsApi = {
      list: vi.fn(() => of(page([]))),
      show: vi.fn(() => of(tenantDetail(7))),
      destroy: vi.fn(() => of(undefined)),
      lifecycle: vi.fn(() => of({ lifecycle_state: 'active', lifecycle_version: 2 })),
      deletionPreview: vi.fn(() => of({ can_delete: true, blockers: [] })),
      changeLifecycle: vi.fn(() => of(undefined)),
      startExport: vi.fn(() => new Subject()),
      exportStatus: vi.fn(() => new Subject()),
      downloadExport: vi.fn(() => new Subject()),
      startImport: vi.fn(() => new Subject()),
      startImportValidation: vi.fn(() => new Subject()),
      importValidationStatus: vi.fn(() => new Subject()),
    };
    dialog = {
      open: vi.fn((component: unknown) => ({
        afterClosed: () => of(component === ActionReasonDialogComponent ? 'Policy review' : true),
      })),
    };

    await TestBed.configureTestingModule({
      imports: [TenantListComponent],
      providers: [
        provideRouter([{ path: 'tenants', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantsApiService, useValue: tenantsApi },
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

    TestBed.inject(SessionStore).setAdmin(adminWithPermissions(TENANT_PERMISSIONS));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders loading while the first page is in flight', () => {
    tenantsApi.list.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenants.list.loading');
  });

  it('renders an empty state with create affordance when no tenants exist', () => {
    tenantsApi.list.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenants.list.empty.title');
    expect(query('[data-testid="create-tenant"]')).not.toBeNull();
  });

  it('renders a distinct filtered-empty state with clear filters', () => {
    queryParamMap$.next(convertToParamMap({ search: 'missing', type: '1', isActive: '1' }));
    tenantsApi.list.mockReturnValueOnce(of(page([], { total: 0 })));

    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenants.list.filteredEmpty.title');
    expect(text()).toContain('tenants.list.filteredEmpty.action');
    expect(text()).not.toContain('tenants.list.empty.title');
  });

  it('renders error with retry and refetches when retry is clicked', () => {
    tenantsApi.list
      .mockReturnValueOnce(throwError(() => ({ statusCode: 500, message: 'errors.server' })))
      .mockReturnValueOnce(of(page([tenantListItem(7)])));

    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenants.list.error.title');
    buttonContaining('actions.retry')?.click();
    fixture.detectChanges();

    expect(tenantsApi.list).toHaveBeenCalledTimes(2);
  });

  it('derives the three filters from the URL and resets page on filter change', () => {
    queryParamMap$.next(
      convertToParamMap({
        search: 'acme',
        type: '3',
        isActive: '0',
        page: '4',
        per_page: '25',
      }),
    );
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    expect(tenantsApi.list).toHaveBeenCalledWith({
      search: 'acme',
      type: 3,
      isActive: 0,
      page: 4,
      per_page: 25,
    });

    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.applyFilters({ search: 'store', type: 1, isActive: 1 });

    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: {
        search: 'store',
        type: 1,
        isActive: 1,
        vendorId: null,
        page: 1,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('renders users_count but never marks a column sortable', () => {
    tenantsApi.list.mockReturnValueOnce(of(page([tenantListItem(7)])));
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    const usersColumn = fixture.componentInstance
      .columns()
      .find((column) => column.key === 'users_count');
    expect(usersColumn).toBeDefined();
    expect(text()).toContain('tenants.list.columns.usersCount');
    // The tenants index has no sort parameter at all (A-001): no column is
    // declared sortable, so no header can put sortBy on the wire.
    expect(fixture.componentInstance.sortableColumns).toHaveLength(0);
    const firstCall = tenantsApi.list.mock.calls[0]?.[0] as Record<string, unknown> | undefined;
    expect(firstCall?.['sort']).toBeUndefined();
  });

  /** OPEN-13 closed — `indexSelected()` now selects email/phone, shown as one Contact column. */
  it('renders a contact column from email, falling back to phone', () => {
    tenantsApi.list.mockReturnValueOnce(of(page([tenantListItem(7)])));
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    const contact = fixture.componentInstance.columns().find((column) => column.key === 'contact');
    expect(contact).toBeDefined();
    expect(text()).toContain('tenants.list.columns.contact');
    expect(contact!.cell!({ ...tenantListItem(7), email: null, phone: '+2010' })).toBe('+2010');
  });

  it('shows the search hint noting that search also matches email and phone', () => {
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenants.filters.searchHint');
  });

  it('renders each tenant record exactly once in the table layout', () => {
    tenantsApi.list.mockReturnValueOnce(of(page([tenantListItem(7), tenantListItem(8)])));

    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    const tableText = textWithoutResponsiveCards();

    expect(countOccurrences(tableText, 'Acme 7')).toBe(1);
    expect(countOccurrences(tableText, 'acme-7')).toBe(1);
    expect(countOccurrences(tableText, 'Acme 8')).toBe(1);
    expect(countOccurrences(tableText, 'acme-8')).toBe(1);
  });

  it('recovers an out-of-range page by navigating back to the last page', () => {
    queryParamMap$.next(convertToParamMap({ page: '99' }));
    // The backend echoes the requested page past last_page; the controller
    // spots it and navigates back to the last valid page.
    tenantsApi.list.mockReturnValueOnce(
      of(page([tenantListItem(7)], { total: 30, current_page: 99, last_page: 3 })),
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ page: 3 }),
        replaceUrl: true,
      }),
    );
  });

  it('leaves every mutating list control absent for a view-only actor', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([TENANTS_SHOW_PERMISSION]));
    tenantsApi.list.mockReturnValueOnce(of(page([tenantListItem(7)])));

    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();
    openRowMenu(7);

    expect(query('[data-testid="create-tenant"]')).toBeNull();
    expect(queryOverlay('[data-testid="edit-tenant-7"]')).toBeNull();
    expect(queryOverlay('[data-testid="delete-tenant-7"]')).toBeNull();
    expect(query('[data-testid="toggle-tenant-active-7"]')).toBeNull();
    expect(query('[data-testid="export-start"]')).toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).toBeNull();
    expect(queryOverlay('[data-testid="tenant-detail-7"]')).not.toBeNull();
  });

  it('gates the export and import toolbar controls by their own permissions', () => {
    tenantsApi.list.mockReturnValue(of(page([tenantListItem(7)])));

    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([
        TENANTS_SHOW_PERMISSION,
        TENANTS_EXPORT_PERMISSION,
        TENANTS_IMPORT_PERMISSION,
      ]),
    );
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    expect(query('[data-testid="export-start"]')).not.toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).not.toBeNull();

    fixture.destroy();
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([TENANTS_SHOW_PERMISSION, TENANTS_IMPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    expect(query('[data-testid="export-start"]')).toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).not.toBeNull();

    fixture.destroy();
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([TENANTS_SHOW_PERMISSION, TENANTS_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    expect(query('[data-testid="export-start"]')).not.toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).toBeNull();
  });

  it('dispatches delete only after the typed name matches the tenant exactly', () => {
    tenantsApi.list.mockReturnValue(of(page([tenantListItem(7)])));
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    openRowMenu(7);
    queryOverlay('[data-testid="delete-tenant-7"]')?.dispatchEvent(new MouseEvent('click'));

    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'tenants.delete.title',
          prompt: 'tenants.delete.prompt',
          expectedValue: 'Acme 7',
          confirmLabel: 'tenants.actions.delete',
        }),
      }),
    );
    expect(tenantsApi.destroy).toHaveBeenCalledWith(7);
    expect(tenantsApi.list).toHaveBeenCalledTimes(2);
  });

  it('sends no delete request when the typed-name confirmation is dismissed', () => {
    tenantsApi.list.mockReturnValue(of(page([tenantListItem(7)])));
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(false) });
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    openRowMenu(7);
    queryOverlay('[data-testid="delete-tenant-7"]')?.dispatchEvent(new MouseEvent('click'));

    expect(tenantsApi.destroy).not.toHaveBeenCalled();
    expect(tenantsApi.list).toHaveBeenCalledTimes(1);
  });

  it('collects a reason before requesting a versioned suspension', () => {
    tenantsApi.list.mockReturnValue(of(page([tenantListItem(7)])));
    tenantsApi.changeLifecycle.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    (query('[data-testid="toggle-tenant-active-7"] button') as HTMLElement | null)?.click();
    fixture.detectChanges();

    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'tenants.lifecycle.suspend',
          description: 'tenants.lifecycle.suspendPrompt',
          name: 'Acme 7',
        }),
      }),
    );
    expect(tenantsApi.changeLifecycle).toHaveBeenCalledWith(7, 'suspend', 'Policy review', 2);
  });

  it('sends no request when the flip confirmation is dismissed', () => {
    tenantsApi.list.mockReturnValue(of(page([tenantListItem(7)])));
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(false) });
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    (query('[data-testid="toggle-tenant-active-7"] button') as HTMLElement | null)?.click();
    fixture.detectChanges();

    expect(tenantsApi.changeLifecycle).not.toHaveBeenCalled();
    expect(tenantsApi.list).toHaveBeenCalledTimes(1);
  });

  it('keeps the displayed state unchanged until the flip resolves, then reloads', () => {
    tenantsApi.list.mockReturnValue(of(page([tenantListItem(7)])));
    const flip = new Subject<void | undefined>();
    tenantsApi.changeLifecycle.mockReturnValueOnce(flip);
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    (query('[data-testid="toggle-tenant-active-7"] button') as HTMLElement | null)?.click();
    fixture.detectChanges();

    // In flight: the row still shows the prior state and the list has not reloaded.
    expect(textWithoutResponsiveCards()).toContain('tenants.status.active');
    expect(tenantsApi.list).toHaveBeenCalledTimes(1);

    flip.next(undefined);
    fixture.detectChanges();

    expect(tenantsApi.list).toHaveBeenCalledTimes(2);
  });

  it('retains the prior state and surfaces the message when the flip is refused', () => {
    tenantsApi.list.mockReturnValue(of(page([tenantListItem(7)])));
    tenantsApi.changeLifecycle.mockReturnValueOnce(
      throwError(() => ({ statusCode: 400, message: 'tenant::app.tenants.toggle_failed' })),
    );
    const toastError = vi
      .spyOn(TestBed.inject(ToastService), 'error')
      .mockImplementation(() => undefined);
    const session = authenticatedSession();
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    (query('[data-testid="toggle-tenant-active-7"] button') as HTMLElement | null)?.click();
    fixture.detectChanges();

    expect(toastError).toHaveBeenCalledWith('tenant::app.tenants.toggle_failed');
    expect(textWithoutResponsiveCards()).toContain('tenants.status.active');
    expect(tenantsApi.list).toHaveBeenCalledTimes(1);
    expect(session.isAuthenticated()).toBe(true);
  });

  it('disables the flip control while the request is in flight', () => {
    tenantsApi.list.mockReturnValue(of(page([tenantListItem(7)])));
    tenantsApi.changeLifecycle.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    (query('[data-testid="toggle-tenant-active-7"] button') as HTMLElement | null)?.click();
    fixture.detectChanges();

    // Material renders the switch itself as a button[role="switch"]; the
    // disabled state lands on that element, not on a checkbox input.
    const switchButton = query('[data-testid="toggle-tenant-active-7"] button');
    expect((switchButton as HTMLButtonElement | null)?.disabled).toBe(true);
  });

  it('starts the export with the current list filters so the file matches the screen', () => {
    vi.useFakeTimers();
    queryParamMap$.next(convertToParamMap({ search: 'acme', isActive: '1', page: '2' }));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([TENANTS_SHOW_PERMISSION, TENANTS_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    (query('[data-testid="export-start"]') as HTMLButtonElement).click();

    expect(tenantsApi.startExport).toHaveBeenCalledTimes(1);
    expect(tenantsApi.startExport).toHaveBeenCalledWith({
      search: 'acme',
      isActive: 1,
      page: 2,
    });
  });

  it('walks the export phases to ready and offers the download', () => {
    vi.useFakeTimers();
    tenantsApi.startExport.mockReturnValue(
      of({ job_id: 'job-1', status: 'QUEUED', estimated_count: 12 }),
    );
    tenantsApi.exportStatus = vi
      .fn(() => of(exportStatus('COMPLETED')))
      .mockReturnValueOnce(of(exportStatus('QUEUED')))
      .mockReturnValueOnce(of(exportStatus('PROCESSING')));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([TENANTS_SHOW_PERMISSION, TENANTS_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    (query('[data-testid="export-start"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(text()).toContain('export.phase.polling');

    vi.advanceTimersByTime(3_000);
    vi.advanceTimersByTime(3_000);
    fixture.detectChanges();

    expect(query('[data-testid="export-download"]')).not.toBeNull();
  });

  it('offers re-run with no download link when the export expired', () => {
    vi.useFakeTimers();
    tenantsApi.startExport.mockReturnValue(
      of({ job_id: 'job-1', status: 'QUEUED', estimated_count: 12 }),
    );
    tenantsApi.exportStatus.mockReturnValue(of(exportStatus('EXPIRED')));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([TENANTS_SHOW_PERMISSION, TENANTS_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    (query('[data-testid="export-start"]') as HTMLButtonElement).click();
    vi.advanceTimersByTime(0);
    fixture.detectChanges();

    expect(query('[data-testid="export-download"]')).toBeNull();
    expect(query('[data-testid="export-retry"]')).not.toBeNull();
  });

  it('offers a manual re-check when the poll budget is exhausted', () => {
    vi.useFakeTimers();
    tenantsApi.startExport.mockReturnValue(
      of({ job_id: 'job-1', status: 'QUEUED', estimated_count: 12 }),
    );
    tenantsApi.exportStatus.mockReturnValue(of(exportStatus('PROCESSING')));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([TENANTS_SHOW_PERMISSION, TENANTS_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    (query('[data-testid="export-start"]') as HTMLButtonElement).click();
    vi.advanceTimersByTime(40 * 3_000);
    fixture.detectChanges();

    expect(query('[data-testid="export-recheck"]')).not.toBeNull();
  });

  it('stops polling when the component is destroyed', () => {
    vi.useFakeTimers();
    tenantsApi.startExport.mockReturnValue(
      of({ job_id: 'job-1', status: 'QUEUED', estimated_count: 12 }),
    );
    tenantsApi.exportStatus.mockReturnValue(of(exportStatus('PROCESSING')));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([TENANTS_SHOW_PERMISSION, TENANTS_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    (query('[data-testid="export-start"]') as HTMLButtonElement).click();
    vi.advanceTimersByTime(3_000);
    const pollsSoFar = tenantsApi.exportStatus.mock.calls.length;
    expect(pollsSoFar).toBeGreaterThan(0);

    fixture.destroy();
    vi.advanceTimersByTime(30 * 3_000);

    expect(tenantsApi.exportStatus.mock.calls.length).toBe(pollsSoFar);
  });

  it('opens the import dialog with tenant copy for a permitted actor', () => {
    tenantsApi.list.mockReturnValue(of(page([tenantListItem(7)])));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([TENANTS_SHOW_PERMISSION, TENANTS_IMPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantListComponent);
    fixture.detectChanges();

    (query('[data-testid="open-import-dialog"]') as HTMLButtonElement).click();

    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({
          titleKey: 'tenants.import.title',
          overrideLabelKey: 'tenants.import.overrideLabel',
          api: expect.any(Object),
        }),
      }),
    );
  });

  it('routes denied direct tenant mutations to forbidden without ending the session (FR-004)', () => {
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    session.setAdmin(adminWithPermissions([TENANTS_SHOW_PERMISSION]));
    const createRoute = tenantsRoutes.find((candidate) => candidate.path === 'new');
    if (!createRoute) {
      throw new Error('Missing tenants route: new');
    }

    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(createRoute, [], {} as never),
    );

    expect(result instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/forbidden');
    expect(session.isAuthenticated()).toBe(true);
  });

  /**
   * Row actions live behind an overflow menu (Tagus members-list pattern), so
   * a test that wants them must open the menu first; the items then render in
   * the CDK overlay attached to `document.body`, outside the fixture element.
   */
  function openRowMenu(id: number): void {
    (query(`[data-testid="tenant-row-menu-${id}"]`) as HTMLButtonElement | null)?.click();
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

function exportStatus(status: string) {
  return {
    job_id: 'job-1',
    status,
    requested_at: '2026-08-17T10:00:00+00:00',
  };
}

const TENANTS_SHOW_PERMISSION = 'tenants.show' satisfies PermissionKey;
const TENANTS_CREATE_PERMISSION = 'tenants.create' satisfies PermissionKey;
const TENANTS_UPDATE_PERMISSION = 'tenants.update' satisfies PermissionKey;
const TENANTS_DESTROY_PERMISSION = 'tenants.destroy' satisfies PermissionKey;
const TENANTS_EXPORT_PERMISSION = 'tenants.export' satisfies PermissionKey;
const TENANTS_IMPORT_PERMISSION = 'tenants.import' satisfies PermissionKey;
const TENANT_PERMISSIONS = [
  TENANTS_SHOW_PERMISSION,
  TENANTS_CREATE_PERMISSION,
  TENANTS_UPDATE_PERMISSION,
  TENANTS_DESTROY_PERMISSION,
  TENANTS_EXPORT_PERMISSION,
  TENANTS_IMPORT_PERMISSION,
] as const satisfies readonly PermissionKey[];

function role(permissions: readonly PermissionKey[]): Role {
  return {
    id: 99,
    name: 'Operator',
    description: null,
    permission_type: RolePermissionType.CUSTOM,
    permissions: [...permissions],
    admins_count: 1,
  };
}

function tenantListItem(id: number, overrides: Partial<TenantListItem> = {}): TenantListItem {
  return {
    id,
    code: `acme-${id}`,
    type: TenantTypeEnum.RETAILER,
    is_active: 1,
    image_url: null,
    name: `Acme ${id}`,
    slug: `acme-${id}`,
    email: `ops@acme${id}.com`,
    phone: '+201234567890',
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    users_count: 4,
    ...overrides,
  };
}

function tenantDetail(id: number): Tenant {
  return {
    ...tenantListItem(id),
    email: `ops@acme${id}.com`,
    phone: '+201234567890',
    updated_at: '2026-08-02T09:12:44+00:00',
    translations: [
      { locale: 'en', name: `Acme ${id}`, slug: `acme-${id}` },
      { locale: 'ar', name: 'أكمي', slug: 'اكمی' },
    ],
  };
}

function page(items: readonly TenantListItem[], overrides: Partial<Pagination> = {}) {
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
    role: role(permissions),
  };
}

function authenticatedSession(): SessionStore {
  const session = TestBed.inject(SessionStore);
  session.setCredential({
    token: 'token',
    expiresAt: Date.now() + 60_000,
    refreshableUntil: Date.now() + 60_000,
  });
  session.setAdmin(adminWithPermissions(TENANT_PERMISSIONS));
  return session;
}
