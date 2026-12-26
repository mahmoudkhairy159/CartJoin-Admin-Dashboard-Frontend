import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { Pagination } from '@core/models/paginated.model';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { Product } from '@domain/models/product.model';
import { BrandsApiService } from '@features/brands/services/brands-api.service';
import { CategoriesApiService } from '@features/categories/services/categories-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ProductsApiService } from '../../services/products-api.service';
import { ProductListComponent } from './product-list.component';

describe('ProductListComponent', () => {
  let fixture: ComponentFixture<ProductListComponent>;
  let query$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let productsApi: {
    listRecords: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let grants: Set<string>;
  let dialog: { open: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    query$ = new BehaviorSubject(convertToParamMap({}));
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    productsApi = {
      listRecords: vi.fn(() => of(page([]))),
      destroy: vi.fn(() => of(undefined)),
    };
    grants = new Set([
      'catalog.products.show',
      'catalog.products.create',
      'catalog.products.update',
      'catalog.products.destroy',
    ]);

    const dropdown = () => of(page([]));

    await TestBed.configureTestingModule({
      imports: [ProductListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ProductsApiService, useValue: productsApi },
        { provide: MatDialog, useValue: dialog },
        { provide: TenantsApiService, useValue: { listDropdown: dropdown } },
        { provide: BrandsApiService, useValue: { dropdown } },
        { provide: CategoriesApiService, useValue: { dropdown } },
        { provide: SessionStore, useValue: { admin: () => ({ role: { permission_type: 1 } }) } },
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

  it('renders the owning-tenant column from the row itself', () => {
    productsApi.listRecords.mockReturnValueOnce(of(page([row(1, 7), row(2, 8)])));
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();

    const keys = fixture.componentInstance.columns().map((column) => column.key);
    expect(keys).toEqual([
      'id',
      'image',
      'name',
      'sku',
      'tenant_name',
      'brand',
      'type',
      'status',
      'created_at',
      'actions',
    ]);

    const tenantColumn = fixture.componentInstance.columns().find((c) => c.key === 'tenant_name')!;
    expect(tenantColumn.cell!(row(1, 7))).toBe('Acme Store (ACME)');
    expect(tenantColumn.cell!(row(2, 8))).toBe('#8'); // no tenant object → fallback
  });

  it('refreshes localized product rows without resetting the current page or tenant filter', () => {
    const i18n = TestBed.inject(I18nService);
    i18n.use('en');
    query$.next(convertToParamMap({ tenantId: '7', page: '2' }));
    productsApi.listRecords.mockImplementation(() =>
      of(page([{ ...row(10, 7), name: i18n.language() === 'ar' ? 'كرسي' : 'Chair' }])),
    );
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-name')?.textContent,
    ).toContain('Chair');
    i18n.use('ar');
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('td.mat-column-name')?.textContent,
    ).toContain('كرسي');
    expect(productsApi.listRecords).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 2, tenantId: 7 }),
    );
    i18n.use('en');
  });

  it('renders the product preview button separately from the product detail link', () => {
    productsApi.listRecords.mockReturnValueOnce(
      of(page([{ ...row(10, 7), image_url: 'https://assets.example/chair.webp' }, row(11, 7)])),
    );
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const [imageCell, emptyImageCell] = host.querySelectorAll('td.mat-column-image');
    const preview = imageCell!.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!;
    expect(host.querySelector('td.mat-column-name a')?.getAttribute('href')).toBe('/products/10');
    expect(imageCell!.previousElementSibling?.classList.contains('mat-column-id')).toBe(true);
    expect(emptyImageCell!.querySelector('[role="img"]')).not.toBeNull();
    expect(emptyImageCell!.querySelector('button')).toBeNull();
    preview.click();
    expect(dialog.open).toHaveBeenCalledOnce();
  });

  it('exposes the seven scalar filters', () => {
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
      'tenantId',
      'brandId',
      'categoryId',
      'status',
      'type',
      'isFeatured',
    ]);
  });

  it('shows the all-tenants badge only when unfiltered', () => {
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.isAllTenants()).toBe(true);

    query$.next(convertToParamMap({ tenantId: '7' }));
    expect(fixture.componentInstance.isAllTenants()).toBe(false);
  });

  it('refreshes brand and category chips only when navigation changes their tenant scope', async () => {
    const brand = vi
      .spyOn(TestBed.inject(BrandsApiService), 'dropdown')
      .mockReturnValueOnce(of(page([{ id: 3, name: 'Old brand', image_url: null }])))
      .mockReturnValue(of(page([{ id: 3, name: 'Current brand', image_url: null }])));
    const category = vi
      .spyOn(TestBed.inject(CategoriesApiService), 'dropdown')
      .mockReturnValueOnce(of(page([{ id: 4, name: 'Old category', image_url: null }])))
      .mockReturnValue(of(page([])));
    const filters = { tenantId: '7', brandId: '3', categoryId: '4' };
    query$.next(convertToParamMap(filters));
    fixture = TestBed.createComponent(ProductListComponent);
    await fixture.whenStable();
    expect(text()).toContain('Old brand');
    expect(text()).toContain('Old category');

    query$.next(convertToParamMap({ ...filters, page: '2' }));
    await fixture.whenStable();
    expect(brand).toHaveBeenCalledOnce();
    expect(category).toHaveBeenCalledOnce();

    query$.next(convertToParamMap({ ...filters, tenantId: '8' }));
    await fixture.whenStable();
    expect(brand).toHaveBeenLastCalledWith(expect.objectContaining({ tenantId: 8 }));
    expect(category).toHaveBeenLastCalledWith(expect.objectContaining({ tenantId: 8 }));
    expect(text()).toContain('Current brand');
    expect(text()).toContain('#4');
    expect(text()).not.toContain('Old brand');
    expect(text()).not.toContain('Old category');
  });

  it('round-trips the working filters through the URL and resets the page', () => {
    query$.next(convertToParamMap({ tenantId: '7', status: '2', type: '1', page: '4' }));
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();

    expect(productsApi.listRecords).toHaveBeenLastCalledWith(
      expect.objectContaining({ tenantId: 7, status: 2, type: 1, page: 4 }),
    );

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.applyFilters({ tenantId: 8, status: 1 });
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: expect.objectContaining({ page: 1, tenantId: 8, status: 1 }),
      }),
    );
  });

  it('renders loading, error, empty, filtered-empty and ready states', () => {
    productsApi.listRecords.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    expect(text()).toContain('products.list.loading');
    fixture.destroy();

    productsApi.listRecords.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    expect(text()).toContain('products.list.error.title');
    fixture.destroy();

    productsApi.listRecords.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    expect(text()).toContain('products.list.empty.title');
    fixture.destroy();

    query$.next(convertToParamMap({ search: 'missing' }));
    productsApi.listRecords.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
    expect(text()).toContain('products.list.filteredEmpty.title');
  });

  it('deletes behind the confirm dialog and reloads', () => {
    productsApi.listRecords.mockReturnValue(of(page([row(1, 7)])));
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();

    fixture.componentInstance.confirmDelete(fixture.componentInstance.page()!.items[0]!);
    expect(dialog.open).toHaveBeenCalled();
    expect(productsApi.destroy).toHaveBeenCalledWith(1);
    expect(productsApi.listRecords).toHaveBeenCalledTimes(2);
  });

  it('navigates to create carrying the tenant filter', () => {
    query$.next(convertToParamMap({ tenantId: '7' }));
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.create();
    expect(navigate).toHaveBeenCalledWith(['/products/new'], { queryParams: { tenantId: 7 } });
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function row(id: number, tenantId: number): Product {
  return {
    id,
    tenant_id: tenantId,
    vendor_id: null,
    brand_id: 3,
    type: 1,
    status: 1,
    sku: `SKU-${id}`,
    slug: `product-${id}`,
    image_url: null,
    is_featured: false,
    published_at: null,
    created_at: '2026-08-01T10:00:00+00:00',
    updated_at: '2026-08-01T10:00:00+00:00',
    name: `Product ${id}`,
    tenant: tenantId === 7 ? { id: 7, name: 'Acme Store', code: 'ACME' } : undefined,
    brand: { id: 3, name: 'Acme' },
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
