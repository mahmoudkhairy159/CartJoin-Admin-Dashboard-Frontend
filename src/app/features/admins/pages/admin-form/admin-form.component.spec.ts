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
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { Role } from '@domain/models/role.model';
import { RolesApiService } from '@features/roles/services/roles-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { AdminsApiService } from '../../services/admins-api.service';
import { AdminFormComponent } from './admin-form.component';

describe('AdminFormComponent', () => {
  let fixture: ComponentFixture<AdminFormComponent>;
  let adminsApi: {
    show: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let rolesApi: {
    listDropdown: ReturnType<typeof vi.fn>;
  };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({}));
    adminsApi = {
      show: vi.fn(() => of(adminDetail())),
      create: vi.fn(() => of(undefined)),
      update: vi.fn(() => of(undefined)),
    };
    rolesApi = {
      listDropdown: vi.fn(() => of(roleOptions())),
    };

    await TestBed.configureTestingModule({
      imports: [AdminFormComponent],
      providers: [
        provideRouter([{ path: 'admins', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: AdminsApiService, useValue: adminsApi },
        { provide: RolesApiService, useValue: rolesApi },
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

  it('validates name length, E.164 phone, and password policy before submit', () => {
    fixture = TestBed.createComponent(AdminFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.form.patchValue({
      name: 'Short',
      email: 'ops@example.com',
      phone: '12345',
      role_id: 3,
      is_active: 1,
      blocked: 0,
      password: 'weak',
      password_confirmation: 'weak',
    });
    component.submit();

    expect(component.form.controls.name.hasError('minlength')).toBe(true);
    expect(component.form.controls.phone.hasError('e164')).toBe(true);
    expect(component.form.controls.password.hasError('passwordPolicy')).toBe(true);
    expect(adminsApi.create).not.toHaveBeenCalled();
  });

  it('omits a blank username on create and sets SKIP_FORBIDDEN_TOAST', () => {
    adminsApi.create.mockImplementationOnce(
      (_payload: unknown, options: { context: HttpContext }) => {
        expect(options.context.get(SKIP_FORBIDDEN_TOAST)).toBe(true);
        return of(undefined);
      },
    );
    fixture = TestBed.createComponent(AdminFormComponent);
    fixture.detectChanges();
    fillValidCreate(fixture.componentInstance);
    fixture.componentInstance.form.controls.username.setValue('   ');

    fixture.componentInstance.submit();

    expect(adminsApi.create).toHaveBeenCalledWith(
      expect.not.objectContaining({ username: expect.anything() }),
      expect.objectContaining({ context: expect.any(HttpContext) }),
    );
  });

  it('does not render username on edit and omits unchanged password fields', () => {
    paramMap$.next(convertToParamMap({ id: '7' }));
    fixture = TestBed.createComponent(AdminFormComponent);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="admin-username"]'),
    ).toBeNull();
    fillValidEdit(fixture.componentInstance);

    fixture.componentInstance.submit();

    expect(adminsApi.update).toHaveBeenCalledWith(
      7,
      expect.not.objectContaining({
        username: expect.anything(),
        password: expect.anything(),
        password_confirmation: expect.anything(),
      }),
      expect.objectContaining({ context: expect.any(HttpContext) }),
    );
  });

  it('maps 422 validation errors onto email and phone controls', () => {
    const error: ApiError = {
      statusCode: 422,
      message: 'Invalid',
      errors: {
        email: ['Email is already taken.'],
        phone: ['Phone is already taken.'],
      },
    };
    adminsApi.create.mockReturnValueOnce(throwError(() => error));
    fixture = TestBed.createComponent(AdminFormComponent);
    fixture.detectChanges();
    fillValidCreate(fixture.componentInstance);

    fixture.componentInstance.submit();

    expect(fixture.componentInstance.form.controls.email.getError('api')).toBe(
      'Email is already taken.',
    );
    expect(fixture.componentInstance.form.controls.phone.getError('api')).toBe(
      'Phone is already taken.',
    );
  });

  it('renders cannot-assign-privileged-role inline without clearing create input', () => {
    adminsApi.create.mockImplementationOnce(
      (_payload: unknown, options: { context: HttpContext }) => {
        expect(options.context.get(SKIP_FORBIDDEN_TOAST)).toBe(true);
        return throwError(() => forbidden('You cannot assign that privileged role.'));
      },
    );
    const session = authenticatedSession();
    fixture = TestBed.createComponent(AdminFormComponent);
    fixture.detectChanges();
    fillValidCreate(fixture.componentInstance);
    fixture.componentInstance.form.controls.name.setValue('Privileged Assignment Attempt');
    fixture.componentInstance.form.controls.name.markAsDirty();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(fixture.componentInstance.formError()).toBe('You cannot assign that privileged role.');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'You cannot assign that privileged role.',
    );
    expect(fixture.componentInstance.form.controls.name.value).toBe(
      'Privileged Assignment Attempt',
    );
    expect(fixture.componentInstance.form.controls.role_id.value).toBe(3);
    expect(fixture.componentInstance.form.dirty).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
    expect(session.admin()).not.toBeNull();
  });

  it('renders cannot-mutate-more-privileged-admin inline without clearing edit input', () => {
    paramMap$.next(convertToParamMap({ id: '7' }));
    adminsApi.update.mockImplementationOnce(
      (_id: number, _payload: unknown, options: { context: HttpContext }) => {
        expect(options.context.get(SKIP_FORBIDDEN_TOAST)).toBe(true);
        return throwError(() =>
          forbidden('You cannot modify an administrator with broader access.'),
        );
      },
    );
    const session = authenticatedSession();
    fixture = TestBed.createComponent(AdminFormComponent);
    fixture.detectChanges();
    fillValidEdit(fixture.componentInstance);
    fixture.componentInstance.form.controls.email.setValue('more-privileged@example.com');
    fixture.componentInstance.form.controls.email.markAsDirty();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(fixture.componentInstance.formError()).toBe(
      'You cannot modify an administrator with broader access.',
    );
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'You cannot modify an administrator with broader access.',
    );
    expect(fixture.componentInstance.form.controls.email.value).toBe('more-privileged@example.com');
    expect(fixture.componentInstance.form.controls.role_id.value).toBe(3);
    expect(fixture.componentInstance.form.dirty).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
    expect(session.admin()).not.toBeNull();
  });

  it('renders cannot-change-own-security-fields inline without clearing self-edit input', () => {
    paramMap$.next(convertToParamMap({ id: '7' }));
    adminsApi.update.mockImplementationOnce(
      (_id: number, _payload: unknown, options: { context: HttpContext }) => {
        expect(options.context.get(SKIP_FORBIDDEN_TOAST)).toBe(true);
        return throwError(() => forbidden('You cannot change your own role or account status.'));
      },
    );
    const session = authenticatedSession();
    fixture = TestBed.createComponent(AdminFormComponent);
    fixture.detectChanges();
    fillValidEdit(fixture.componentInstance);
    fixture.componentInstance.form.controls.role_id.setValue(4);
    fixture.componentInstance.form.controls.role_id.markAsDirty();
    fixture.componentInstance.form.controls.blocked.setValue(1);
    fixture.componentInstance.form.controls.blocked.markAsDirty();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(fixture.componentInstance.formError()).toBe(
      'You cannot change your own role or account status.',
    );
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'You cannot change your own role or account status.',
    );
    expect(fixture.componentInstance.form.controls.role_id.value).toBe(4);
    expect(fixture.componentInstance.form.controls.blocked.value).toBe(1);
    expect(fixture.componentInstance.form.dirty).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
    expect(session.admin()).not.toBeNull();
  });

  it('rejects an invalid avatar before any request is made', () => {
    fixture = TestBed.createComponent(AdminFormComponent);
    fixture.detectChanges();
    fillValidCreate(fixture.componentInstance);

    fixture.componentInstance.onAvatarValidation('profile.avatar.invalidType');
    fixture.componentInstance.submit();

    expect(fixture.componentInstance.formError()).toBe('profile.avatar.invalidType');
    expect(adminsApi.create).not.toHaveBeenCalled();
  });

  it('reports unsaved changes only while the form is dirty', () => {
    fixture = TestBed.createComponent(AdminFormComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);

    fixture.componentInstance.form.controls.name.setValue('Changed Name');
    fixture.componentInstance.form.controls.name.markAsDirty();

    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });
});

function fillValidCreate(component: AdminFormComponent): void {
  component.form.patchValue({
    name: 'Operations Lead',
    username: 'ops_lead',
    email: 'ops@example.com',
    phone: '+201234567890',
    birth_date: '1990-04-02',
    is_active: 1,
    blocked: 0,
    role_id: 3,
    password: 'Str0ng!Pass',
    password_confirmation: 'Str0ng!Pass',
  });
}

function fillValidEdit(component: AdminFormComponent): void {
  component.form.patchValue({
    name: 'Operations Lead',
    email: 'ops@example.com',
    phone: '+201234567890',
    birth_date: '1990-04-02',
    is_active: 1,
    blocked: 0,
    role_id: 3,
    password: '',
    password_confirmation: '',
  });
}

function forbidden(message: string): ApiError {
  return { statusCode: 403, message };
}

function role(id = 3): Role {
  return {
    id,
    name: `Role ${id}`,
    description: null,
    permission_type: RolePermissionType.CUSTOM,
    permissions: ['admins.show'],
    admins_count: 1,
  };
}

function adminDetail(): Administrator {
  return {
    id: 7,
    email: 'ops@example.com',
    username: 'ops_lead',
    phone: '+201234567890',
    birth_date: '1990-04-02',
    name: 'Operations Lead',
    is_active: 1,
    blocked: 0,
    login_attempts: 0,
    last_failed_login_at: null,
    last_login_at: null,
    image_url: null,
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    role: role(),
  };
}

function authenticatedSession(): SessionStore {
  const session = TestBed.inject(SessionStore);
  session.setCredential({
    token: 'token',
    expiresAt: Date.now() + 60_000,
    refreshableUntil: Date.now() + 60_000,
  });
  session.setAdmin(adminDetail());
  return session;
}

function roleOptions() {
  const items: DropdownOption[] = [{ id: 3, name: 'Operations' }];
  return {
    items,
    pagination: {
      total: 1,
      per_page: 100,
      current_page: 1,
      last_page: 1,
      from: 1,
      to: 1,
    },
  };
}
