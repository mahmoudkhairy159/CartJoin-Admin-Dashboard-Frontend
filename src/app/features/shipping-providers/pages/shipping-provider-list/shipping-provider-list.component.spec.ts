import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { Pagination } from '@core/models/paginated.model';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { ShippingProvider } from '@domain/models/shipping-provider.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ShippingProvidersApiService } from '../../services/shipping-providers-api.service';
import { ShippingProviderListComponent } from './shipping-provider-list.component';

describe('ShippingProviderListComponent', () => {
  let fixture: ComponentFixture<ShippingProviderListComponent>;
  let query$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let api: { listRecords: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> };
  let grants: Set<string>;
  let dialog: { open: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    query$ = new BehaviorSubject(convertToParamMap({}));
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };
    api = {
      listRecords: vi.fn(() => of(page([]))),
      destroy: vi.fn(() => of(undefined)),
    };
    grants = new Set([
      'shipping-providers.show',
      'shipping-providers.create',
      'shipping-providers.update',
      'shipping-providers.destroy',
    ]);

    await TestBed.configureTestingModule({
      imports: [ShippingProviderListComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ShippingProvidersApiService, useValue: api },
        { provide: MatDialog, useValue: dialog },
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

  it('renders the id, code, name, status, capability and audit columns with no tenant column', () => {
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.columns().map((column) => column.key)).toEqual([
      'id',
      'code',
      'name',
      'status',
      'supports_labels',
      'supports_tracking',
      'created_at',
      'actions',
    ]);
  });

  it('exposes exactly supportsLabels, supportsTracking and dateRange — never a status filter', () => {
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.filterDefinitions().map((filter) => filter.key)).toEqual([
      'supportsLabels',
      'supportsTracking',
      'dateRange',
    ]);
  });

  it('sorts only on the default allowlist', () => {
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();
    expect(
      fixture.componentInstance.sortDefinition().options.map((option) => option.value),
    ).toEqual(['id', 'created_at', 'updated_at']);
  });

  it('round-trips the working filters through the URL and resets the page', () => {
    query$.next(convertToParamMap({ supportsLabels: '1', supportsTracking: '0', page: '3' }));
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();

    expect(api.listRecords).toHaveBeenLastCalledWith(
      expect.objectContaining({ supportsLabels: 1, supportsTracking: 0, page: 3 }),
    );

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.applyFilters({ supportsLabels: 0 });
    expect(navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: {
          search: null,
          page: 1,
          supportsLabels: 0,
          supportsTracking: null,
          dateRange: null,
        },
      }),
    );
  });

  it('renders loading, error, empty, filtered-empty and ready states', () => {
    api.listRecords.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();
    expect(text()).toContain('shippingProviders.list.loading');
    fixture.destroy();

    api.listRecords.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();
    expect(text()).toContain('shippingProviders.list.error.title');
    fixture.destroy();

    api.listRecords.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();
    expect(text()).toContain('shippingProviders.list.empty.title');
    fixture.destroy();

    query$.next(convertToParamMap({ search: 'missing' }));
    api.listRecords.mockReturnValueOnce(of(page([])));
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();
    expect(text()).toContain('shippingProviders.list.filteredEmpty.title');
  });

  it('deletes behind the confirm dialog and reloads', () => {
    api.listRecords.mockReturnValue(of(page([row()])));
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();

    fixture.componentInstance.confirmDelete(fixture.componentInstance.page()!.items[0]!);
    expect(dialog.open).toHaveBeenCalled();
    expect(api.destroy).toHaveBeenCalledWith(1);
    expect(api.listRecords).toHaveBeenCalledTimes(2);
  });

  it('links the detail and edit routes for a row', () => {
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.detailLink(row())).toEqual(['/shipping-providers', 1]);
    expect(fixture.componentInstance.editLink(row())).toEqual(['/shipping-providers', 1, 'edit']);
  });

  it('navigates to create', () => {
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.componentInstance.create();
    expect(navigate).toHaveBeenCalledWith(['/shipping-providers/new']);
  });

  it('hides create/edit/delete controls without the matching permission', () => {
    grants = new Set(['shipping-providers.show']);
    api.listRecords.mockReturnValue(of(page([row()])));
    fixture = TestBed.createComponent(ShippingProviderListComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="create-shipping-provider"]')).toBeNull();
    expect(host.querySelector('[data-testid="shipping-provider-edit-1"]')).toBeNull();
    expect(host.querySelector('[data-testid="shipping-provider-delete-1"]')).toBeNull();
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function row(overrides: Partial<ShippingProvider> = {}): ShippingProvider {
  return {
    id: 1,
    code: 'manual',
    name: 'Manual carrier',
    status: 1,
    supports_labels: 0,
    supports_tracking: 0,
    created_at: '2026-08-01T10:00:00+00:00',
    updated_at: '2026-08-01T10:00:00+00:00',
    ...overrides,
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
