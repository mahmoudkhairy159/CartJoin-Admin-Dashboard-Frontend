import { signal } from '@angular/core';
import { I18nService } from '@core/i18n/i18n.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { Pagination } from '@core/models/paginated.model';
import { VendorListItem } from '@domain/models/vendor.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { VendorsApiService } from '../../services/vendors-api.service';
import { VendorListComponent } from './vendor-list.component';

const ALL_GRANTS = [
  'vendors.show',
  'vendors.create',
  'vendors.update',
  'vendors.destroy',
  'vendors.export',
  'vendors.import',
] as const satisfies readonly PermissionKey[];

describe('VendorListComponent', () => {
  let fixture: ComponentFixture<VendorListComponent>;
  let vendorsApi: {
    list: ReturnType<typeof vi.fn>;
    sellerApplications: ReturnType<typeof vi.fn>;
    reviewSeller: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    toggleActive: ReturnType<typeof vi.fn>;
    startExport: ReturnType<typeof vi.fn>;
    exportStatus: ReturnType<typeof vi.fn>;
    downloadExport: ReturnType<typeof vi.fn>;
    startImport: ReturnType<typeof vi.fn>;
    startImportValidation: ReturnType<typeof vi.fn>;
    importValidationStatus: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    vendorsApi = {
      list: vi.fn(() => of(page([]))),
      sellerApplications: vi.fn(() => of({ records: [], last_page: 1 })),
      reviewSeller: vi.fn(() => of(undefined)),
      destroy: vi.fn(() => of(undefined)),
      toggleActive: vi.fn(() => of(undefined)),
      startExport: vi.fn(() => new Subject()),
      exportStatus: vi.fn(() => new Subject()),
      downloadExport: vi.fn(() => new Subject()),
      startImport: vi.fn(() => new Subject()),
      startImportValidation: vi.fn(() => new Subject()),
      importValidationStatus: vi.fn(() => new Subject()),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };

    await TestBed.configureTestingModule({
      imports: [VendorListComponent],
      providers: [
        provideRouter([{ path: 'vendors', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: VendorsApiService, useValue: vendorsApi },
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

    signInWith(ALL_GRANTS);
  });

  it('recovers the seller queue, switches language and refreshes vendors on approval', () => {
    const language = signal<'en' | 'ar'>('en');
    vi.spyOn(TestBed.inject(I18nService), 'language').mockImplementation(() => language());
    vendorsApi.sellerApplications
      .mockReturnValueOnce(throwError(() => new Error('Retry')))
      .mockReturnValueOnce(
        of({ records: [{ reference: 'abc', name_ar: 'بائع', name_en: 'Seller A' }], last_page: 1 }),
      );
    create();
    const component = fixture.componentInstance;
    component.loadSellerApplications();
    expect(component.sellerStatus()).toBe('Retry');
    component.loadSellerApplications();
    fixture.detectChanges();
    expect(component.sellerStatus()).toBe('');
    expect(text()).toContain('Seller A');
    language.set('ar');
    fixture.detectChanges();
    expect(text()).toContain('بائع');
    const result = new Subject<void>();
    vendorsApi.reviewSeller.mockReturnValueOnce(result);
    const before = vendorsApi.list.mock.calls.length;
    component.reviewSeller('abc', true);
    component.reviewSeller('abc', true);
    expect(vendorsApi.reviewSeller).toHaveBeenCalledTimes(1);
    result.next();
    result.complete();
    fixture.detectChanges();
    expect(component.sellerApplications()).toEqual([]);
    expect(vendorsApi.list.mock.calls.length).toBe(before + 1);
    expect(component.sellerBusy()).toBe(false);
  });

  it('translates offline errors again when the catalogue changes', () => {
    const language = signal(0);
    const i18n = TestBed.inject(I18nService);
    vi.spyOn(i18n, 'catalogueVersion').mockImplementation(() => language());
    vi.spyOn(i18n, 'instant').mockImplementation((key) =>
      key === 'errors.offline' ? (language() ? 'دون اتصال' : 'Offline') : key,
    );
    vendorsApi.sellerApplications.mockReturnValueOnce(
      throwError(() => new Error('errors.offline')),
    );
    create();
    fixture.componentInstance.loadSellerApplications();
    fixture.detectChanges();
    expect(text()).toContain('Offline');
    language.set(1);
    fixture.detectChanges();
    expect(text()).toContain('دون اتصال');
    expect(text()).not.toContain('errors.offline');
  });

  it('stops pending seller reads when the vendor screen is destroyed', () => {
    const result = new Subject();
    vendorsApi.sellerApplications.mockReturnValueOnce(result);
    create();
    fixture.componentInstance.loadSellerApplications();
    expect(result.observed).toBe(true);
    fixture.destroy();
    expect(result.observed).toBe(false);
  });

  it('renders loading, error, empty, filtered-empty and ready states', () => {
    vendorsApi.list.mockReturnValueOnce(new Subject());
    create();
    expect(text()).toContain('vendors.list.loading');
    fixture.destroy();

    vendorsApi.list.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    create();
    expect(text()).toContain('vendors.list.error.title');
    fixture.destroy();

    vendorsApi.list.mockReturnValueOnce(of(page([])));
    create();
    expect(text()).toContain('vendors.list.empty.title');
    fixture.destroy();

    queryParamMap$.next(convertToParamMap({ search: 'missing' }));
    vendorsApi.list.mockReturnValueOnce(of(page([])));
    create();
    expect(text()).toContain('vendors.list.filteredEmpty.title');
    fixture.destroy();

    queryParamMap$.next(convertToParamMap({}));
    vendorsApi.list.mockReturnValueOnce(of(page([vendor(1)])));
    create();
    expect(text()).toContain('Acme 1');
  });

  it('sends only the two filters the index whitelists, never a sort or a tenant scope', () => {
    queryParamMap$.next(
      convertToParamMap({ search: 'acme', isActive: '1', page: '2', sortBy: 'name' }),
    );
    create();

    const query = vendorsApi.list.mock.calls.at(-1)?.[0];
    expect(query).toEqual(expect.objectContaining({ search: 'acme', isActive: 1, page: 2 }));
    expect(query).not.toHaveProperty('tenantId');
    expect(query.sort).toBeUndefined();
  });

  it('round-trips the active filter through the URL and resets to page one', () => {
    queryParamMap$.next(convertToParamMap({ page: '3' }));
    create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.applyFilters({ search: 'acme', isActive: 0 });

    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { search: 'acme', page: 1, isActive: 0 } }),
    );
  });

  it('offers no sortable column, because the index has no sort parameter', () => {
    create();
    expect(fixture.componentInstance.sortableColumns).toEqual([]);
  });

  it('renders no updated_at column, which the list query never selects', () => {
    vendorsApi.list.mockReturnValueOnce(of(page([vendor(1)])));
    create();

    const keys = fixture.componentInstance.columns().map((column) => column.key);
    expect(keys).not.toContain('updated_at');
    expect(keys).toEqual([
      'id',
      'image',
      'identity',
      'email',
      'phone',
      'is_active',
      'created_at',
      'actions',
    ]);
  });

  it('gates every toolbar control on its own grant', () => {
    vendorsApi.list.mockReturnValueOnce(of(page([vendor(1)])));
    create();
    expect(query('[data-testid="create-vendor"]')).not.toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).not.toBeNull();
    expect(query('app-export-button')).not.toBeNull();

    fixture.destroy();
    signInWith(['vendors.show']);
    vendorsApi.list.mockReturnValueOnce(of(page([vendor(1)])));
    create();
    expect(query('[data-testid="create-vendor"]')).toBeNull();
    expect(query('[data-testid="open-import-dialog"]')).toBeNull();
    expect(query('app-export-button')).toBeNull();
  });

  it('hides every row mutation for view-only access but keeps the detail link', () => {
    signInWith(['vendors.show']);
    vendorsApi.list.mockReturnValueOnce(of(page([vendor(1)])));
    create();
    openRowMenu(1);

    expect(overlay('[data-testid="vendor-detail-1"]')).not.toBeNull();
    expect(overlay('[data-testid="edit-vendor-1"]')).toBeNull();
    expect(overlay('[data-testid="delete-vendor-1"]')).toBeNull();
    expect(query('[data-testid="toggle-vendor-active-1"]')).toBeNull();
  });

  it('confirms the active toggle and refetches rather than flipping the switch optimistically', () => {
    vendorsApi.list.mockReturnValueOnce(of(page([vendor(1)])));
    create();
    const listCallsBefore = vendorsApi.list.mock.calls.length;

    fixture.componentInstance.confirmToggleActive(vendor(1), {
      preventDefault: vi.fn(),
    } as unknown as MouseEvent);

    expect(dialog.open).toHaveBeenCalledOnce();
    expect(vendorsApi.toggleActive).toHaveBeenCalledWith(1);
    expect(vendorsApi.list.mock.calls.length).toBeGreaterThan(listCallsBefore);
  });

  it('reloads the page after a delete so a removed row cannot linger', () => {
    vendorsApi.list.mockReturnValueOnce(of(page([vendor(1)])));
    create();
    const listCallsBefore = vendorsApi.list.mock.calls.length;

    fixture.componentInstance.confirmDelete(vendor(1));

    expect(vendorsApi.destroy).toHaveBeenCalledWith(1);
    expect(vendorsApi.list.mock.calls.length).toBeGreaterThan(listCallsBefore);
  });

  it('opens the import dialog with the vendor spreadsheet validator wired in', () => {
    create();
    fixture.componentInstance.openImportDialog();

    expect(dialog.open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({
          titleKey: 'vendors.import.title',
          fileValidator: expect.any(Function),
        }),
      }),
    );
  });

  function create(): void {
    fixture = TestBed.createComponent(VendorListComponent);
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
    (query(`[data-testid="vendor-row-menu-${id}"]`) as HTMLButtonElement).click();
    fixture.detectChanges();
  }
});

function vendor(id: number, overrides: Partial<VendorListItem> = {}): VendorListItem {
  return {
    id,
    name: `Acme ${id}`,
    slug: `acme-${id}`,
    email: `ops@acme${id}.com`,
    phone: '+201234567890',
    logo_url: null,
    website: 'https://acme.example',
    is_active: 1,
    created_at: '2026-08-01T09:12:44+00:00',
    ...overrides,
  };
}

function page(items: readonly VendorListItem[], overrides: Partial<Pagination> = {}) {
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
