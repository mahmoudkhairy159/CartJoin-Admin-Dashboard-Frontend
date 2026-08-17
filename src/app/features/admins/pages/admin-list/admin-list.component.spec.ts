import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { SessionStore } from '@core/auth/session.store';
import { Pagination } from '@core/models/paginated.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator, AdministratorListItem } from '@domain/models/admin.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { Role } from '@domain/models/role.model';
import { RolesApiService } from '@features/roles/services/roles-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { AdminsApiService } from '../../services/admins-api.service';
import { AdminListComponent } from './admin-list.component';

describe('AdminListComponent', () => {
  let fixture: ComponentFixture<AdminListComponent>;
  let adminsApi: {
    list: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let rolesApi: {
    listDropdown: ReturnType<typeof vi.fn>;
  };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    adminsApi = {
      list: vi.fn(() => of(page([]))),
      destroy: vi.fn(() => of(undefined)),
    };
    rolesApi = {
      listDropdown: vi.fn(() => of(roleOptions())),
    };

    await TestBed.configureTestingModule({
      imports: [AdminListComponent],
      providers: [
        provideRouter([{ path: 'admins', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: AdminsApiService, useValue: adminsApi },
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

  it('gates create, edit, and delete controls by generated permissions', () => {
    TestBed.inject(SessionStore).setAdmin(adminWithPermissions(['admins.show']));
    adminsApi.list.mockReturnValueOnce(of(page([adminListItem(7)])));

    fixture = TestBed.createComponent(AdminListComponent);
    fixture.detectChanges();

    expect(query('[data-testid="create-admin"]')).toBeNull();
    expect(query('[data-testid="edit-admin-7"]')).toBeNull();
    expect(query('[data-testid="delete-admin-7"]')).toBeNull();
    expect(query('[data-testid="admin-detail-7"]')).not.toBeNull();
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

  function query(selector: string): Element | null {
    return fixture.nativeElement.querySelector(selector) as Element | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  function textWithoutResponsiveCards(): string {
    const clone = (fixture.nativeElement as HTMLElement).cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.data-table-cards').forEach((element) => element.remove());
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

const ADMIN_PERMISSIONS = [
  'admins.show',
  'admins.create',
  'admins.update',
  'admins.destroy',
] as const satisfies readonly PermissionKey[];

function role(id = 3): Role {
  return {
    id,
    name: `Role ${id}`,
    description: null,
    permission_type: RolePermissionType.CUSTOM,
    permissions: ['admins.show'],
    admins_count: 1,
  };
}

function adminListItem(id: number): AdministratorListItem {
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
