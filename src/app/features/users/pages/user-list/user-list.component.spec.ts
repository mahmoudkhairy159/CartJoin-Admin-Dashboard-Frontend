import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { Pagination } from '@core/models/paginated.model';
import { PermissionService } from '@core/authorization/permission.service';
import { User } from '@domain/models/user.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { UsersApiService } from '../../services/users-api.service';
import { UserListComponent } from './user-list.component';

describe('UserListComponent', () => {
  let fixture: ComponentFixture<UserListComponent>;
  let query$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let usersApi: {
    list: ReturnType<typeof vi.fn>;
    toggleActive: ReturnType<typeof vi.fn>;
    restoreAccount: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let grants: Set<string>;
  let dialog: { open: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    query$ = new BehaviorSubject(convertToParamMap({}));
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    usersApi = {
      list: vi.fn(() => of(page([]))),
      toggleActive: vi.fn(() => of(undefined)),
      restoreAccount: vi.fn(() => of(undefined)),
      destroy: vi.fn(() => of(undefined)),
    };
    grants = new Set([
      'users.show',
      'users.create',
      'users.update',
      'users.destroy',
      'users.export',
      'users.import',
    ]);
    await TestBed.configureTestingModule({
      imports: [UserListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: UsersApiService, useValue: usersApi },
        { provide: MatDialog, useValue: dialog },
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

  it('renders the tenant column and a thin projection without detail-only fields', () => {
    usersApi.list.mockReturnValueOnce(of(page([user(1, 7), user(2, 8)])));
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    expect(text()).toContain('Acme');
    expect(text()).toContain('Globex');
    expect(fixture.componentInstance.columns().map((column) => column.key)).toEqual([
      'id',
      'image',
      'identity',
      'email',
      'phone',
      'tenant',
      'is_active',
      'blocked',
      'created_at',
      'actions',
    ]);
    expect(fixture.componentInstance.sortableColumns).toEqual(['id', 'created_at', 'updated_at']);
    expect(
      fixture.componentInstance.sortDefinition().options.map((option) => option.value),
    ).toEqual(['id', 'created_at', 'updated_at']);
  });

  it('exposes only the three reachable filters — no isActive control exists', () => {
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.filters().map((filter) => filter.key)).toEqual([
      'tenantId',
      'blocked',
      'verified',
    ]);
  });

  it('round-trips the working filters through the URL and resets the page', () => {
    query$.next(convertToParamMap({ tenantId: '7', blocked: '1', page: '3' }));
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    expect(usersApi.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 7, blocked: 1, page: 3 }),
    );
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.applyFilters({
      search: 'jane',
      tenantId: 8,
      blocked: 0,
      verified: 1,
    });
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: {
          search: 'jane',
          page: 1,
          tenantId: 8,
          userGroupId: null,
          customerTenantId: null,
          blocked: 0,
          verified: 1,
        },
      }),
    );
  });

  it('renders loading, error, empty, filtered-empty and ready states', () => {
    usersApi.list.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    expect(text()).toContain('users.list.loading');
    fixture.destroy();

    usersApi.list.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    expect(text()).toContain('users.list.error.title');
    fixture.destroy();

    usersApi.list.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    expect(text()).toContain('users.list.empty.title');
    fixture.destroy();

    query$.next(convertToParamMap({ search: 'missing' }));
    usersApi.list.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    expect(text()).toContain('users.list.filteredEmpty.title');
    fixture.destroy();

    query$.next(convertToParamMap({}));
    usersApi.list.mockReturnValueOnce(of(page([user(1, 7)])));
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    expect(text()).toContain('Jane 1');
  });

  it('carries the export and import controls, each behind its own grant', () => {
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-export-button')).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="open-import-dialog"]'),
    ).not.toBeNull();

    fixture.destroy();
    grants = new Set(['users.show', 'users.create']);
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-export-button')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="open-import-dialog"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="create-user"]')).not.toBeNull();
  });

  it('seeds the create route with the active tenant filter', () => {
    query$.next(convertToParamMap({ tenantId: '7' }));
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.goToCreate();
    expect(navigate).toHaveBeenCalledWith(['/users/new'], { queryParams: { tenantId: 7 } });
  });

  it('hides every mutation for view-only access and reveals controls only for their own grants', () => {
    grants = new Set(['users.show']);
    usersApi.list.mockReturnValueOnce(of(page([user(1, 7)])));
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    (
      fixture.nativeElement.querySelector('[data-testid="user-row-menu-1"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="create-user"]')).toBeNull();
    expect(document.querySelector('[data-testid="edit-user-1"]')).toBeNull();
    expect(document.querySelector('[data-testid="delete-user-1"]')).toBeNull();
    expect(document.querySelector('[data-testid="toggle-user-active-1"]')).toBeNull();
    expect(document.querySelector('[data-testid="user-detail-1"]')).not.toBeNull();
  });

  it('offers the toggle action on every row and restore only for self-deleted rows', () => {
    const selfDeleted = {
      ...user(2, 7),
      is_active: 0 as const,
      deleted_by_user_at: '2026-08-20T00:00:00Z',
    };
    usersApi.list.mockReturnValueOnce(of(page([user(1, 7), selfDeleted])));
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('[data-testid="user-row-menu-1"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(document.querySelector('[data-testid="toggle-user-active-1"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="restore-user-1"]')).toBeNull();

    document.querySelectorAll('.cdk-overlay-container').forEach((node) => node.replaceChildren());
    (
      fixture.nativeElement.querySelector('[data-testid="user-row-menu-2"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(document.querySelector('[data-testid="restore-user-2"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="toggle-user-active-2"]')).not.toBeNull();
  });

  it('reloads the list after a confirmed toggle-active and opens the import dialog through MatDialog', () => {
    usersApi.list.mockReturnValueOnce(of(page([user(1, 7)])));
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    fixture.componentInstance.confirmToggleActive(user(1, 7));
    expect(usersApi.toggleActive).toHaveBeenCalledWith(1);
    expect(usersApi.list).toHaveBeenCalledTimes(2);

    fixture.componentInstance.openImportDialog();
    expect(dialog.open).toHaveBeenCalled();
  });

  it('names the import dialog after users and hands it the users file rules', () => {
    fixture = TestBed.createComponent(UserListComponent);
    fixture.detectChanges();
    const { importDialogData } = fixture.componentInstance;

    expect(importDialogData.titleKey).toBe('users.import.title');
    expect(importDialogData.overrideLabelKey).toBe('users.import.overrideLabel');
    expect(importDialogData.fileValidator?.(sizedFile('users.pdf', 1024))).toBe('invalidExtension');
    expect(importDialogData.fileValidator?.(sizedFile('users.xlsx', 1024))).toBeNull();
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function user(id: number, tenantId: number): User {
  return {
    id,
    name: `Jane ${id}`,
    username: `jane_${id}`,
    phone: '+201234567890',
    email: `jane${id}@example.com`,
    is_active: 1,
    blocked: 0,
    tenant_id: tenantId,
    deleted_by_user_at: null,
    login_attempts: 0,
    last_failed_login_at: null,
    verified_at: null,
    image_url: null,
    preferable_language: 'en',
    dark_mode: 0,
    registered_from: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-08-01T00:00:00Z',
    last_login_at: null,
    tenant: {
      id: tenantId,
      name: tenantId === 7 ? 'Acme' : 'Globex',
      email: null,
      image_url: null,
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

function sizedFile(name: string, bytes: number): File {
  const file = new File(['x'], name);
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
}

function tenantPage() {
  return page([
    { id: 7, name: 'Acme' },
    { id: 8, name: 'Globex' },
  ]);
}
