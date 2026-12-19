import { HttpContext } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { VendorRole } from '@domain/models/vendor-role.model';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { VendorPermissionsApiService } from '../../services/vendor-permissions-api.service';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import { VendorRoleFormComponent } from './vendor-role-form.component';

describe('VendorRoleFormComponent', () => {
  let fixture: ComponentFixture<VendorRoleFormComponent>;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let rolesApi: {
    show: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    toCreatePayload: VendorRolesApiService['toCreatePayload'];
    toUpdatePayload: VendorRolesApiService['toUpdatePayload'];
  };

  beforeEach(async () => {
    params$ = new BehaviorSubject(convertToParamMap({}));
    const mapper = new VendorRolesApiService({} as never);
    rolesApi = {
      show: vi.fn(() => of(detailRole())),
      create: vi.fn(() => of(undefined)),
      update: vi.fn(() => of(undefined)),
      toCreatePayload: mapper.toCreatePayload.bind(mapper),
      toUpdatePayload: mapper.toUpdatePayload.bind(mapper),
    };
    await TestBed.configureTestingModule({
      imports: [VendorRoleFormComponent],
      providers: [
        provideRouter([{ path: 'vendor-roles', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: VendorRolesApiService, useValue: rolesApi },
        { provide: VendorPermissionsApiService, useValue: { catalogue: () => of(PERMISSIONS) } },
        {
          provide: VendorsApiService,
          useValue: {
            listDropdown: vi.fn(() => of(undefined)),
            show: (id: number) => of({ id, name: 'Test vendor' }),
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: params$.asObservable(),
            snapshot: {
              paramMap: params$.value,
              queryParamMap: convertToParamMap({ vendorId: '7' }),
            },
          },
        },
      ],
    }).compileComponents();
  });

  it('requires and renders a vendor only on create, including URL preselection', () => {
    fixture = TestBed.createComponent(VendorRoleFormComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-entity-select')).not.toBeNull();
    expect(fixture.componentInstance.form.controls.vendor_id.value).toBe(7);

    fixture.destroy();
    params$.next(convertToParamMap({ id: '2' }));
    fixture = TestBed.createComponent(VendorRoleFormComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-entity-select')).toBeNull();
    expect(fixture.componentInstance.form.valid).toBe(true);
  });

  it('maps duplicate-name 422 errors to the locale field', () => {
    const error: ApiError = {
      statusCode: 422,
      message: 'Invalid',
      errors: { 'en.name': ['English name exists.'] },
    };
    rolesApi.create.mockReturnValueOnce(throwError(() => error));
    fixture = TestBed.createComponent(VendorRoleFormComponent);
    fixture.detectChanges();
    fillNames(fixture.componentInstance);
    fixture.componentInstance.onPermissionSelection(['vendor.orders.show']);
    fixture.componentInstance.form.get('en.name')?.markAsDirty();
    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.get('en.name')?.getError('api')).toBe(
      'English name exists.',
    );
  });

  it('prefills both locale translations on edit', () => {
    params$.next(convertToParamMap({ id: '2' }));
    fixture = TestBed.createComponent(VendorRoleFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.getRawValue()).toEqual(
      expect.objectContaining({
        en: { name: 'Operations Staff', description: 'Day-to-day ops' },
        ar: { name: 'طاقم العمليات', description: 'وصف عربي' },
      }),
    );
  });

  it('sends locale translations on create', () => {
    fixture = TestBed.createComponent(VendorRoleFormComponent);
    fixture.detectChanges();
    fillNames(fixture.componentInstance);
    fixture.componentInstance.onPermissionSelection(['vendor.orders.show']);
    fixture.componentInstance.submit();

    expect(rolesApi.create).toHaveBeenCalledWith(
      expect.objectContaining({
        vendor_id: 7,
        en: { name: 'Operations Staff', description: null },
        ar: { name: 'طاقم العمليات', description: null },
        permission_type: 'custom',
        permissions: ['vendor.orders.show'],
      }),
      expect.objectContaining({ context: expect.any(HttpContext) }),
    );
  });
});

const PERMISSIONS = [
  {
    slug: 'orders',
    label: 'Orders',
    permissions: [{ key: 'vendor.orders.show', label: 'Show orders' }],
  },
] as const;

function fillNames(component: VendorRoleFormComponent): void {
  component.form.patchValue({
    vendor_id: 7,
    en: { name: 'Operations Staff', description: '' },
    ar: { name: 'طاقم العمليات', description: '' },
  });
}

function detailRole(): VendorRole {
  return {
    id: 2,
    vendor_id: 7,
    name: 'Operations Staff',
    description: 'Day-to-day ops',
    permission_type: VendorRolePermissionType.CUSTOM,
    permissions: ['vendor.orders.show'],
    admins_count: 3,
    created_at: '2026-08-21T00:00:00Z',
    updated_at: '2026-08-21T00:00:00Z',
    translations: [
      { locale: 'en', name: 'Operations Staff', description: 'Day-to-day ops' },
      { locale: 'ar', name: 'طاقم العمليات', description: 'وصف عربي' },
    ],
  };
}
