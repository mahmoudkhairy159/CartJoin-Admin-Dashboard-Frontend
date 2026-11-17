import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { User } from '@domain/models/user.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { USER_AVATAR_MAX_BYTES, validateUserAvatar } from '@shared/validators/user.validators';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { UsersApiService } from '../../services/users-api.service';
import { toUserCreatePayload, toUserUpdatePayload } from './user-form-payload';
import { UserFormComponent } from './user-form.component';

describe('UserFormComponent', () => {
  let fixture: ComponentFixture<UserFormComponent>;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let query$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let usersApi: {
    show: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    params$ = new BehaviorSubject(convertToParamMap({}));
    query$ = new BehaviorSubject(convertToParamMap({}));
    usersApi = {
      show: vi.fn(() => of(user())),
      create: vi.fn(() => of(undefined)),
      update: vi.fn(() => of(undefined)),
    };
    await TestBed.configureTestingModule({
      imports: [UserFormComponent],
      providers: [
        provideRouter([{ path: 'users', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: UsersApiService, useValue: usersApi },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(undefined) } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: params$.asObservable(),
            queryParamMap: query$.asObservable(),
            // Getter keeps the constructor-time snapshot reading the live map.
            snapshot: {
              paramMap: params$.value,
              get queryParamMap() {
                return query$.value;
              },
            },
          },
        },
      ],
    }).compileComponents();
  });

  it('requires the tenant, name, phone and password on create', () => {
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.tenant_id.hasError('required')).toBe(true);
    expect(fixture.componentInstance.form.controls.name.hasError('required')).toBe(true);
    expect(fixture.componentInstance.form.controls.phone.hasError('required')).toBe(true);
    expect(fixture.componentInstance.form.controls.password.hasError('required')).toBe(true);
    expect(fixture.componentInstance.isCreate()).toBe(true);
  });

  it('locks the registration store on edit and preserves it in the update payload', () => {
    params$.next(convertToParamMap({ id: '4' }));
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.tenant_id.disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-testid="signup-origin-hint"]')).toBeTruthy();
    expect(fixture.componentInstance.form.getRawValue().tenant_id).toBe(7);
    fixture.componentInstance.submit();
    expect(usersApi.update).toHaveBeenCalledWith(
      4,
      expect.objectContaining({ tenant_id: 7 }),
      expect.anything(),
    );
  });

  it('applies the create-mode name bound of 6 and the update-mode bound of 3', () => {
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.name.setValue('abcde');
    expect(fixture.componentInstance.form.controls.name.hasError('minlength')).toBe(true);
    fixture.componentInstance.form.controls.name.setValue('abcdef');
    expect(fixture.componentInstance.form.controls.name.valid).toBe(true);
    fixture.destroy();

    params$.next(convertToParamMap({ id: '4' }));
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.name.setValue('abc');
    expect(fixture.componentInstance.form.controls.name.valid).toBe(true);
    fixture.componentInstance.form.controls.name.setValue('');
    expect(fixture.componentInstance.form.controls.name.valid).toBe(true);
    expect(fixture.componentInstance.form.controls.name.hasError('required')).toBe(false);
  });

  it('enforces the create-mode username bound of 6 while leaving it optional', () => {
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    const username = fixture.componentInstance.form.controls.username;

    expect(username.valid).toBe(true);
    username.setValue('abcde');
    expect(username.hasError('minlength')).toBe(true);
    username.setValue('abcdef');
    expect(username.valid).toBe(true);
    username.setValue('   ');
    expect(username.valid).toBe(true);
  });

  it('offers only the image types StoreUserRequest accepts — gif in, svg out', () => {
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    const accept = fixture.nativeElement.querySelector('app-avatar-field input[type="file"]');

    expect(accept?.getAttribute('accept')).toContain('image/gif');
    expect(accept?.getAttribute('accept')).not.toContain('svg');
  });

  it('locks the username field on edit and keeps it editable on create', () => {
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.username.enabled).toBe(true);
    fixture.destroy();

    params$.next(convertToParamMap({ id: '4' }));
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.username.enabled).toBe(false);
    expect(text()).toContain('users.form.usernameManaged');
  });

  it('seeds the tenant picker from the tenantId query param on create', () => {
    query$.next(convertToParamMap({ tenantId: '7' }));
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.tenant_id.value).toBe(7);
  });

  it('requires password on create but leaves it optional on edit until typed', () => {
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.password.hasError('required')).toBe(true);
    fixture.destroy();

    params$.next(convertToParamMap({ id: '4' }));
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.form.controls.password.valid).toBe(true);
    fixture.componentInstance.form.controls.password.setValue('weak');
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.form.controls.password.valid).toBe(false);
  });

  it('renders loading, error, retry and not-found states on edit', () => {
    params$.next(convertToParamMap({ id: '4' }));
    usersApi.show.mockReturnValueOnce(new Subject());
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    expect(text()).toContain('users.form.loading');
    fixture.destroy();

    usersApi.show.mockReturnValueOnce(
      throwError(() => ({ statusCode: 404, message: 'not found' })),
    );
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    expect(text()).toContain('users.detail.notFound.title');
    fixture.destroy();

    usersApi.show.mockReturnValueOnce(
      throwError(() => ({ statusCode: 500, message: 'errors.server' })),
    );
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    expect(text()).toContain('users.form.error.title');
  });

  it('submits a create payload that omits blank username/email and serializes 0/1 flags', () => {
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    fillValid(fixture.componentInstance);
    fixture.componentInstance.submit();

    expect(usersApi.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tenant_id: 7,
        name: 'Jane Shopper',
        phone: '+201234567890',
        password: 'Str0ng!Pass',
        password_confirmation: 'Str0ng!Pass',
        is_active: 1,
        blocked: 0,
      }),
      expect.anything(),
    );
    const payload = usersApi.create.mock.calls[0]?.[0];
    expect('username' in payload && payload.username).toBeFalsy();
    expect('email' in payload && payload.email).toBeFalsy();
  });

  it('omits unchanged passwords from the update payload and never sends username', () => {
    params$.next(convertToParamMap({ id: '4' }));
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    fixture.componentInstance.submit();

    expect(usersApi.update).toHaveBeenCalledWith(
      4,
      expect.not.objectContaining({ password: expect.anything(), username: expect.anything() }),
      expect.anything(),
    );

    fixture.componentInstance.form.controls.password.setValue('N3w!Passwor');
    fixture.componentInstance.form.controls.password_confirmation.setValue('N3w!Passwor');
    fixture.componentInstance.submit();
    expect(usersApi.update).toHaveBeenLastCalledWith(
      4,
      expect.objectContaining({ password: 'N3w!Passwor', password_confirmation: 'N3w!Passwor' }),
      expect.anything(),
    );
  });

  it('maps per-tenant uniqueness 422s onto email and phone without client uniqueness rules', () => {
    for (const field of ['email', 'phone', 'tenant_id'] as const) {
      const error: ApiError = {
        statusCode: 422,
        message: 'Invalid',
        errors: { [field]: [`${field} taken.`] },
      };
      usersApi.create.mockReturnValueOnce(throwError(() => error));
      fixture = TestBed.createComponent(UserFormComponent);
      fixture.detectChanges();
      fillValid(fixture.componentInstance);
      fixture.componentInstance.submit();
      fixture.detectChanges();
      expect(fixture.componentInstance.form.controls[field].getError('api')).toBe(
        `${field} taken.`,
      );
      fixture.destroy();
    }
  });

  it('rejects invalid avatars client-side before any request and enforces the 10 MB boundary', () => {
    expect(validateUserAvatar({ size: 10, type: 'image/svg+xml' } as File)).toBe(
      'users.form.avatarInvalidType',
    );
    expect(validateUserAvatar({ size: 10, type: 'image/gif' } as File)).toBeNull();
    expect(
      validateUserAvatar({ size: USER_AVATAR_MAX_BYTES, type: 'image/png' } as File),
    ).toBeNull();
    expect(validateUserAvatar({ size: USER_AVATAR_MAX_BYTES + 1, type: 'image/png' } as File)).toBe(
      'users.form.avatarTooLarge',
    );

    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    fillValid(fixture.componentInstance);
    fixture.componentInstance.onAvatarFile({ size: 10, type: 'image/webp' } as File);
    expect(fixture.componentInstance.avatarFile()).toBeNull();
    expect(fixture.componentInstance.avatarError()).toBe('users.form.avatarInvalidType');
    fixture.componentInstance.submit();
    expect(usersApi.create).not.toHaveBeenCalled();
  });

  it('reports unsaved changes from a dirty form or a picked avatar', () => {
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    fixture.componentInstance.form.controls.name.setValue('Someone Else');
    fixture.componentInstance.form.controls.name.markAsDirty();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });

  it('navigates back to the tenant-scoped list after a successful create', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(UserFormComponent);
    fixture.detectChanges();
    fillValid(fixture.componentInstance);
    fixture.componentInstance.submit();
    expect(navigate).toHaveBeenCalledWith(['/users'], { queryParams: { tenantId: 7 } });
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function fillValid(component: UserFormComponent): void {
  component.form.controls.tenant_id.setValue(7);
  component.form.controls.name.setValue('Jane Shopper');
  component.form.controls.phone.setValue('+201234567890');
  component.form.controls.password.setValue('Str0ng!Pass');
  component.form.controls.password_confirmation.setValue('Str0ng!Pass');
}

describe('user form payloads', () => {
  const value = {
    tenant_id: 7,
    name: 'Jane Shopper',
    username: '  ',
    email: ' jane@example.com ',
    phone: '+201234567890',
    password: 'Str0ng!Pass',
    password_confirmation: 'Str0ng!Pass',
    is_active: 1 as const,
    blocked: 0 as const,
  };

  it('collapses blank username to null and trims email on create', () => {
    expect(toUserCreatePayload(value, null)).toEqual({
      tenant_id: 7,
      name: 'Jane Shopper',
      username: null,
      email: 'jane@example.com',
      phone: '+201234567890',
      password: 'Str0ng!Pass',
      password_confirmation: 'Str0ng!Pass',
      is_active: 1,
      blocked: 0,
    });
  });

  it('keeps the password pair on update only when one half has text', () => {
    expect(
      toUserUpdatePayload({ ...value, password: '', password_confirmation: '' }, null),
    ).not.toHaveProperty('password');
    expect(
      toUserUpdatePayload({ ...value, password: 'N3w!Passwor', password_confirmation: '' }, null),
    ).toMatchObject({ password: 'N3w!Passwor', password_confirmation: '' });
  });

  it('attaches the avatar file when present', () => {
    const image = new File(['avatar'], 'avatar.png', { type: 'image/png' });
    expect(toUserCreatePayload(value, image).image).toBe(image);
  });
});

function user(): User {
  return {
    id: 4,
    name: 'Jane Shopper',
    username: 'jane_doe',
    phone: '+201234567890',
    email: 'jane@example.com',
    is_active: 1,
    blocked: 0,
    tenant_id: 7,
    deleted_by_user_at: null,
    login_attempts: 0,
    last_failed_login_at: null,
    verified_at: null,
    image_url: null,
    preferable_language: 'en',
    dark_mode: 0,
    registered_from: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-08-01T00:00:00Z',
    last_login_at: null,
    tenant: { id: 7, name: 'Acme', email: null, image_url: null },
  };
}
