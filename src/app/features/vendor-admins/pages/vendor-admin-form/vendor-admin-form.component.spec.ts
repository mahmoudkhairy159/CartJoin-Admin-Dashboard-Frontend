import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, firstValueFrom, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { VendorAdminAddressType } from '@domain/enums/vendor-admin-address-type';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorAdmin } from '@domain/models/vendor-admin.model';
import { VendorRoleListItem } from '@domain/models/vendor-role.model';
import { VendorRolesApiService } from '@features/vendor-roles/services/vendor-roles-api.service';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { provideGeoLookupStub } from '../../../../../testing/reference-data.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { signInWith } from '../../../../../testing/session.stub';
import { VendorAdminsApiService } from '../../services/vendor-admins-api.service';
import { VendorAdminFormComponent } from './vendor-admin-form.component';

describe('VendorAdminFormComponent', () => {
  let fixture: ComponentFixture<VendorAdminFormComponent>;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParams: ReturnType<typeof convertToParamMap>;
  let adminsApi: {
    show: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let rolesApi: { listAll: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    params$ = new BehaviorSubject(convertToParamMap({}));
    queryParams = convertToParamMap({});
    adminsApi = {
      show: vi.fn(() => of(adminDetail())),
      create: vi.fn(() => of(undefined)),
      update: vi.fn(() => of(undefined)),
    };
    rolesApi = { listAll: vi.fn(() => of(rolePage(roleCollection()))) };

    await TestBed.configureTestingModule({
      imports: [VendorAdminFormComponent],
      providers: [
        provideRouter([{ path: 'vendor-admins', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        provideGeoLookupStub(),
        { provide: VendorAdminsApiService, useValue: adminsApi },
        { provide: VendorRolesApiService, useValue: rolesApi },
        {
          provide: VendorsApiService,
          useValue: {
            listDropdown: () => of(undefined),
            show: (id: number) => of({ id, name: 'Test vendor' }),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: params$.asObservable(),
            get snapshot() {
              return { paramMap: params$.value, queryParamMap: queryParams };
            },
          },
        },
      ],
    }).compileComponents();

    signInWith(['vendor-admins.create', 'vendor-admins.update', 'vendor-roles.show']);
  });

  it('withholds the role picker until a vendor is chosen', async () => {
    create();
    expect(fixture.componentInstance.roleAvailability()).toBe('needs-vendor');
    expect(rolesApi.listAll).not.toHaveBeenCalled();

    fixture.componentInstance.form.controls.vendor_id.setValue(7);
    fixture.detectChanges();

    expect(fixture.componentInstance.roleAvailability()).toBe('available');
    expect(rolesApi.listAll).toHaveBeenCalledWith(7, { per_page: 20 });
  });

  it('sends the vendor scope and search on the role request', async () => {
    create();
    fixture.componentInstance.form.controls.vendor_id.setValue(7);
    await firstValueFrom(fixture.componentInstance.roleSource({ search: 'x', per_page: 100 }));

    expect(rolesApi.listAll).toHaveBeenCalledWith(7, { search: 'x', per_page: 100 });
  });

  it('labels role options by localized name', async () => {
    create();
    fixture.componentInstance.form.controls.vendor_id.setValue(7);
    const page = await firstValueFrom(fixture.componentInstance.roleSource({ per_page: 100 }));

    expect(page?.items).toHaveLength(2);
    expect(page?.items.map((option) => option.name)).toEqual(['Operations Staff', 'Owner']);
  });

  it('uses the filtered roles returned by the server', async () => {
    create();
    fixture.componentInstance.form.controls.vendor_id.setValue(7);
    rolesApi.listAll.mockReturnValueOnce(
      of(rolePage(roleCollection().filter((role) => role.name === 'Owner'))),
    );
    const page = await firstValueFrom(
      fixture.componentInstance.roleSource({ search: 'Owner', per_page: 100 }),
    );

    expect(page?.items).toHaveLength(1);
    expect(page?.items[0]?.name).toBe('Owner');
  });

  it('returns no options when the search matches nothing', async () => {
    create();
    fixture.componentInstance.form.controls.vendor_id.setValue(7);
    rolesApi.listAll.mockReturnValueOnce(of(rolePage([])));
    const page = await firstValueFrom(
      fixture.componentInstance.roleSource({ search: 'no-such-role', per_page: 100 }),
    );

    expect(page?.items).toHaveLength(0);
    expect(page?.pagination.total).toBe(0);
  });

  it('clears the chosen role whenever the vendor changes', () => {
    create();
    fixture.componentInstance.form.controls.vendor_id.setValue(7);
    fixture.componentInstance.form.controls.role_id.setValue(2);
    fixture.componentInstance.form.controls.vendor_id.setValue(8);

    expect(fixture.componentInstance.form.controls.role_id.value).toBeNull();
  });

  it('prompts to create a role when the chosen vendor has none', () => {
    rolesApi.listAll.mockReturnValue(of(rolePage([])));
    create();
    fixture.componentInstance.form.controls.vendor_id.setValue(7);
    fixture.detectChanges();

    expect(fixture.componentInstance.roleAvailability()).toBe('empty');
    expect(text()).toContain('vendorAdmins.form.noRoles');
  });

  it('reports roles as unavailable when the picker request fails', () => {
    rolesApi.listAll.mockReturnValue(throwError(() => ({ statusCode: 403, message: 'denied' })));
    create();
    fixture.componentInstance.form.controls.vendor_id.setValue(7);
    fixture.detectChanges();

    expect(fixture.componentInstance.roleAvailability()).toBe('error');
    expect(text()).toContain('vendorAdmins.form.roleUnavailable');
  });

  it('requires a vendor but leaves the role optional, matching the nullable column', () => {
    create();
    fillValid();
    fixture.componentInstance.form.controls.vendor_id.setValue(null);
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.form.controls.vendor_id.hasError('required')).toBe(true);
    expect(adminsApi.create).not.toHaveBeenCalled();

    fillValid();
    fixture.componentInstance.form.controls.role_id.setValue(null);
    fixture.componentInstance.submit();
    expect(adminsApi.create).toHaveBeenCalledOnce();
    expect(adminsApi.create.mock.calls[0]?.[0].role_id).toBeNull();
  });

  it('creates with a JSON payload carrying vendor_id and never a tenant_id or avatar', () => {
    create();
    fillValid();
    fixture.componentInstance.submit();

    const payload = adminsApi.create.mock.calls[0]?.[0];
    expect(payload.vendor_id).toBe(7);
    expect(payload).not.toHaveProperty('tenant_id');
    expect(payload).not.toHaveProperty('image');
    expect(payload).not.toBeInstanceOf(FormData);
  });

  it('omits the profile and address blocks entirely rather than sending empty objects', () => {
    create();
    fillValid();
    fixture.componentInstance.submit();

    const payload = adminsApi.create.mock.calls[0]?.[0];
    expect(payload).not.toHaveProperty('profile');
    expect(payload).not.toHaveProperty('address');
  });

  it('sends the profile block once any profile field is filled', () => {
    create();
    fillValid();
    fixture.componentInstance.form.get('profile.bio')?.setValue('Runs the storefront');
    fixture.componentInstance.submit();

    expect(adminsApi.create.mock.calls[0]?.[0].profile).toEqual(
      expect.objectContaining({ bio: 'Runs the storefront' }),
    );
  });

  it('requires the street line once any other address field is touched', () => {
    create();
    fillValid();
    fixture.componentInstance.form.get('address.postal_code')?.setValue('12345');
    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.get('address.address')?.hasError('required')).toBe(true);
    expect(adminsApi.create).not.toHaveBeenCalled();
  });

  it('prefills and locks the vendor when opened from a vendor detail tab', () => {
    queryParams = convertToParamMap({ vendorId: '7', lockVendor: '1' });
    params$.next(convertToParamMap({}));
    create();

    expect(fixture.componentInstance.form.getRawValue().vendor_id).toBe(7);
    expect(fixture.componentInstance.vendorLocked()).toBe(true);
    expect(fixture.componentInstance.form.controls.vendor_id.disabled).toBe(true);
  });

  it('still submits the locked vendor, which getRawValue keeps despite the disabled control', () => {
    queryParams = convertToParamMap({ vendorId: '7', lockVendor: '1' });
    create();
    fillValid();
    fixture.componentInstance.submit();

    expect(adminsApi.create.mock.calls[0]?.[0].vendor_id).toBe(7);
  });

  describe('edit', () => {
    beforeEach(() => {
      params$.next(convertToParamMap({ id: '9' }));
      create();
    });

    it('leaves the password optional and omits it when left blank', () => {
      fixture.componentInstance.submit();

      const payload = adminsApi.update.mock.calls[0]?.[1];
      expect(payload).not.toHaveProperty('password');
      expect(payload).not.toHaveProperty('password_confirmation');
    });

    it('sends both password fields once a new password is typed', () => {
      fixture.componentInstance.form.controls.password.setValue('Str0ng!pass');
      fixture.componentInstance.form.controls.password_confirmation.setValue('Str0ng!pass');
      fixture.componentInstance.submit();

      const payload = adminsApi.update.mock.calls[0]?.[1];
      expect(payload.password).toBe('Str0ng!pass');
      expect(payload.password_confirmation).toBe('Str0ng!pass');
    });

    it('rejects a confirmation that does not match', () => {
      fixture.componentInstance.form.controls.password.setValue('Str0ng!pass');
      fixture.componentInstance.form.controls.password_confirmation.setValue('different');
      fixture.componentInstance.submit();

      expect(adminsApi.update).not.toHaveBeenCalled();
    });

    it('re-sends vendor_id and role_id, which the server re-correlates on every write', () => {
      fixture.componentInstance.submit();

      const payload = adminsApi.update.mock.calls[0]?.[1];
      expect(payload.vendor_id).toBe(7);
      expect(payload.role_id).toBe(2);
    });

    it('maps a 422 onto nested profile and address keys using the exact backend names', () => {
      adminsApi.update.mockReturnValueOnce(
        throwError(
          () =>
            ({
              statusCode: 422,
              message: 'invalid',
              errors: {
                email: ['Taken.'],
                'profile.national_id': ['Invalid.'],
                'address.address': ['Required.'],
              },
            }) satisfies ApiError,
        ),
      );
      fixture.componentInstance.submit();

      expect(fixture.componentInstance.form.controls.email.hasError('api')).toBe(true);
      expect(fixture.componentInstance.form.get('profile.national_id')?.hasError('api')).toBe(true);
      expect(fixture.componentInstance.form.get('address.address')?.hasError('api')).toBe(true);
    });

    it('renders not-found for an unknown id instead of ending the session', () => {
      adminsApi.show.mockReturnValueOnce(throwError(() => ({ statusCode: 404, message: 'gone' })));
      params$.next(convertToParamMap({ id: '999' }));
      fixture.detectChanges();

      expect(fixture.componentInstance.status()).toBe('not-found');
    });

    it('starts pristine so the unsaved-changes guard does not fire on an untouched form', () => {
      expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);

      fixture.componentInstance.form.controls.name.setValue('Renamed');
      fixture.componentInstance.form.controls.name.markAsDirty();
      expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
    });

    it('keeps the pre-filled role when patching an existing record', () => {
      expect(fixture.componentInstance.form.controls.role_id.value).toBe(2);
    });
  });

  function create(): void {
    fixture = TestBed.createComponent(VendorAdminFormComponent);
    fixture.detectChanges();
  }

  function fillValid(): void {
    fixture.componentInstance.form.patchValue({
      vendor_id: 7,
      role_id: 2,
      name: 'Sam Vendor',
      phone: '+201000000000',
      email: 'sam@acme.com',
      password: 'Str0ng!pass',
      password_confirmation: 'Str0ng!pass',
      is_active: 1,
      is_owner: 0,
    });
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function roleCollection(): VendorRoleListItem[] {
  return [
    {
      id: 2,
      vendor_id: 7,
      name: 'Operations Staff',
      description: null,
      permission_type: VendorRolePermissionType.CUSTOM,
      admins_count: 2,
    },
    {
      id: 3,
      vendor_id: 7,
      name: 'Owner',
      description: null,
      permission_type: VendorRolePermissionType.ALL,
      admins_count: 1,
    },
  ];
}

function adminDetail(): VendorAdmin {
  return {
    id: 9,
    vendor_id: 7,
    role_id: 2,
    name: 'Sam Vendor',
    phone: '+201000000000',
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
    profile: null,
    address: {
      id: 3,
      vendor_id: 7,
      admin_id: 9,
      type: VendorAdminAddressType.HOME,
      label: 'HQ',
      phone: null,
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
