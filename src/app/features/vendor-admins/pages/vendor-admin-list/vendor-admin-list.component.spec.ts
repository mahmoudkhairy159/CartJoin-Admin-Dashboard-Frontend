import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, firstValueFrom, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { Pagination } from '@core/models/paginated.model';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorAdminListItem } from '@domain/models/vendor-admin.model';
import { VendorRoleListItem } from '@domain/models/vendor-role.model';
import { VendorRolesApiService } from '@features/vendor-roles/services/vendor-roles-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { VendorAdminListComponent } from './vendor-admin-list.component';

const ALL_GRANTS = [
  'vendor-admins.show',
  'vendor-admins.create',
  'vendor-admins.update',
  'vendor-admins.destroy',
] as const satisfies readonly PermissionKey[];

describe('VendorAdminListComponent', () => {
  let fixture: ComponentFixture<VendorAdminListComponent>;
  let query$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let adminsApi: {
    list: ReturnType<typeof vi.fn>;
    listByVendor: ReturnType<typeof vi.fn>;
    toggleActive: ReturnType<typeof vi.fn>;
    restoreAccount: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let rolesApi: { listAll: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    query$ = new BehaviorSubject(convertToParamMap({}));
    adminsApi = {
      list: vi.fn(() => of(page([]))),
      listByVendor: vi.fn(() => of(page([]))),
      toggleActive: vi.fn(() => of(undefined)),
      restoreAccount: vi.fn(() => of(undefined)),
      destroy: vi.fn(() => of(undefined)),
    };
    rolesApi = { listAll: vi.fn(() => of(rolePage(roleCollection()))) };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };

    await TestBed.configureTestingModule({
      imports: [VendorAdminListComponent],
      providers: [
        provideRouter([{ path: 'vendor-admins', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: VendorAdminsApiService, useValue: adminsApi },
        { provide: VendorRolesApiService, useValue: rolesApi },
        { provide: MatDialog, useValue: dialog },
        { provide: VendorsApiService, useValue: { listDropdown: () => of(undefined) } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: query$.asObservable(),
            get snapshot() {
              return { queryParamMap: query$.value };
            },
          },
        },
      ],
    }).compileComponents();

    signInWith(ALL_GRANTS);
  });

  it('renders loading, error, empty, filtered-empty and ready states', () => {
    adminsApi.list.mockReturnValueOnce(new Subject());
    create();
    expect(text()).toContain('vendorAdmins.list.loading');
    fixture.destroy();

    adminsApi.list.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    create();
    expect(text()).toContain('vendorAdmins.list.error.title');
    fixture.destroy();

    adminsApi.list.mockReturnValueOnce(of(page([])));
    create();
    expect(text()).toContain('vendorAdmins.list.empty.title');
    fixture.destroy();

    query$.next(convertToParamMap({ search: 'missing' }));
    adminsApi.list.mockReturnValueOnce(of(page([])));
    create();
    expect(text()).toContain('vendorAdmins.list.filteredEmpty.title');
    fixture.destroy();

    query$.next(convertToParamMap({}));
    adminsApi.list.mockReturnValueOnce(of(page([admin(1)])));
    create();
    expect(text()).toContain('Admin 1');
  });

  it('renders no timestamp column, which indexSelected() never returns', () => {
    adminsApi.list.mockReturnValueOnce(of(page([admin(1)])));
    create();

    const keys = fixture.componentInstance.columns().map((column) => column.key);
    expect(keys).not.toEqual(expect.arrayContaining(['created_at', 'updated_at']));
    expect(fixture.componentInstance.sortableColumns).toEqual([]);
  });

  it('shows the owning-vendor column on the cross-vendor list', () => {
    adminsApi.list.mockReturnValueOnce(of(page([admin(1, 7), admin(2, 8)])));
    create();

    expect(fixture.componentInstance.columns().map((column) => column.key)).toContain('vendor');
    expect(text()).toContain('Acme');
    expect(text()).toContain('Globex');
  });

  it('labels the role column by localized name', () => {
    adminsApi.list.mockReturnValueOnce(of(page([admin(1)])));
    create();

    expect(text()).toContain('Operations Staff');
    expect(text()).not.toContain('undefined');
  });

  it('round-trips every supported filter through the URL and resets the page', () => {
    query$.next(convertToParamMap({ vendorId: '7', roleId: '2', page: '3' }));
    create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.applyFilters({
      search: 'sam',
      vendorId: 7,
      roleId: 2,
      isActive: 1,
      isOwner: 0,
    });

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { search: 'sam', page: 1, vendorId: 7, roleId: 2, isActive: 1, isOwner: 0 },
      }),
    );
  });

  it('drops the stale role filter when the vendor filter changes', () => {
    query$.next(convertToParamMap({ vendorId: '7', roleId: '2' }));
    create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.applyFilters({ vendorId: 8, roleId: 2 });

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: expect.objectContaining({ roleId: null }) }),
    );
  });

  it('offers the role filter only once a vendor narrows the list', () => {
    create();
    expect(fixture.componentInstance.filters().map((filter) => filter.key)).not.toContain('roleId');
    fixture.destroy();

    query$.next(convertToParamMap({ vendorId: '7' }));
    create();
    expect(fixture.componentInstance.filters().map((filter) => filter.key)).toContain('roleId');
  });

  it('reads a page of vendor-scoped role options', async () => {
    query$.next(convertToParamMap({ vendorId: '7' }));
    create();

    const options = await firstValueFrom(fixture.componentInstance.roleSource({ per_page: 100 }));

    expect(rolesApi.listAll).toHaveBeenCalledWith(7, { per_page: 100 });
    expect(options?.items).toHaveLength(2);
  });

  it('returns no role option at all when no vendor is chosen', async () => {
    create();

    const options = await firstValueFrom(fixture.componentInstance.roleSource({ per_page: 100 }));

    expect(options?.items).toHaveLength(0);
    expect(rolesApi.listAll).not.toHaveBeenCalled();
  });

  describe('scoped to one vendor', () => {
    it('uses the literal /vendor/{id} route and drops the vendor column and filter', () => {
      adminsApi.listByVendor.mockReturnValueOnce(of(page([admin(1, 7)])));
      createScoped(7);

      expect(adminsApi.listByVendor).toHaveBeenCalledWith(7, expect.any(Object));
      expect(adminsApi.list).not.toHaveBeenCalled();
      expect(fixture.componentInstance.columns().map((column) => column.key)).not.toContain(
        'vendor',
      );
      expect(fixture.componentInstance.filters().map((filter) => filter.key)).not.toContain(
        'vendorId',
      );
    });

    it('keeps the role filter, which is still meaningful inside one vendor', () => {
      createScoped(7);
      expect(fixture.componentInstance.filters().map((filter) => filter.key)).toContain('roleId');
    });

    it('carries the vendor into create so the new admin lands in the right place', () => {
      createScoped(7);
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      fixture.componentInstance.goToCreate();

      expect(navigate).toHaveBeenCalledWith(['/vendor-admins/new'], {
        queryParams: { vendorId: 7, lockVendor: 1 },
      });
    });
  });

  it('hides every mutation for view-only access but keeps the detail link', () => {
    signInWith(['vendor-admins.show']);
    adminsApi.list.mockReturnValueOnce(of(page([admin(1)])));
    create();
    openRowMenu(1);

    expect(overlay('[data-testid="vendor-admin-detail-1"]')).not.toBeNull();
    expect(overlay('[data-testid="edit-vendor-admin-1"]')).toBeNull();
    expect(overlay('[data-testid="delete-vendor-admin-1"]')).toBeNull();
    expect(overlay('[data-testid="deactivate-vendor-admin-1"]')).toBeNull();
    expect(query('[data-testid="create-vendor-admin"]')).toBeNull();
  });

  it('offers deactivate for an active admin and activate for an inactive one, never both', () => {
    adminsApi.list.mockReturnValueOnce(
      of(page([admin(1), { ...admin(2), is_active: 0 as const }])),
    );
    create();

    openRowMenu(1);
    expect(overlay('[data-testid="deactivate-vendor-admin-1"]')).not.toBeNull();
    expect(overlay('[data-testid="activate-vendor-admin-1"]')).toBeNull();

    openRowMenu(2);
    expect(overlay('[data-testid="activate-vendor-admin-2"]')).not.toBeNull();
    expect(overlay('[data-testid="deactivate-vendor-admin-2"]')).toBeNull();
  });

  it('refetches after a lifecycle action rather than flipping local state', () => {
    adminsApi.list.mockReturnValueOnce(of(page([admin(1)])));
    create();
    const before = adminsApi.list.mock.calls.length;

    fixture.componentInstance.confirmDeactivate(admin(1));

    expect(adminsApi.toggleActive).toHaveBeenCalledWith(1);
    expect(adminsApi.list.mock.calls.length).toBeGreaterThan(before);
  });

  it('refetches after a delete so a removed row cannot linger', () => {
    adminsApi.list.mockReturnValueOnce(of(page([admin(1)])));
    create();
    const before = adminsApi.list.mock.calls.length;

    fixture.componentInstance.confirmDelete(admin(1));

    expect(adminsApi.destroy).toHaveBeenCalledWith(1);
    expect(adminsApi.list.mock.calls.length).toBeGreaterThan(before);
  });

  it('exposes no export or import control, because neither has a retrievable job', () => {
    adminsApi.list.mockReturnValueOnce(of(page([admin(1)])));
    create();

    expect(query('app-export-button')).toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).toBeNull();
  });

  function create(): void {
    fixture = TestBed.createComponent(VendorAdminListComponent);
    fixture.detectChanges();
  }

  function createScoped(vendorId: number): void {
    fixture = TestBed.createComponent(VendorAdminListComponent);
    fixture.componentRef.setInput('scopedVendorId', vendorId);
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function query(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  function overlay(selector: string): Element | null {
    return document.querySelector(selector);
  }

  function openRowMenu(id: number): void {
    document.querySelectorAll('.cdk-overlay-container').forEach((node) => node.replaceChildren());
    (query(`[data-testid="vendor-admin-row-menu-${id}"]`) as HTMLButtonElement).click();
    fixture.detectChanges();
  }
});

function admin(id: number, vendorId = 7): VendorAdminListItem {
  return {
    id,
    vendor_id: vendorId,
    role_id: 2,
    name: `Admin ${id}`,
    email: `a${id}@example.com`,
    is_active: 1,
    is_owner: 0,
    role: {
      id: 2,
      vendor_id: vendorId,
      name: 'Operations Staff',
      description: null,
      permission_type: VendorRolePermissionType.CUSTOM,
    },
    vendor: {
      id: vendorId,
      name: vendorId === 7 ? 'Acme' : 'Globex',
      slug: vendorId === 7 ? 'acme' : 'globex',
      logo_url: null,
    },
  };
}

function roleCollection(): VendorRoleListItem[] {
  return [
    {
      id: 2,
      vendor_id: 7,
      name: 'Operations Staff',
      description: null,
      permission_type: VendorRolePermissionType.CUSTOM,
    },
    {
      id: 3,
      vendor_id: 7,
      name: 'Owner',
      description: null,
      permission_type: VendorRolePermissionType.ALL,
    },
  ];
}

function page<T>(items: readonly T[], overrides: Partial<Pagination> = {}) {
  return {
    items: [...items],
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
