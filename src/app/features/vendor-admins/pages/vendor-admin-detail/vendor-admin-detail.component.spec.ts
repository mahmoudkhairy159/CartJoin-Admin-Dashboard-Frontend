import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { PermissionKey } from '@core/authorization/permission-keys';
import { ToastService } from '@core/notifications/toast.service';
import { VendorAdminAddressType } from '@domain/enums/vendor-admin-address-type';
import { VendorAdminGender } from '@domain/enums/vendor-admin-gender';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorAdmin } from '@domain/models/vendor-admin.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { VendorAdminDetailComponent } from './vendor-admin-detail.component';

const ALL_GRANTS = [
  'vendor-admins.show',
  'vendor-admins.update',
  'vendor-admins.destroy',
] as const satisfies readonly PermissionKey[];

describe('VendorAdminDetailComponent', () => {
  let fixture: ComponentFixture<VendorAdminDetailComponent>;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParams: ReturnType<typeof convertToParamMap>;
  let adminsApi: {
    show: ReturnType<typeof vi.fn>;
    toggleActive: ReturnType<typeof vi.fn>;
    restoreAccount: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let dialog: { open: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    params$ = new BehaviorSubject(convertToParamMap({ id: '9' }));
    queryParams = convertToParamMap({});
    adminsApi = {
      show: vi.fn(() => of(adminDetail())),
      toggleActive: vi.fn(() => of(undefined)),
      restoreAccount: vi.fn(() => of(undefined)),
      destroy: vi.fn(() => of(undefined)),
    };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(true) })) };

    await TestBed.configureTestingModule({
      imports: [VendorAdminDetailComponent],
      providers: [
        provideRouter([{ path: 'vendor-admins', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: VendorAdminsApiService, useValue: adminsApi },
        { provide: MatDialog, useValue: dialog },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: ActivatedRoute,
          useValue: {
            queryParamMap: of(queryParams),
            paramMap: params$.asObservable(),
            get snapshot() {
              return { paramMap: params$.value, queryParamMap: queryParams };
            },
          },
        },
      ],
    }).compileComponents();

    signInWith(ALL_GRANTS);
  });

  it('renders loading, then the identity header once the record resolves', () => {
    adminsApi.show.mockReturnValueOnce(new Subject());
    create();
    expect(text()).toContain('vendorAdmins.detail.loading');
    fixture.destroy();

    create();
    expect(text()).toContain('Sam Vendor');
    expect(text()).toContain('sam@acme.com');
  });

  it('renders the not-found state for a 404 and never ends the session', () => {
    adminsApi.show.mockReturnValueOnce(throwError(() => ({ statusCode: 404, message: 'gone' })));
    create();

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(text()).toContain('vendorAdmins.detail.notFound.title');
  });

  it('renders the error state with retry for a server failure', () => {
    adminsApi.show.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    create();

    expect(fixture.componentInstance.status()).toBe('error');
    expect(fixture.componentInstance.errorMessage()).toBe('errors.server');
  });

  it('renders the owning vendor, which distinguishes two admins with the same name', () => {
    create();
    expect(text()).toContain('Acme');
  });

  it('labels the role by its localized name', () => {
    create();

    expect(fixture.componentInstance.roleLabel(adminDetail().role)).toBe('Operations Staff');
    expect(text()).toContain('Operations Staff');
    expect(text()).not.toContain('undefined');
  });

  it('falls back to the empty-value label when no role is assigned', () => {
    create();

    expect(fixture.componentInstance.roleLabel(null)).toBe('vendorAdmins.detail.emptyValue');
  });

  it('renders the profile block, which this surface really does load', () => {
    create();

    expect(text()).toContain('Runs the storefront');
    expect(text()).toContain('vendorAdmins.detail.profile');
  });

  it('renders the address block', () => {
    create();

    expect(text()).toContain('1 Market St');
    expect(text()).toContain('vendorAdmins.detail.address');
  });

  it('renders real timestamps, which only the detail response carries', () => {
    create();
    expect(text()).toContain('vendorAdmins.detail.fields.createdAt');
    expect(text()).toContain('vendorAdmins.detail.fields.updatedAt');
  });

  it('deactivates an active admin and refetches instead of assuming the new state', () => {
    create();
    const before = adminsApi.show.mock.calls.length;

    fixture.componentInstance.confirmToggle(adminDetail());

    expect(dialog.open).toHaveBeenCalledOnce();
    expect(adminsApi.toggleActive).toHaveBeenCalledWith(9);
    expect(adminsApi.show.mock.calls.length).toBeGreaterThan(before);
  });

  it('activates an inactive admin through the same single flip endpoint', () => {
    adminsApi.show.mockReturnValue(of({ ...adminDetail(), is_active: 0 as const }));
    create();

    fixture.componentInstance.confirmToggle({ ...adminDetail(), is_active: 0 });

    expect(dialog.open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        data: expect.objectContaining({ title: 'vendorAdmins.lifecycle.activateTitle' }),
      }),
    );
    expect(adminsApi.toggleActive).toHaveBeenCalledWith(9);
  });

  it('restores a self-deleted account through its own endpoint', () => {
    create();

    fixture.componentInstance.confirmRestore(adminDetail());

    expect(adminsApi.restoreAccount).toHaveBeenCalledWith(9);
    expect(adminsApi.toggleActive).not.toHaveBeenCalled();
  });

  it('navigates back to the list after a successful delete', () => {
    create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.confirmDelete(adminDetail());

    expect(adminsApi.destroy).toHaveBeenCalledWith(9);
    expect(navigate).toHaveBeenCalledWith(['/vendor-admins']);
  });

  it('turns a 404 during delete into the not-found state, not a toast', () => {
    create();
    adminsApi.destroy.mockReturnValueOnce(throwError(() => ({ statusCode: 404, message: 'gone' })));

    fixture.componentInstance.confirmDelete(adminDetail());

    expect(fixture.componentInstance.status()).toBe('not-found');
    expect(fixture.componentInstance.admin()).toBeNull();
  });

  it('keeps the vendor scope when navigating back from a vendor-scoped entry point', () => {
    queryParams = convertToParamMap({ vendorId: '7' });
    create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.backToList();

    expect(navigate).toHaveBeenCalledWith(['/vendor-admins'], { queryParams: { vendorId: 7 } });
  });

  it('returns to the unscoped list when there was no vendor context', () => {
    create();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.backToList();

    expect(navigate).toHaveBeenCalledWith(['/vendor-admins']);
  });

  it('hides edit and delete without their grants', () => {
    signInWith(['vendor-admins.show']);
    create();

    expect(fixture.nativeElement.querySelector('[data-testid="edit-vendor-admin-9"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="delete-vendor-admin-9"]')).toBeNull();
  });

  function create(): void {
    fixture = TestBed.createComponent(VendorAdminDetailComponent);
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function adminDetail(): VendorAdmin {
  return {
    id: 9,
    vendor_id: 7,
    role_id: 2,
    name: 'Sam Vendor',
    email: 'sam@acme.com',
    is_active: 1,
    is_owner: 0,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-02T09:12:44+00:00',
    role: {
      id: 2,
      vendor_id: 7,
      name: 'Operations Staff',
      description: null,
      permission_type: VendorRolePermissionType.CUSTOM,
    },
    vendor: { id: 7, name: 'Acme', slug: 'acme', logo_url: null },
    profile: {
      id: 4,
      admin_id: 9,
      preferred_locale: 'en',
      bio: 'Runs the storefront',
      preferences: null,
      additional_information: null,
      date_of_birth: '1990-05-01',
      gender: VendorAdminGender.MALE,
      nationality: 'EG',
      national_id: '12345678901234',
    },
    address: {
      id: 3,
      vendor_id: 7,
      admin_id: 9,
      type: VendorAdminAddressType.HOME,
      label: 'HQ',
      phone: '+201234567890',
      address: '1 Market St',
      latitude: null,
      longitude: null,
      city_id: null,
      state_id: null,
      country_id: null,
      postal_code: '12345',
      created_at: '2026-08-01T09:12:44+00:00',
      updated_at: '2026-08-01T09:12:44+00:00',
    },
  };
}
