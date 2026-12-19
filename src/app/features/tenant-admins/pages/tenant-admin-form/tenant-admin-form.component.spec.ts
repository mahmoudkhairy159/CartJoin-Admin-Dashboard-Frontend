import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, firstValueFrom, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { TenantAdminAddressType } from '@domain/enums/tenant-admin-address-type';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { TenantAdmin } from '@domain/models/tenant-admin.model';
import { TenantRolesApiService } from '@features/tenant-roles/services/tenant-roles-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import {
  TENANT_ADMIN_AVATAR_MAX_BYTES,
  validateTenantAdminAvatar,
} from '@shared/validators/tenant.validators';
import { provideGeoLookupStub } from '../../../../../testing/reference-data.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantAdminsApiService } from '../../services/tenant-admins-api.service';
import { toTenantAdminUpdatePayload } from './tenant-admin-form-payload';
import { TenantAdminFormComponent } from './tenant-admin-form.component';

describe('TenantAdminFormComponent', () => {
  let fixture: ComponentFixture<TenantAdminFormComponent>;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let adminsApi: {
    show: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let rolesApi: { listAll: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    params$ = new BehaviorSubject(convertToParamMap({}));
    adminsApi = {
      show: vi.fn(() => of(admin())),
      create: vi.fn(() => of(undefined)),
      update: vi.fn(() => of(undefined)),
    };
    rolesApi = { listAll: vi.fn(() => of(rolePage(roleCollection()))) };
    await TestBed.configureTestingModule({
      imports: [TenantAdminFormComponent],
      providers: [
        provideRouter([{ path: 'tenant-admins', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        provideGeoLookupStub(),
        { provide: TenantAdminsApiService, useValue: adminsApi },
        { provide: TenantRolesApiService, useValue: rolesApi },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(undefined) } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: params$.asObservable(),
            snapshot: { paramMap: params$.value, queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();
  });

  it('offers a tenant-scoped role picker after tenant selection', async () => {
    fixture = TestBed.createComponent(TenantAdminFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.roleAvailability()).toBe('needs-tenant');
    expect(text()).toContain('tenantAdmins.form.roleNeedsTenant');
    fixture.componentInstance.form.controls.tenant_id.setValue(7);
    fixture.detectChanges();
    expect(fixture.componentInstance.roleAvailability()).toBe('available');
    await firstValueFrom(
      fixture.componentInstance.roleSource({ search: 'support', per_page: 100 }),
    );
    expect(rolesApi.listAll).toHaveBeenCalledWith(7, { per_page: 20 });
    expect(rolesApi.listAll).toHaveBeenCalledWith(7, { search: 'support', per_page: 100 });
    expect(rolesApi.listAll).toHaveBeenCalledTimes(2);
  });

  it('clears the selected role whenever the tenant changes', () => {
    fixture = TestBed.createComponent(TenantAdminFormComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.tenant_id.setValue(7);
    fixture.componentInstance.form.controls.role_id.setValue(2);
    fixture.componentInstance.form.controls.tenant_id.setValue(8);
    expect(fixture.componentInstance.form.controls.role_id.value).toBeNull();
  });

  it('shows create-a-role-first when a selected tenant has no roles', () => {
    rolesApi.listAll.mockReturnValue(of(rolePage([])));
    fixture = TestBed.createComponent(TenantAdminFormComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.tenant_id.setValue(7);
    fixture.detectChanges();
    expect(fixture.componentInstance.roleAvailability()).toBe('empty');
    expect(text()).toContain('tenantAdmins.form.noRoles');
  });

  it('shows an unavailable state when the role list is refused', () => {
    rolesApi.listAll.mockReturnValue(throwError(() => ({ statusCode: 403, message: 'Forbidden' })));
    fixture = TestBed.createComponent(TenantAdminFormComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.tenant_id.setValue(7);
    fixture.detectChanges();
    expect(fixture.componentInstance.roleAvailability()).toBe('error');
    expect(text()).toContain('tenantAdmins.form.roleUnavailable');
  });

  it('requires password on create, makes it optional on edit, and applies policy when supplied', () => {
    fixture = TestBed.createComponent(TenantAdminFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.password.hasError('required')).toBe(true);
    fixture.destroy();

    params$.next(convertToParamMap({ id: '3' }));
    fixture = TestBed.createComponent(TenantAdminFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.password.valid).toBe(true);
    fixture.componentInstance.form.controls.password.setValue('weak');
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.form.controls.password.valid).toBe(false);
  });

  it('rejects today as a birth date and requires address.address once any address field is filled', () => {
    fixture = TestBed.createComponent(TenantAdminFormComponent);
    fixture.detectChanges();
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    fixture.componentInstance.form.controls.birth_date.setValue(today);
    expect(fixture.componentInstance.form.controls.birth_date.hasError('beforeToday')).toBe(true);
    fixture.componentInstance.form.controls.address.controls.phone.setValue('+201002002002');
    expect(
      fixture.componentInstance.form.controls.address.controls.address.hasError('required'),
    ).toBe(true);
  });

  it('enforces the exact 15,360,000-byte avatar boundary', () => {
    const accepted = { size: TENANT_ADMIN_AVATAR_MAX_BYTES, type: 'image/png' } as File;
    const rejected = { size: TENANT_ADMIN_AVATAR_MAX_BYTES + 1, type: 'image/png' } as File;
    expect(validateTenantAdminAvatar(accepted)).toBeNull();
    expect(validateTenantAdminAvatar(rejected)).toBe('tenantAdmins.form.avatarTooLarge');
  });

  it.each(['email', 'phone', 'username'] as const)(
    'maps per-tenant uniqueness 422 onto %s without client uniqueness rules',
    (field) => {
      const error: ApiError = {
        statusCode: 422,
        message: 'Invalid',
        errors: { [field]: [`${field} exists.`] },
      };
      adminsApi.create.mockReturnValueOnce(throwError(() => error));
      fixture = TestBed.createComponent(TenantAdminFormComponent);
      fixture.detectChanges();
      fillValid(fixture.componentInstance);
      fixture.componentInstance.submit();
      expect(fixture.componentInstance.form.controls[field].getError('api')).toBe(
        `${field} exists.`,
      );
    },
  );

  it('emits numeric flags, omits blank edit password, and reports unsaved changes', () => {
    params$.next(convertToParamMap({ id: '3' }));
    fixture = TestBed.createComponent(TenantAdminFormComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.name.setValue('Changed Name');
    fixture.componentInstance.form.controls.name.markAsDirty();
    const payload = toTenantAdminUpdatePayload(fixture.componentInstance.form.getRawValue(), null);
    expect(payload).toEqual(expect.objectContaining({ is_active: 1, blocked: 0 }));
    expect(payload.address).not.toHaveProperty('label');
    expect(payload).not.toHaveProperty('password');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });

  it('seeds the stored address geography without the cascade clearing it', () => {
    params$.next(convertToParamMap({ id: '3' }));
    adminsApi.show.mockReturnValueOnce(
      of(
        admin({
          address: {
            type: TenantAdminAddressType.WORK,
            phone: null,
            address: '12 Market Street',
            latitude: null,
            longitude: null,
            country_id: 12,
            state_id: 34,
            city_id: 77,
            postal_code: null,
          },
        }),
      ),
    );
    fixture = TestBed.createComponent(TenantAdminFormComponent);
    fixture.detectChanges();

    // `reset()` leaves the controls pristine, which is what tells the cascade
    // this is a seed rather than an operator changing the country.
    const address = fixture.componentInstance.form.controls.address.controls;
    expect(address.country_id.value).toBe(12);
    expect(address.state_id.value).toBe(34);
    expect(address.city_id.value).toBe(77);
  });

  it('re-sends untouched geography so an unrelated edit cannot erase it', () => {
    params$.next(convertToParamMap({ id: '3' }));
    adminsApi.show.mockReturnValueOnce(
      of(
        admin({
          address: {
            type: TenantAdminAddressType.WORK,
            phone: null,
            address: '12 Market Street',
            latitude: null,
            longitude: null,
            country_id: 12,
            state_id: 34,
            city_id: 77,
            postal_code: null,
          },
        }),
      ),
    );
    fixture = TestBed.createComponent(TenantAdminFormComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.name.setValue('Changed Name');

    const payload = toTenantAdminUpdatePayload(fixture.componentInstance.form.getRawValue(), null);

    expect(payload.address).toEqual(
      expect.objectContaining({ country_id: 12, state_id: 34, city_id: 77 }),
    );
  });

  it('maps an address geography 422 onto the level that failed', () => {
    // The platform now correlates the triple: a city outside the submitted
    // state is a 422 on `address.city_id`, not a silent accept.
    const error: ApiError = {
      statusCode: 422,
      message: 'Invalid',
      errors: { 'address.city_id': ['The selected city is invalid.'] },
    };
    adminsApi.create.mockReturnValueOnce(throwError(() => error));
    fixture = TestBed.createComponent(TenantAdminFormComponent);
    fixture.detectChanges();
    fillValid(fixture.componentInstance);
    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.get('address.city_id')?.getError('api')).toBe(
      'The selected city is invalid.',
    );
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function fillValid(component: TenantAdminFormComponent): void {
  component.form.patchValue({
    tenant_id: 7,
    role_id: 2,
    name: 'Support Agent',
    email: 'support@example.com',
    phone: '+201001001001',
    username: 'support1',
    birth_date: '1990-01-01',
    password: 'Strong1!x',
    password_confirmation: 'Strong1!x',
  });
}

function roleCollection() {
  return [
    {
      id: 2,
      name: 'Support',
      description: null,
      permission_type: TenantRolePermissionType.CUSTOM,
      admins_count: 1,
    },
  ];
}

function admin(overrides: Partial<TenantAdmin> = {}): TenantAdmin {
  return {
    id: 3,
    tenant_id: 7,
    role_id: 2,
    name: 'Support Agent',
    email: 'support@example.com',
    username: 'support1',
    phone: '+201001001001',
    birth_date: '1990-01-01',
    image_url: null,
    is_active: 1,
    blocked: 0,
    is_owner: 0,
    email_verified_at: null,
    phone_verified_at: null,
    deleted_by_user_at: null,
    last_login_at: null,
    last_failed_login_at: null,
    login_attempts: 0,
    created_at: '2026-01-01',
    updated_at: '2026-01-01',
    address: {
      type: TenantAdminAddressType.WORK,
      phone: null,
      address: '12 Market Street',
      latitude: null,
      longitude: null,
      city_id: null,
      state_id: null,
      country_id: null,
      postal_code: null,
    },
    role: {
      id: 2,
      name: 'Support',
      description: null,
      permission_type: TenantRolePermissionType.CUSTOM,
      admins_count: 1,
    },
    tenant: {
      id: 7,
      code: 'ACME',
      type: TenantTypeEnum.RETAILER,
      is_active: 1,
      email: null,
      phone: '+201000000000',
      image_url: null,
      name: 'Acme',
      slug: 'acme',
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
    },
    created_by: null,
    updated_by: null,
    ...overrides,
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
