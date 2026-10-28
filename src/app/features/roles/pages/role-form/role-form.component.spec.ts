import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpContext } from '@angular/common/http';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { Administrator } from '@domain/models/admin.model';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { RoleDetail } from '@domain/models/role.model';
import { PermissionsApiService } from '@features/roles/services/permissions-api.service';
import { RolesApiService } from '@features/roles/services/roles-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { RoleFormComponent } from './role-form.component';

describe('RoleFormComponent', () => {
  let fixture: ComponentFixture<RoleFormComponent>;
  let rolesApi: {
    show: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    toRolePayload: RolesApiService['toRolePayload'];
  };
  let permissionsApi: {
    catalogue: ReturnType<typeof vi.fn>;
  };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({}));
    rolesApi = {
      show: vi.fn(() => of(detailRole())),
      create: vi.fn(() => of(undefined)),
      update: vi.fn(() => of(undefined)),
      toRolePayload: new RolesApiService({} as never).toRolePayload,
    };
    permissionsApi = {
      catalogue: vi.fn(() => of(PERMISSION_GROUPS)),
    };

    await TestBed.configureTestingModule({
      imports: [RoleFormComponent],
      providers: [
        // The component navigates to /roles on success; an empty route table makes that reject with
        // NG04002 as an unhandled error, which Vitest flags as a false-positive risk.
        provideRouter([{ path: 'roles', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: RolesApiService, useValue: rolesApi },
        { provide: PermissionsApiService, useValue: permissionsApi },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value },
          },
        },
      ],
    }).compileComponents();
  });

  it('validates required names and max lengths', () => {
    fixture = TestBed.createComponent(RoleFormComponent);
    fixture.detectChanges();

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.get('en.name')?.hasError('required')).toBe(true);
    expect(fixture.componentInstance.form.get('ar.name')?.hasError('required')).toBe(true);

    fixture.componentInstance.form.get('en.name')?.setValue('x'.repeat(256));
    fixture.componentInstance.form.get('en.name')?.markAsTouched();

    expect(fixture.componentInstance.form.get('en.name')?.hasError('maxlength')).toBe(true);
  });

  it('maps a 422 validation error onto en.name', () => {
    const error: ApiError = {
      statusCode: 422,
      message: 'Invalid',
      errors: { 'en.name': ['English name exists.'] },
    };
    rolesApi.create.mockReturnValueOnce(throwError(() => error));
    fixture = TestBed.createComponent(RoleFormComponent);
    fixture.detectChanges();
    fillValidCustom(fixture.componentInstance);

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.get('en.name')?.getError('api')).toBe(
      'English name exists.',
    );
  });

  it('requires at least one permission for Custom roles', () => {
    fixture = TestBed.createComponent(RoleFormComponent);
    fixture.detectChanges();
    fillNames(fixture.componentInstance);
    fixture.componentInstance.form.controls.permission_type.setValue(RolePermissionType.CUSTOM);

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.controls.permissions.hasError('required')).toBe(true);
    expect(rolesApi.create).not.toHaveBeenCalled();
  });

  it('hides the matrix and does not require permissions for All roles', () => {
    fixture = TestBed.createComponent(RoleFormComponent);
    fixture.detectChanges();
    fillNames(fixture.componentInstance);
    fixture.componentInstance.form.controls.permission_type.setValue(RolePermissionType.ALL);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-permission-matrix')).toBeNull();
    // The ALL case must read differently from an exhaustively-checked custom
    // role, not just hide the matrix.
    const note = element.querySelector<HTMLElement>('.role-form__all-grant');
    expect(note).not.toBeNull();
    expect(note?.textContent).toContain('roles.form.permissions.allGrantNote');

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.controls.permissions.valid).toBe(true);
    expect(rolesApi.create).toHaveBeenCalledWith(
      expect.not.objectContaining({ permissions: expect.anything() }),
      expect.objectContaining({ context: expect.any(HttpContext) }),
    );
  });

  it('sets SKIP_FORBIDDEN_TOAST on form submissions and renders 403 inline without clearing state', () => {
    rolesApi.create.mockImplementationOnce(
      (_payload: unknown, options: { context: HttpContext }) => {
        expect(options.context.get(SKIP_FORBIDDEN_TOAST)).toBe(true);
        return throwError(() => ({ statusCode: 403, message: 'Cannot grant all permissions.' }));
      },
    );
    const session = TestBed.inject(SessionStore);
    session.setCredential({
      token: 'token',
      expiresAt: Date.now() + 60_000,
      refreshableUntil: Date.now() + 60_000,
    });
    session.setAdmin(adminWithRole());
    fixture = TestBed.createComponent(RoleFormComponent);
    fixture.detectChanges();
    fillValidCustom(fixture.componentInstance);
    fixture.componentInstance.form.get('en.name')?.setValue('Limited Grant Attempt');
    fixture.componentInstance.form.get('en.name')?.markAsDirty();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(fixture.componentInstance.formError()).toBe('Cannot grant all permissions.');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Cannot grant all permissions.',
    );
    expect(fixture.componentInstance.form.get('en.name')?.value).toBe('Limited Grant Attempt');
    expect(fixture.componentInstance.form.controls.permissions.value).toEqual(['roles.show']);
    expect(fixture.componentInstance.form.dirty).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
    expect(session.admin()).not.toBeNull();
  });

  it('reports unsaved changes only while the form is dirty', () => {
    fixture = TestBed.createComponent(RoleFormComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);

    // `setValue` alone never marks a control dirty — only user interaction does, so the guard is
    // driven by `markAsDirty`. Simulate the edit the way the template would produce it.
    const name = fixture.componentInstance.form.get('en.name');
    name?.setValue('Changed');
    name?.markAsDirty();

    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });
});

const PERMISSION_GROUPS: readonly PermissionGroupView[] = [
  {
    slug: 'roles',
    label: 'Roles',
    permissions: [
      { key: 'roles.show', label: 'Show roles' },
      { key: 'roles.create', label: 'Create roles' },
    ],
  },
];

function fillNames(component: RoleFormComponent): void {
  component.form.patchValue({
    en: { name: 'Catalog Manager', description: '' },
    ar: { name: 'مدير الكتالوج', description: '' },
  });
}

function fillValidCustom(component: RoleFormComponent): void {
  fillNames(component);
  component.form.controls.permission_type.setValue(RolePermissionType.CUSTOM);
  component.onPermissionSelection(['roles.show']);
}

function detailRole(): RoleDetail {
  return {
    id: 2,
    name: 'Catalog Manager',
    description: null,
    permission_type: RolePermissionType.CUSTOM,
    permissions: ['roles.show'],
    admins_count: 1,
    translations: [
      {
        id: 1,
        role_id: 2,
        locale: 'en',
        name: 'Catalog Manager',
        description: null,
      },
      {
        id: 2,
        role_id: 2,
        locale: 'ar',
        name: 'مدير الكتالوج',
        description: null,
      },
    ],
  };
}

function adminWithRole(): Administrator {
  return {
    id: 1,
    email: 'admin@example.com',
    username: 'admin',
    phone: '+201001001001',
    birth_date: null,
    name: 'Admin',
    is_active: 1,
    blocked: 0,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    image_url: null,
    created_at: '2026-08-17T00:00:00.000000Z',
    updated_at: '2026-08-17T00:00:00.000000Z',
    role: detailRole(),
  };
}
