import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, UrlTree, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { permissionGuard } from '@core/guards/permission.guard';
import { SessionStore } from '@core/auth/session.store';
import { Pagination } from '@core/models/paginated.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { Role } from '@domain/models/role.model';
import { TenantBranch, TenantBranchListItem } from '@domain/models/tenant-branch.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { tenantBranchesRoutes } from '../../tenant-branches.routes';
import { TenantBranchesApiService } from '../../services/tenant-branches-api.service';
import { TenantBranchListComponent } from './tenant-branch-list.component';

describe('TenantBranchListComponent', () => {
  let fixture: ComponentFixture<TenantBranchListComponent>;
  let branchesApi: {
    list: ReturnType<typeof vi.fn>;
    listByTenant: ReturnType<typeof vi.fn>;
    show: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    removalPreview: ReturnType<typeof vi.fn>;
    startExport: ReturnType<typeof vi.fn>;
    exportStatus: ReturnType<typeof vi.fn>;
    downloadExport: ReturnType<typeof vi.fn>;
    startImport: ReturnType<typeof vi.fn>;
    startImportValidation: ReturnType<typeof vi.fn>;
    importValidationStatus: ReturnType<typeof vi.fn>;
  };
  let tenantsApi: {
    listDropdown: ReturnType<typeof vi.fn>;
  };
  let dialog: {
    open: ReturnType<typeof vi.fn>;
  };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    branchesApi = {
      list: vi.fn(() => of(page([]))),
      listByTenant: vi.fn(() => of(page([]))),
      show: vi.fn(() => of(branchDetail(4))),
      destroy: vi.fn(() => of(undefined)),
      removalPreview: vi.fn(() => of({ can_delete: true, blockers: {} })),
      startExport: vi.fn(() => new Subject()),
      exportStatus: vi.fn(() => new Subject()),
      downloadExport: vi.fn(() => new Subject()),
      startImport: vi.fn(() => new Subject()),
      startImportValidation: vi.fn(() => new Subject()),
      importValidationStatus: vi.fn(() => new Subject()),
    };
    tenantsApi = {
      listDropdown: vi.fn(() => of({ items: [], pagination: pagination(0) })),
    };
    dialog = {
      open: vi.fn(() => ({
        afterClosed: () => of(true),
      })),
    };

    await TestBed.configureTestingModule({
      imports: [TenantBranchListComponent],
      providers: [
        provideRouter([{ path: 'tenant-branches', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantBranchesApiService, useValue: branchesApi },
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

    TestBed.inject(SessionStore).setAdmin(adminWithPermissions(BRANCH_PERMISSIONS));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders loading while the first page is in flight', () => {
    branchesApi.list.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenantBranches.list.loading');
  });

  it('renders an empty state with create affordance when no branches exist', () => {
    branchesApi.list.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenantBranches.list.empty.title');
    expect(query('[data-testid="create-branch"]')).not.toBeNull();
  });

  it('reuses the full list in fixed-tenant mode without tenant filter/column or bulk controls', () => {
    branchesApi.listByTenant.mockReturnValueOnce(of(page([branchListItem(4)])));
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.componentRef.setInput('scopedTenantId', 7);
    fixture.detectChanges();

    expect(branchesApi.listByTenant).toHaveBeenCalledWith(7, expect.any(Object));
    expect(branchesApi.list).not.toHaveBeenCalled();
    expect(fixture.componentInstance.columns().map((column) => column.key)).toEqual([
      'id',
      'identity',
      'address',
      'status',
      'actions',
    ]);
    expect(fixture.componentInstance.filterDefinitions()).toEqual([]);
    expect(query('app-export-button')).toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).toBeNull();
    expect(query('[data-testid="create-branch"]')).not.toBeNull();
  });

  it('renders a distinct filtered-empty state with clear filters', () => {
    queryParamMap$.next(convertToParamMap({ search: 'missing', tenantId: '7' }));
    branchesApi.list.mockReturnValueOnce(of(page([], { total: 0 })));

    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenantBranches.list.filteredEmpty.title');
    expect(text()).toContain('tenantBranches.list.filteredEmpty.action');
    expect(text()).not.toContain('tenantBranches.list.empty.title');
  });

  it('renders error with retry and refetches when retry is clicked', () => {
    branchesApi.list
      .mockReturnValueOnce(throwError(() => ({ statusCode: 500, message: 'errors.server' })))
      .mockReturnValueOnce(of(page([branchListItem(4)])));

    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenantBranches.list.error.title');
    buttonContaining('actions.retry')?.click();
    fixture.detectChanges();

    expect(branchesApi.list).toHaveBeenCalledTimes(2);
  });

  it('derives search and tenantId from the URL and resets page on filter change', () => {
    queryParamMap$.next(
      convertToParamMap({
        search: 'downtown',
        tenantId: '7',
        page: '4',
        per_page: '25',
      }),
    );
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    expect(branchesApi.list).toHaveBeenCalledWith({
      search: 'downtown',
      tenantId: 7,
      page: 4,
      per_page: 25,
    });

    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture.componentInstance.applyFilters({ search: 'uptown', tenantId: 9 });

    expect(navigate).toHaveBeenCalledWith([], {
      relativeTo: TestBed.inject(ActivatedRoute),
      queryParams: {
        search: 'uptown',
        tenantId: 9,
        page: 1,
      },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  });

  it('never marks a column sortable and never sends sort params', () => {
    branchesApi.list.mockReturnValueOnce(of(page([branchListItem(4)])));
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    // A-001: the branch index has no sort parameter. MatSort still renders a
    // header wrapper, so assert every column is the *disabled* variant.
    const headers = Array.from(
      fixture.nativeElement.querySelectorAll('th.mat-sort-header'),
    ) as HTMLElement[];
    expect(headers.length).toBeGreaterThan(0);
    expect(headers.every((th) => th.classList.contains('mat-sort-header-disabled'))).toBe(true);

    const firstCall = branchesApi.list.mock.calls[0]?.[0] as Record<string, unknown> | undefined;
    expect(firstCall?.['sort']).toBeUndefined();
  });

  it('renders no phone, email or timestamp column (B-001)', () => {
    branchesApi.list.mockReturnValueOnce(of(page([branchListItem(4)])));
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    const columnKeys = fixture.componentInstance.columns().map((column) => column.key);
    expect(columnKeys).not.toContain('email');
    expect(columnKeys).not.toContain('phone');
    expect(columnKeys).not.toContain('created_at');
    expect(columnKeys).not.toContain('updated_at');
    expect(text()).not.toContain('tenantBranches.list.columns.email');
    expect(text()).not.toContain('tenantBranches.list.columns.phone');
  });

  it('renders no created-by, updated-by or date-range control (B-004)', () => {
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    const filterKeys = fixture.componentInstance.filterDefinitions().map((filter) => filter.key);
    expect(filterKeys).not.toContain('createdBetween');
    expect(filterKeys).not.toContain('createdBy');
    expect(filterKeys).not.toContain('updatedBy');
    expect(text()).not.toContain('createdBetween');
    expect(text()).not.toContain('createdBy');
    expect(text()).not.toContain('updatedBy');

    const firstCall = branchesApi.list.mock.calls[0]?.[0] as Record<string, unknown> | undefined;
    expect(firstCall?.['createdBetween']).toBeUndefined();
    expect(firstCall?.['createdBy']).toBeUndefined();
    expect(firstCall?.['updatedBy']).toBeUndefined();
  });

  it('shows the search hint noting that search also matches phone, email and address', () => {
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenantBranches.filters.searchHint');
  });

  it('renders every row with its owning tenant via the embedded tenant relation (FR-012)', () => {
    branchesApi.list.mockReturnValueOnce(
      of(
        page([
          branchListItem(4, {
            tenant: { ...owningTenant(7, 'Acme Storefront'), image_url: '/store-logo.png' },
          }),
          branchListItem(5, { tenant: owningTenant(9, 'Beta Retail') }),
        ]),
      ),
    );

    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    const tableText = textWithoutResponsiveCards();
    expect(tableText).toContain('Acme Storefront');
    expect(tableText).toContain('Beta Retail');
    expect(fixture.componentInstance.columns().map((column) => column.key)).toEqual([
      'id',
      'image',
      'identity',
      'owningTenant',
      'address',
      'status',
      'actions',
    ]);
    expect(query('.mat-column-image button[aria-haspopup="dialog"] img')?.getAttribute('src')).toBe(
      '/store-logo.png',
    );
    expect(query('.mat-column-owningTenant img')).toBeNull();
    expect(countOccurrences(tableText, 'Downtown 4')).toBe(1);
    expect(countOccurrences(tableText, 'Downtown 5')).toBe(1);
  });

  it('recovers an out-of-range page by navigating back to the last page', () => {
    queryParamMap$.next(convertToParamMap({ page: '99' }));
    branchesApi.list.mockReturnValueOnce(
      of(page([branchListItem(4)], { total: 30, current_page: 99, last_page: 3 })),
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(TenantBranchListComponent);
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
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions([BRANCHES_SHOW_PERMISSION]));
    branchesApi.list.mockReturnValueOnce(of(page([branchListItem(4)])));

    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();
    openRowMenu(4);

    expect(query('[data-testid="create-branch"]')).toBeNull();
    expect(queryOverlay('[data-testid="edit-branch-4"]')).toBeNull();
    expect(queryOverlay('[data-testid="delete-branch-4"]')).toBeNull();
    expect(query('[data-testid="export-start"]')).toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).toBeNull();
    expect(queryOverlay('[data-testid="branch-detail-4"]')).not.toBeNull();
  });

  it('gates create, edit, delete, export and import by their own permissions', () => {
    branchesApi.list.mockReturnValue(of(page([branchListItem(4)])));

    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([BRANCHES_SHOW_PERMISSION, BRANCHES_CREATE_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();
    expect(query('[data-testid="create-branch"]')).not.toBeNull();
    expect(query('[data-testid="export-start"]')).toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).toBeNull();

    fixture.destroy();
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([BRANCHES_SHOW_PERMISSION, BRANCHES_UPDATE_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();
    openRowMenu(4);
    expect(queryOverlay('[data-testid="edit-branch-4"]')).not.toBeNull();
    expect(queryOverlay('[data-testid="delete-branch-4"]')).toBeNull();

    fixture.destroy();
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([BRANCHES_SHOW_PERMISSION, BRANCHES_DESTROY_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();
    openRowMenu(4);
    expect(queryOverlay('[data-testid="delete-branch-4"]')).not.toBeNull();
    expect(queryOverlay('[data-testid="edit-branch-4"]')).toBeNull();

    fixture.destroy();
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([
        BRANCHES_SHOW_PERMISSION,
        BRANCHES_EXPORT_PERMISSION,
        BRANCHES_IMPORT_PERMISSION,
      ]),
    );
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();
    expect(query('[data-testid="export-start"]')).not.toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).not.toBeNull();
  });

  it('dispatches delete only after confirm names the branch', () => {
    branchesApi.list.mockReturnValue(of(page([branchListItem(4)])));
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    openRowMenu(4);
    queryOverlay('[data-testid="delete-branch-4"]')?.dispatchEvent(new MouseEvent('click'));

    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'tenantBranches.delete.title',
          body: 'tenantBranches.delete.prompt',
          bodyParams: { name: 'Downtown 4' },
          confirmLabel: 'tenantBranches.actions.delete',
        }),
      }),
    );
    expect(branchesApi.destroy).toHaveBeenCalledWith(4);
    expect(branchesApi.list).toHaveBeenCalledTimes(2);
  });

  it('sends no delete request when confirmation is dismissed', () => {
    branchesApi.list.mockReturnValue(of(page([branchListItem(4)])));
    dialog.open.mockReturnValueOnce({ afterClosed: () => of(false) });
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    openRowMenu(4);
    queryOverlay('[data-testid="delete-branch-4"]')?.dispatchEvent(new MouseEvent('click'));

    expect(branchesApi.destroy).not.toHaveBeenCalled();
    expect(branchesApi.list).toHaveBeenCalledTimes(1);
  });

  it('starts the export with the current list filters so the file matches the screen', () => {
    vi.useFakeTimers();
    queryParamMap$.next(convertToParamMap({ search: 'downtown', tenantId: '7', page: '2' }));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([BRANCHES_SHOW_PERMISSION, BRANCHES_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    (query('[data-testid="export-start"]') as HTMLButtonElement).click();

    expect(branchesApi.startExport).toHaveBeenCalledTimes(1);
    expect(branchesApi.startExport).toHaveBeenCalledWith({
      search: 'downtown',
      tenantId: 7,
      page: 2,
    });
  });

  it('walks the export phases to ready and offers the download', () => {
    vi.useFakeTimers();
    branchesApi.startExport.mockReturnValue(
      of({ job_id: 'job-1', status: 'QUEUED', estimated_count: 12 }),
    );
    branchesApi.exportStatus = vi
      .fn(() => of(exportStatus('COMPLETED')))
      .mockReturnValueOnce(of(exportStatus('QUEUED')))
      .mockReturnValueOnce(of(exportStatus('PROCESSING')));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([BRANCHES_SHOW_PERMISSION, BRANCHES_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    (query('[data-testid="export-start"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(text()).toContain('export.phase.polling');

    vi.advanceTimersByTime(3_000);
    vi.advanceTimersByTime(3_000);
    fixture.detectChanges();

    expect(query('[data-testid="export-download"]')).not.toBeNull();
  });

  it('offers retry with no download link when the export failed', () => {
    vi.useFakeTimers();
    branchesApi.startExport.mockReturnValue(
      of({ job_id: 'job-1', status: 'QUEUED', estimated_count: 12 }),
    );
    branchesApi.exportStatus.mockReturnValue(of(exportStatus('FAILED')));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([BRANCHES_SHOW_PERMISSION, BRANCHES_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    (query('[data-testid="export-start"]') as HTMLButtonElement).click();
    vi.advanceTimersByTime(0);
    fixture.detectChanges();

    expect(query('[data-testid="export-download"]')).toBeNull();
    expect(query('[data-testid="export-retry"]')).not.toBeNull();
  });

  it('offers re-run with no download link when the export expired', () => {
    vi.useFakeTimers();
    branchesApi.startExport.mockReturnValue(
      of({ job_id: 'job-1', status: 'QUEUED', estimated_count: 12 }),
    );
    branchesApi.exportStatus.mockReturnValue(of(exportStatus('EXPIRED')));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([BRANCHES_SHOW_PERMISSION, BRANCHES_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    (query('[data-testid="export-start"]') as HTMLButtonElement).click();
    vi.advanceTimersByTime(0);
    fixture.detectChanges();

    expect(query('[data-testid="export-download"]')).toBeNull();
    expect(query('[data-testid="export-retry"]')).not.toBeNull();
  });

  it('offers a manual re-check when the poll budget is exhausted', () => {
    vi.useFakeTimers();
    branchesApi.startExport.mockReturnValue(
      of({ job_id: 'job-1', status: 'QUEUED', estimated_count: 12 }),
    );
    branchesApi.exportStatus.mockReturnValue(of(exportStatus('PROCESSING')));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([BRANCHES_SHOW_PERMISSION, BRANCHES_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    (query('[data-testid="export-start"]') as HTMLButtonElement).click();
    vi.advanceTimersByTime(40 * 3_000);
    fixture.detectChanges();

    expect(query('[data-testid="export-recheck"]')).not.toBeNull();
  });

  it('stops polling when the component is destroyed', () => {
    vi.useFakeTimers();
    branchesApi.startExport.mockReturnValue(
      of({ job_id: 'job-1', status: 'QUEUED', estimated_count: 12 }),
    );
    branchesApi.exportStatus.mockReturnValue(of(exportStatus('PROCESSING')));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([BRANCHES_SHOW_PERMISSION, BRANCHES_EXPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    (query('[data-testid="export-start"]') as HTMLButtonElement).click();
    vi.advanceTimersByTime(3_000);
    const pollsSoFar = branchesApi.exportStatus.mock.calls.length;
    expect(pollsSoFar).toBeGreaterThan(0);

    fixture.destroy();
    vi.advanceTimersByTime(30 * 3_000);

    expect(branchesApi.exportStatus.mock.calls.length).toBe(pollsSoFar);
  });

  it('opens the import dialog with branch copy for a permitted actor', () => {
    branchesApi.list.mockReturnValue(of(page([branchListItem(4)])));
    TestBed.inject(SessionStore).setAdmin(
      adminWithPermissions([BRANCHES_SHOW_PERMISSION, BRANCHES_IMPORT_PERMISSION]),
    );
    fixture = TestBed.createComponent(TenantBranchListComponent);
    fixture.detectChanges();

    (query('[data-testid="open-import-dialog"]') as HTMLButtonElement).click();

    expect(dialog.open).toHaveBeenCalledTimes(1);
    expect(dialog.open).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({
        data: expect.objectContaining({
          titleKey: 'tenantBranches.import.title',
          overrideLabelKey: 'tenantBranches.import.overrideLabel',
          api: expect.any(Object),
        }),
      }),
    );
  });

  it('routes denied direct branch mutations to forbidden without ending the session', () => {
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    session.setAdmin(adminWithPermissions([BRANCHES_SHOW_PERMISSION]));
    const createRoute = tenantBranchesRoutes.find((candidate) => candidate.path === 'new');
    if (!createRoute) {
      throw new Error('Missing tenant-branches route: new');
    }

    const result = TestBed.runInInjectionContext(() =>
      permissionGuard(createRoute, [], {} as never),
    );

    expect(result instanceof UrlTree).toBe(true);
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/forbidden');
    expect(session.isAuthenticated()).toBe(true);
  });

  function openRowMenu(id: number): void {
    (query(`[data-testid="branch-row-menu-${id}"]`) as HTMLButtonElement | null)?.click();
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

const BRANCHES_SHOW_PERMISSION = 'tenant-branches.show' satisfies PermissionKey;
const BRANCHES_CREATE_PERMISSION = 'tenant-branches.create' satisfies PermissionKey;
const BRANCHES_UPDATE_PERMISSION = 'tenant-branches.update' satisfies PermissionKey;
const BRANCHES_DESTROY_PERMISSION = 'tenant-branches.destroy' satisfies PermissionKey;
const BRANCHES_EXPORT_PERMISSION = 'tenant-branches.export' satisfies PermissionKey;
const BRANCHES_IMPORT_PERMISSION = 'tenant-branches.import' satisfies PermissionKey;
const BRANCH_PERMISSIONS = [
  BRANCHES_SHOW_PERMISSION,
  BRANCHES_CREATE_PERMISSION,
  BRANCHES_UPDATE_PERMISSION,
  BRANCHES_DESTROY_PERMISSION,
  BRANCHES_EXPORT_PERMISSION,
  BRANCHES_IMPORT_PERMISSION,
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

function owningTenant(id: number, name: string) {
  return {
    id,
    name,
    slug: name.toLowerCase().replace(/\s+/g, '-'),
    email: null,
    phone: null,
    image_url: null,
  };
}

function branchListItem(
  id: number,
  overrides: Partial<TenantBranchListItem> = {},
): TenantBranchListItem {
  return {
    id,
    tenant_id: 7,
    name: `Downtown ${id}`,
    slug: `downtown-${id}`,
    address: {
      id: 100 + id,
      tenant_id: 7,
      branch_id: id,
      address: `${id} Main St`,
      translations: {
        en: { address: `${id} Main St` },
        ar: { address: `${id} Main St` },
      },
      latitude: '30.0444',
      longitude: '31.2357',
      type: null,
      type_label: null,
      phone: null,
      city_id: null,
      state_id: null,
      country_id: null,
      postal_code: null,
      created_at: '2026-08-01T09:12:44+00:00',
      updated_at: '2026-08-01T09:12:44+00:00',
    },
    tenant: owningTenant(7, 'Acme Storefront'),
    translations: {
      en: { name: `Downtown ${id}`, slug: `downtown-${id}` },
      ar: { name: 'وسط المدينة', slug: 'وسط-المدينة' },
    },
    created_by: null,
    updated_by: null,
    ...overrides,
  };
}

function branchDetail(id: number): TenantBranch {
  return branchListItem(id);
}

function pagination(total: number, overrides: Partial<Pagination> = {}): Pagination {
  return {
    total,
    per_page: 10,
    current_page: 1,
    last_page: 1,
    from: total > 0 ? 1 : null,
    to: total > 0 ? total : null,
    ...overrides,
  };
}

function page(items: readonly TenantBranchListItem[], overrides: Partial<Pagination> = {}) {
  return {
    items,
    pagination: pagination(items.length, overrides),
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
