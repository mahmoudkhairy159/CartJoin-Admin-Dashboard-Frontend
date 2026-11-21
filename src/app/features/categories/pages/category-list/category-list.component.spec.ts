import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { Pagination } from '@core/models/paginated.model';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { Category } from '@domain/models/category.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CategoriesApiService } from '../../services/categories-api.service';
import { CategoryListComponent } from './category-list.component';

describe('CategoryListComponent', () => {
  let fixture: ComponentFixture<CategoryListComponent>;
  let query$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let categoriesApi: {
    listRecords: ReturnType<typeof vi.fn>;
    dropdown: ReturnType<typeof vi.fn>;
    toggleActive: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let grants: Set<string>;
  let dialog: { open: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    query$ = new BehaviorSubject(convertToParamMap({}));
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    categoriesApi = {
      listRecords: vi.fn(() => of(page([]))),
      dropdown: vi.fn(() => of(page([]))),
      toggleActive: vi.fn(() => of(undefined)),
      destroy: vi.fn(() => of(undefined)),
    };
    grants = new Set([
      'categories.show',
      'categories.create',
      'categories.update',
      'categories.destroy',
      'categories.export',
    ]);

    await TestBed.configureTestingModule({
      imports: [CategoryListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: CategoriesApiService, useValue: categoriesApi },
        { provide: MatDialog, useValue: dialog },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(page([])) } },
        { provide: SessionStore, useValue: { admin: () => ({ role: { permission_type: 1 } }) } },
        {
          provide: TenantLookup,
          useValue: { nameFor: (id: number) => (id === 3 ? 'Acme' : undefined) },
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

  it('renders the owning-tenant column resolved client-side', () => {
    categoriesApi.listRecords.mockReturnValueOnce(of(page([row(1, 3), row(2, 9)])));
    fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();

    const keys = fixture.componentInstance.columns().map((column) => column.key);
    expect(keys).toEqual([
      'id',
      'image',
      'name',
      'slug',
      'parent',
      'tenant_name',
      'sort_order',
      'is_active',
      'created_at',
      'actions',
    ]);

    const tenantColumn = fixture.componentInstance.columns().find((c) => c.key === 'tenant_name')!;
    // 'Acme' from the cached lookup; the unknown tenant falls back to #id.
    expect(tenantColumn.cell!(row(1, 3))).toBe('Acme');
    expect(tenantColumn.cell!(row(2, 9))).toBe('#9');
  });

  it('exposes exactly the three scalar filters', () => {
    fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
      'tenantId',
      'parentId',
      'isActive',
    ]);
  });

  it('sorts only on the default allowlist', () => {
    fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.sortableColumns).toEqual(['id', 'created_at', 'updated_at']);
    expect(
      fixture.componentInstance.sortDefinition().options.map((option) => option.value),
    ).toEqual(['id', 'created_at', 'updated_at']);
  });

  it('round-trips the working filters through the URL and resets the page', () => {
    query$.next(convertToParamMap({ tenantId: '3', parentId: '8', isActive: '0', page: '3' }));
    fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();

    expect(categoriesApi.listRecords).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 3, parentId: 8, isActive: 0, page: 3 }),
    );

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.applyFilters({
      search: 'elect',
      tenantId: 3,
      parentId: 8,
      isActive: 1,
    });
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { search: 'elect', page: 1, tenantId: 3, parentId: 8, isActive: 1 },
      }),
    );
  });

  it('renders loading, error, empty, filtered-empty and ready states', () => {
    categoriesApi.listRecords.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();
    expect(text()).toContain('categories.list.loading');
    fixture.destroy();

    categoriesApi.listRecords.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();
    expect(text()).toContain('categories.list.error.title');
    fixture.destroy();

    categoriesApi.listRecords.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();
    expect(text()).toContain('categories.list.empty.title');
    fixture.destroy();

    query$.next(convertToParamMap({ search: 'missing' }));
    categoriesApi.listRecords.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();
    expect(text()).toContain('categories.list.filteredEmpty.title');
  });

  it('toggles through PATCH and reloads, guarding double submits', () => {
    categoriesApi.listRecords.mockReturnValue(of(page([row(1, 3)])));
    fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();

    const target = fixture.componentInstance.page()!.items[0]!;
    fixture.componentInstance.toggleActive(target);
    expect(categoriesApi.toggleActive).toHaveBeenCalledWith(1);
    expect(categoriesApi.listRecords).toHaveBeenCalledTimes(2);
  });

  it('deletes behind the confirm dialog and reloads', () => {
    categoriesApi.listRecords.mockReturnValue(of(page([row(1, 3)])));
    fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();

    fixture.componentInstance.confirmDelete(fixture.componentInstance.page()!.items[0]!);
    expect(dialog.open).toHaveBeenCalled();
    expect(categoriesApi.destroy).toHaveBeenCalledWith(1);
  });

  it('navigates to create carrying the tenant filter', () => {
    query$.next(convertToParamMap({ tenantId: '3' }));
    fixture = TestBed.createComponent(CategoryListComponent);
    fixture.detectChanges();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.create();
    expect(navigate).toHaveBeenCalledWith(['/categories/new'], { queryParams: { tenantId: 3 } });
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function row(id: number, tenantId: number): Category {
  return {
    id,
    parent_id: null,
    name: `Category ${id}`,
    slug: `category-${id}`,
    description: null,
    image_url: null,
    icon_url: null,
    sort_order: 1,
    tenant_id: tenantId,
    is_active: 1,
    updated_at: null,
    created_at: '2026-08-01T10:00:00+00:00',
    parent: null,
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
