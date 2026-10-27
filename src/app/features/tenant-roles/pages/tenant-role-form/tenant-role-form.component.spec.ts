import { HttpContext } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { TenantRolePermissionType } from '@domain/enums/tenant-role-permission-type';
import { TenantRole } from '@domain/models/tenant-role.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantPermissionsApiService } from '../../services/tenant-permissions-api.service';
import { TenantRolesApiService } from '../../services/tenant-roles-api.service';
import { TenantRoleFormComponent } from './tenant-role-form.component';

describe('TenantRoleFormComponent', () => {
  let fixture: ComponentFixture<TenantRoleFormComponent>;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let rolesApi: {
    show: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    toCreatePayload: TenantRolesApiService['toCreatePayload'];
    toUpdatePayload: TenantRolesApiService['toUpdatePayload'];
  };

  beforeEach(async () => {
    params$ = new BehaviorSubject(convertToParamMap({}));
    const mapper = new TenantRolesApiService({} as never);
    rolesApi = {
      show: vi.fn(() => of(detailRole())),
      create: vi.fn(() => of(undefined)),
      update: vi.fn(() => of(undefined)),
      toCreatePayload: mapper.toCreatePayload.bind(mapper),
      toUpdatePayload: mapper.toUpdatePayload.bind(mapper),
    };
    await TestBed.configureTestingModule({
      imports: [TenantRoleFormComponent],
      providers: [
        provideRouter([{ path: 'tenant-roles', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantRolesApiService, useValue: rolesApi },
        { provide: TenantPermissionsApiService, useValue: { catalogue: () => of(PERMISSIONS) } },
        { provide: TenantsApiService, useValue: { listDropdown: vi.fn(() => of(undefined)) } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: params$.asObservable(),
            snapshot: {
              paramMap: params$.value,
              queryParamMap: convertToParamMap({ tenantId: '7' }),
            },
          },
        },
      ],
    }).compileComponents();
  });

  it('requires and renders a tenant only on create, including URL preselection', () => {
    fixture = TestBed.createComponent(TenantRoleFormComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-entity-select')).not.toBeNull();
    expect(fixture.componentInstance.form.controls.tenant_id.value).toBe(7);

    fixture.destroy();
    params$.next(convertToParamMap({ id: '2' }));
    fixture = TestBed.createComponent(TenantRoleFormComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-entity-select')).toBeNull();
    expect(fixture.componentInstance.form.valid).toBe(true);
  });

  it('locks the preselected tenant when entered from tenant detail', () => {
    const route = TestBed.inject(ActivatedRoute) as unknown as {
      snapshot: { queryParamMap: ReturnType<typeof convertToParamMap> };
    };
    route.snapshot.queryParamMap = convertToParamMap({ tenantId: '7', lockTenant: '1' });

    fixture = TestBed.createComponent(TenantRoleFormComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.tenantLocked()).toBe(true);
    expect(fixture.componentInstance.form.controls.tenant_id.getRawValue()).toBe(7);
    expect(fixture.componentInstance.form.controls.tenant_id.disabled).toBe(true);
  });

  it('grant everything hides the matrix and sends no permission selection', () => {
    fixture = TestBed.createComponent(TenantRoleFormComponent);
    fixture.detectChanges();
    fillNames(fixture.componentInstance);
    fixture.componentInstance.form.controls.permission_type.setValue(TenantRolePermissionType.ALL);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-permission-matrix')).toBeNull();

    fixture.componentInstance.submit();
    expect(rolesApi.create).toHaveBeenCalledWith(
      expect.not.objectContaining({ permissions: expect.anything() }),
      expect.objectContaining({ context: expect.any(HttpContext) }),
    );
  });

  it('custom grants require a non-empty opaque selection and pass keys untouched', () => {
    fixture = TestBed.createComponent(TenantRoleFormComponent);
    fixture.detectChanges();
    fillNames(fixture.componentInstance);
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.form.controls.permissions.hasError('required')).toBe(true);

    fixture.componentInstance.onPermissionSelection(['orders.any-opaque-key']);
    fixture.componentInstance.submit();
    expect(rolesApi.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ permissions: ['orders.any-opaque-key'] }),
      expect.anything(),
    );
  });

  it('maps duplicate-name 422 errors to the locale field and reports unsaved edits', () => {
    const error: ApiError = {
      statusCode: 422,
      message: 'Invalid',
      errors: { 'en.name': ['English name exists.'] },
    };
    rolesApi.create.mockReturnValueOnce(throwError(() => error));
    fixture = TestBed.createComponent(TenantRoleFormComponent);
    fixture.detectChanges();
    fillNames(fixture.componentInstance);
    fixture.componentInstance.onPermissionSelection(['orders.show']);
    fixture.componentInstance.form.get('en.name')?.markAsDirty();
    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.get('en.name')?.getError('api')).toBe(
      'English name exists.',
    );
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });

  it('prefills both locale translations on edit', () => {
    params$.next(convertToParamMap({ id: '2' }));
    fixture = TestBed.createComponent(TenantRoleFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.getRawValue()).toEqual(
      expect.objectContaining({
        en: { name: 'Support', description: 'English description' },
        ar: { name: 'الدعم', description: 'وصف عربي طويل' },
      }),
    );
  });
});

const PERMISSIONS = [
  {
    slug: 'orders',
    label: 'Orders',
    permissions: [{ key: 'orders.show', label: 'Show orders' }],
  },
] as const;

function fillNames(component: TenantRoleFormComponent): void {
  component.form.patchValue({
    tenant_id: 7,
    en: { name: 'Support', description: '' },
    ar: { name: 'الدعم', description: '' },
  });
}

function detailRole(): TenantRole {
  return {
    id: 2,
    name: 'Support',
    description: 'English description',
    permission_type: TenantRolePermissionType.CUSTOM,
    permissions: ['orders.show'],
    admins_count: 3,
    created_at: '2026-08-21T00:00:00Z',
    updated_at: '2026-08-21T00:00:00Z',
    translations: [
      { locale: 'en', name: 'Support', description: 'English description' },
      { locale: 'ar', name: 'الدعم', description: 'وصف عربي طويل' },
    ],
  };
}
