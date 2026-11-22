import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpContext } from '@angular/common/http';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { SessionStore } from '@core/auth/session.store';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { CommercialApiService } from '@features/billing/commercial-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TENANT_LOGO_MAX_BYTES } from '@shared/validators/tenant.validators';
import { TenantsApiService } from '../../services/tenants-api.service';
import { TenantFormComponent } from './tenant-form.component';

describe('TenantFormComponent', () => {
  let fixture: ComponentFixture<TenantFormComponent>;
  let tenantsApi: {
    show: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({}));
    tenantsApi = {
      show: vi.fn(() => of(tenantDetail())),
      create: vi.fn(() => of(undefined)),
      update: vi.fn(() => of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [TenantFormComponent],
      providers: [
        provideRouter([{ path: 'tenants', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantsApiService, useValue: tenantsApi },
        { provide: CommercialApiService, useValue: { plans: () => of(undefined) } },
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

  it('validates each locale name as required before submit', () => {
    fixture = TestBed.createComponent(TenantFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidCreate(component);
    component.form.get('ar.name')?.setValue('');
    component.submit();

    expect(component.form.get('ar.name')?.hasError('required')).toBe(true);
    expect(tenantsApi.create).not.toHaveBeenCalled();
  });

  it('rejects a phone that does not match E.164 before any request', () => {
    fixture = TestBed.createComponent(TenantFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidCreate(component);
    // Dashes fail the digit-only E.164 pattern; plain 10-14 digit local
    // numbers are accepted since the phone-first accounts change.
    component.form.controls.phone.setValue('01-00-10');
    component.submit();

    expect(component.form.controls.phone.hasError('e164')).toBe(true);
    expect(tenantsApi.create).not.toHaveBeenCalled();
  });

  it('shows the code field on create and omits it entirely on edit', () => {
    fixture = TestBed.createComponent(TenantFormComponent);
    fixture.detectChanges();

    expect(query('[data-testid="tenant-code"]')).not.toBeNull();

    paramMap$.next(convertToParamMap({ id: '7' }));
    fixture.detectChanges();

    expect(query('[data-testid="tenant-code"]')).toBeNull();
  });

  it('pre-fills the edit form from the detail translations, including both locale names (R-002)', () => {
    paramMap$.next(convertToParamMap({ id: '7' }));
    fixture = TestBed.createComponent(TenantFormComponent);
    fixture.detectChanges();

    const value = fixture.componentInstance.form.getRawValue();
    expect(value.en.name).toBe('Acme Storefront');
    expect(value.ar.name).toBe('أكمي');
    expect(value.type).toBe(TenantTypeEnum.WHOLESALER);
    expect(value.is_active).toBe(1);
    expect(value.email).toBe('ops@acme.com');
    expect(value.phone).toBe('+201234567890');
  });

  it('submits create with both locale names and is_active as 0|1', () => {
    fixture = TestBed.createComponent(TenantFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidCreate(component);
    component.form.controls.is_active.setValue(0);
    component.submit();

    expect(tenantsApi.create).toHaveBeenCalledWith(
      {
        en: { name: 'Acme Storefront' },
        ar: { name: 'أكمي' },
        code: 'acme-01',
        type: TenantTypeEnum.WHOLESALER,
        is_active: 0,
        email: 'ops@acme.com',
        phone: '+201234567890',
      },
      expect.objectContaining({ context: expect.any(HttpContext) }),
    );
  });

  it('strips code from the update payload even when the control holds a stale value', () => {
    paramMap$.next(convertToParamMap({ id: '7' }));
    fixture = TestBed.createComponent(TenantFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidEdit(component);
    component.form.controls.code.setValue('stale-code');
    component.submit();

    expect(tenantsApi.update).toHaveBeenCalledWith(
      7,
      expect.not.objectContaining({ code: expect.anything() }),
      expect.objectContaining({ context: expect.any(HttpContext) }),
    );
  });

  it('rejects a logo one byte over the tenant limit before any request', () => {
    fixture = TestBed.createComponent(TenantFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidCreate(component);
    component.onLogoFile(logoFile(TENANT_LOGO_MAX_BYTES + 1));
    component.submit();

    expect(component.logoError()).toBe('tenants.logo.tooLarge');
    expect(component.logoFile()).toBeNull();
    expect(tenantsApi.create).not.toHaveBeenCalled();
  });

  it('accepts a logo exactly at the tenant limit of 15,360,000 bytes', () => {
    fixture = TestBed.createComponent(TenantFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidCreate(component);
    component.onLogoFile(logoFile(TENANT_LOGO_MAX_BYTES));

    expect(component.logoError()).toBeNull();
    expect(component.logoFile()).toBeInstanceOf(File);
  });

  it('enforces the tenant logo limit, not the admin avatar limit of 5,120,000 bytes', () => {
    fixture = TestBed.createComponent(TenantFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidCreate(component);
    // 10 MB: over the admin avatar ceiling, well under the tenant one.
    component.onLogoFile(logoFile(10_485_760));

    expect(component.logoError()).toBeNull();
    expect(component.logoFile()).toBeInstanceOf(File);
  });

  it('maps 422 errors onto phone, email, type and both locale names', () => {
    const error: ApiError = {
      statusCode: 422,
      message: 'Invalid',
      errors: {
        phone: ['Phone is already taken.'],
        email: ['Email is already taken.'],
        type: ['The selected type is invalid.'],
        'en.name': ['The en.name field is required.'],
        'ar.name': ['The ar.name field is required.'],
      },
    };
    tenantsApi.create.mockReturnValueOnce(throwError(() => error));
    fixture = TestBed.createComponent(TenantFormComponent);
    fixture.detectChanges();
    fillValidCreate(fixture.componentInstance);

    fixture.componentInstance.submit();

    const form = fixture.componentInstance.form;
    expect(form.controls.phone.getError('api')).toBe('Phone is already taken.');
    expect(form.controls.email.getError('api')).toBe('Email is already taken.');
    expect(form.controls.type.getError('api')).toBe('The selected type is invalid.');
    expect(form.get('en.name')?.getError('api')).toBe('The en.name field is required.');
    expect(form.get('ar.name')?.getError('api')).toBe('The ar.name field is required.');
  });

  it('renders a forbidden create refusal inline without clearing the input', () => {
    tenantsApi.create.mockImplementationOnce(
      (_payload: unknown, options: { context: HttpContext }) => {
        expect(options.context.get(SKIP_FORBIDDEN_TOAST)).toBe(true);
        return throwError(() => forbidden('You are not allowed to create tenants.'));
      },
    );
    const session = authenticatedSession();
    fixture = TestBed.createComponent(TenantFormComponent);
    fixture.detectChanges();
    fillValidCreate(fixture.componentInstance);
    fixture.componentInstance.form.get('en.name')?.setValue('Forbidden Attempt');
    fixture.componentInstance.form.get('en.name')?.markAsDirty();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    fixture.componentInstance.submit();
    fixture.detectChanges();

    expect(fixture.componentInstance.formError()).toBe('You are not allowed to create tenants.');
    expect(fixture.componentInstance.form.get('en.name')?.value).toBe('Forbidden Attempt');
    expect(navigate).not.toHaveBeenCalled();
    expect(session.isAuthenticated()).toBe(true);
  });

  it('reports unsaved changes only while the form is dirty or a logo is chosen', () => {
    fixture = TestBed.createComponent(TenantFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.hasUnsavedChanges()).toBe(false);

    component.form.get('en.name')?.setValue('Changed Name');
    component.form.get('en.name')?.markAsDirty();
    expect(component.hasUnsavedChanges()).toBe(true);

    component.form.markAsPristine();
    expect(component.hasUnsavedChanges()).toBe(false);

    component.onLogoFile(logoFile(1024));
    expect(component.hasUnsavedChanges()).toBe(true);
  });

  function query(selector: string): Element | null {
    return fixture.nativeElement.querySelector(selector) as Element | null;
  }
});

function fillValidCreate(component: TenantFormComponent): void {
  component.form.patchValue({
    en: { name: 'Acme Storefront' },
    ar: { name: 'أكمي' },
    code: 'acme-01',
    type: TenantTypeEnum.WHOLESALER,
    is_active: 1,
    email: 'ops@acme.com',
    phone: '+201234567890',
  });
}

function fillValidEdit(component: TenantFormComponent): void {
  component.form.patchValue({
    en: { name: 'Acme Storefront' },
    ar: { name: 'أكمي' },
    type: TenantTypeEnum.WHOLESALER,
    is_active: 1,
    email: 'ops@acme.com',
    phone: '+201234567890',
  });
}

function logoFile(size: number): File {
  return new File([new ArrayBuffer(size)], 'logo.png', { type: 'image/png' });
}

function forbidden(message: string): ApiError {
  return { statusCode: 403, message };
}

function tenantDetail() {
  return {
    id: 7,
    code: 'acme-01',
    type: TenantTypeEnum.WHOLESALER,
    is_active: 1,
    image_url: null,
    name: 'Acme Storefront',
    slug: 'acme-storefront',
    created_at: '2026-08-01T09:12:44+00:00',
    users_count: 4,
    email: 'ops@acme.com',
    phone: '+201234567890',
    updated_at: '2026-08-02T09:12:44+00:00',
    translations: [
      { locale: 'en', name: 'Acme Storefront', slug: 'acme-storefront' },
      { locale: 'ar', name: 'أكمي', slug: 'اكمی' },
    ],
  } as const;
}

function authenticatedSession(): SessionStore {
  const session = TestBed.inject(SessionStore);
  session.setCredential({
    token: 'token',
    expiresAt: Date.now() + 60_000,
    refreshableUntil: Date.now() + 60_000,
  });
  return session;
}
