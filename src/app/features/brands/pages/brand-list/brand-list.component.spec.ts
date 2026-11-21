import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { Pagination } from '@core/models/paginated.model';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { Brand } from '@domain/models/brand.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { BrandsApiService } from '../../services/brands-api.service';
import { BrandListComponent } from './brand-list.component';

describe('BrandListComponent', () => {
  let fixture: ComponentFixture<BrandListComponent>;
  let query$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let brandsApi: {
    listRecords: ReturnType<typeof vi.fn>;
    toggleActive: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let grants: Set<string>;
  let dialog: { open: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    query$ = new BehaviorSubject(convertToParamMap({}));
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    brandsApi = {
      listRecords: vi.fn(() => of(page([]))),
      toggleActive: vi.fn(() => of(undefined)),
      destroy: vi.fn(() => of(undefined)),
    };
    grants = new Set([
      'brands.show',
      'brands.create',
      'brands.update',
      'brands.destroy',
      'brands.export',
    ]);

    await TestBed.configureTestingModule({
      imports: [BrandListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: BrandsApiService, useValue: brandsApi },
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
    brandsApi.listRecords.mockReturnValueOnce(of(page([row(1, 3), row(2, 9)])));
    fixture = TestBed.createComponent(BrandListComponent);
    fixture.detectChanges();

    const keys = fixture.componentInstance.columns().map((column) => column.key);
    expect(keys).toEqual([
      'id',
      'image',
      'name',
      'slug',
      'tenant_name',
      'website_url',
      'sort_order',
      'is_active',
      'created_at',
      'actions',
    ]);

    const tenantColumn = fixture.componentInstance.columns().find((c) => c.key === 'tenant_name')!;
    expect(tenantColumn.cell!(row(1, 3))).toBe('Acme');
    expect(tenantColumn.cell!(row(2, 9))).toBe('#9');
  });

  it('exposes exactly the three scalar filters', () => {
    fixture = TestBed.createComponent(BrandListComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
      'tenantId',
      'isActive',
      'websiteUrl',
    ]);
  });

  it('sorts only on the default allowlist', () => {
    fixture = TestBed.createComponent(BrandListComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.sortableColumns).toEqual(['id', 'created_at', 'updated_at']);
    expect(
      fixture.componentInstance.sortDefinition().options.map((option) => option.value),
    ).toEqual(['id', 'created_at', 'updated_at']);
  });

  it('round-trips the working filters through the URL and resets the page', () => {
    query$.next(convertToParamMap({ tenantId: '3', isActive: '1', websiteUrl: 'nike', page: '3' }));
    fixture = TestBed.createComponent(BrandListComponent);
    fixture.detectChanges();

    expect(brandsApi.listRecords).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 3, isActive: 1, websiteUrl: 'nike', page: 3 }),
    );

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.applyFilters({ tenantId: 3, isActive: 0, websiteUrl: 'adi' });
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { search: null, page: 1, tenantId: 3, isActive: 0, websiteUrl: 'adi' },
      }),
    );
  });

  it('renders loading, error, empty, filtered-empty and ready states', () => {
    brandsApi.listRecords.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(BrandListComponent);
    fixture.detectChanges();
    expect(text()).toContain('brands.list.loading');
    fixture.destroy();

    brandsApi.listRecords.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    fixture = TestBed.createComponent(BrandListComponent);
    fixture.detectChanges();
    expect(text()).toContain('brands.list.error.title');
    fixture.destroy();

    brandsApi.listRecords.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(BrandListComponent);
    fixture.detectChanges();
    expect(text()).toContain('brands.list.empty.title');
    fixture.destroy();

    query$.next(convertToParamMap({ search: 'missing' }));
    brandsApi.listRecords.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(BrandListComponent);
    fixture.detectChanges();
    expect(text()).toContain('brands.list.filteredEmpty.title');
  });

  it('toggles through PATCH and reloads', () => {
    brandsApi.listRecords.mockReturnValue(of(page([row(1, 3)])));
    fixture = TestBed.createComponent(BrandListComponent);
    fixture.detectChanges();

    fixture.componentInstance.toggleActive(fixture.componentInstance.page()!.items[0]!);
    expect(brandsApi.toggleActive).toHaveBeenCalledWith(1);
    expect(brandsApi.listRecords).toHaveBeenCalledTimes(2);
  });

  it('deletes behind the confirm dialog and reloads', () => {
    brandsApi.listRecords.mockReturnValue(of(page([row(1, 3)])));
    fixture = TestBed.createComponent(BrandListComponent);
    fixture.detectChanges();

    fixture.componentInstance.confirmDelete(fixture.componentInstance.page()!.items[0]!);
    expect(dialog.open).toHaveBeenCalled();
    expect(brandsApi.destroy).toHaveBeenCalledWith(1);
  });

  it('navigates to create carrying the tenant filter', () => {
    query$.next(convertToParamMap({ tenantId: '3' }));
    fixture = TestBed.createComponent(BrandListComponent);
    fixture.detectChanges();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.create();
    expect(navigate).toHaveBeenCalledWith(['/brands/new'], { queryParams: { tenantId: 3 } });
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function row(id: number, tenantId: number): Brand {
  return {
    id,
    name: `Brand ${id}`,
    slug: `brand-${id}`,
    description: null,
    image_url: null,
    website_url: 'https://example.com',
    sort_order: 1,
    tenant_id: tenantId,
    is_active: 1,
    updated_at: null,
    created_at: '2026-08-01T10:00:00+00:00',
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
