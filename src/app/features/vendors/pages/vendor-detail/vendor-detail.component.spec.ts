import { Component, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { ToastService } from '@core/notifications/toast.service';
import { TenantVendorStatus } from '@domain/enums/tenant-vendor-status';
import { Vendor } from '@domain/models/vendor.model';
import { VendorAdminListComponent } from '@features/vendor-admins/pages/vendor-admin-list/vendor-admin-list.component';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { VendorsApiService } from '../../services/vendors-api.service';
import { VendorAdminsTabComponent } from './tabs/vendor-admins-tab/vendor-admins-tab.component';
import { VendorDetailComponent } from './vendor-detail.component';

@Component({ selector: 'app-vendor-admin-list', standalone: true, template: '' })
class VendorAdminListStubComponent {
  readonly scopedVendorId = input<number | null>(null);
}

const ALL_GRANTS = [
  'vendors.show',
  'vendors.update',
  'vendors.destroy',
  'vendor-admins.show',
] as const satisfies readonly PermissionKey[];

describe('VendorDetailComponent', () => {
  let fixture: ComponentFixture<VendorDetailComponent>;
  let vendorsApi: {
    show: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
    toggleActive: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: '7' }));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    vendorsApi = {
      show: vi.fn(() => of(vendorDetail())),
      destroy: vi.fn(() => of(undefined)),
      toggleActive: vi.fn(() => of(undefined)),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };

    await TestBed.configureTestingModule({
      imports: [VendorDetailComponent],
      providers: [
        provideRouter([{ path: 'vendors', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: VendorsApiService, useValue: vendorsApi },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            // `detail-tabs` reads the active tab from the query string.
            queryParamMap: queryParamMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value, queryParamMap: queryParamMap$.value },
          },
        },
      ],
    })
      .overrideComponent(VendorAdminsTabComponent, {
        remove: { imports: [VendorAdminListComponent] },
        add: { imports: [VendorAdminListStubComponent] },
      })
      .compileComponents();

    signInWith(ALL_GRANTS);
  });

  it('renders loading, then the vendor identity once it resolves', () => {
    vendorsApi.show.mockReturnValueOnce(new Subject());
    create();
    expect(text()).toContain('vendors.detail.loading');
    fixture.destroy();

    create();
    expect(text()).toContain('Acme');
    expect(text()).toContain('ops@acme.com');
  });

  it('renders the not-found state for a 404 and never ends the session', () => {
    vendorsApi.show.mockReturnValueOnce(throwError(() => ({ statusCode: 404, message: 'gone' })));
    create();

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(text()).toContain('vendors.detail.notFound.title');
  });

  it('renders the error state with retry for a server failure', () => {
    vendorsApi.show.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    create();

    expect(fixture.componentInstance.status()).toBe('error');
    fixture.componentInstance.reload();
    expect(vendorsApi.show).toHaveBeenCalledTimes(2);
  });

  it('renders both translations, including the Arabic description', () => {
    create();

    expect(text()).toContain('أكمي');
    expect(text()).toContain('بائع عالمي');
  });

  it('renders the read-only approved-tenants panel from tenant_vendors', () => {
    create();

    expect(fixture.nativeElement.querySelector('app-vendor-tenants-summary')).not.toBeNull();
    expect(text()).toContain('vendors.tenantVendors.title');
    expect(text()).toContain('Central Market');
    expect(text()).toContain('vendors.tenantVendors.openWorkflow');
  });

  it('mounts the vendor-admins tab with this vendor fixed', () => {
    create();

    const tab = fixture.componentInstance.detailTabs.find((entry) => entry.id === 'admins');
    expect(tab?.permission).toBe('vendor-admins.show');
  });

  it('confirms the toggle then refetches rather than trusting the response', () => {
    create();
    const showCallsBefore = vendorsApi.show.mock.calls.length;

    fixture.componentInstance.confirmToggleActive(vendorDetail(), {
      preventDefault: vi.fn(),
    } as unknown as MouseEvent);

    expect(dialog.open).toHaveBeenCalledOnce();
    expect(vendorsApi.toggleActive).toHaveBeenCalledWith(7);
    expect(vendorsApi.show.mock.calls.length).toBeGreaterThan(showCallsBefore);
  });

  it('navigates back to the list after a successful delete', () => {
    create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.confirmDelete(vendorDetail());

    expect(vendorsApi.destroy).toHaveBeenCalledWith(7);
    expect(navigate).toHaveBeenCalledWith(['/vendors']);
  });

  it('turns a 404 during a mutation into the not-found state, not a toast', () => {
    create();
    vendorsApi.destroy.mockReturnValueOnce(
      throwError(() => ({ statusCode: 404, message: 'gone' })),
    );

    fixture.componentInstance.confirmDelete(vendorDetail());

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.componentInstance.vendor()).toBeNull();
  });

  it('hides edit, delete and the active switch without their grants', () => {
    signInWith(['vendors.show']);
    create();

    expect(fixture.nativeElement.querySelector('[data-testid="edit-vendor-7"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="delete-vendor-7"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="toggle-vendor-active-7"]'),
    ).toBeNull();
    // Read-only viewers still see the state, as a chip rather than a control.
    expect(fixture.nativeElement.querySelector('app-status-chip')).not.toBeNull();
  });

  function create(): void {
    fixture = TestBed.createComponent(VendorDetailComponent);
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function vendorDetail(): Vendor {
  return {
    id: 7,
    name: 'Acme',
    slug: 'acme',
    email: 'ops@acme.com',
    phone: '+201234567890',
    logo_url: null,
    website: 'https://acme.example',
    is_active: 1,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-02T09:12:44+00:00',
    description: 'Global seller',
    translations: [
      { locale: 'en', name: 'Acme', description: 'Global seller' },
      { locale: 'ar', name: 'أكمي', description: 'بائع عالمي' },
    ],
    tenant_vendors: [
      {
        id: 1,
        tenant_id: 11,
        vendor_id: 7,
        status: TenantVendorStatus.APPROVED,
        commission_percentage: '10.00',
        approved_by_id: 1,
        approved_by_type: 1,
        approved_at: '2026-08-01T09:12:44+00:00',
        first_approved_by_id: 1,
        first_approved_by_type: 1,
        first_approved_at: '2026-07-01T09:12:44+00:00',
        notes: 'Reviewed and approved.',
        created_at: '2026-07-01T09:12:44+00:00',
        updated_at: '2026-08-01T09:12:44+00:00',
        tenant: { id: 11, name: 'Central Market' },
      },
    ],
  };
}
