import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpContext } from '@angular/common/http';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ApiError } from '@core/models/api-error.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { TenantBranchesApiService } from '../../services/tenant-branches-api.service';
import { TenantBranchFormComponent } from './tenant-branch-form.component';

describe('TenantBranchFormComponent', () => {
  let fixture: ComponentFixture<TenantBranchFormComponent>;
  let branchesApi: {
    show: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let tenantsApi: {
    listDropdown: ReturnType<typeof vi.fn>;
  };
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let queryParamMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({}));
    queryParamMap$ = new BehaviorSubject(convertToParamMap({}));
    branchesApi = {
      show: vi.fn(() => of(branchDetail())),
      create: vi.fn(() => of(undefined)),
      update: vi.fn(() => of(undefined)),
    };
    tenantsApi = {
      listDropdown: vi.fn(() =>
        of({
          items: [{ id: 7, name: 'Acme Storefront', image_url: null }],
          pagination: {
            total: 1,
            per_page: 100,
            current_page: 1,
            last_page: 1,
            from: 1,
            to: 1,
          },
        }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [TenantBranchFormComponent],
      providers: [
        provideRouter([{ path: 'tenant-branches', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: TenantBranchesApiService, useValue: branchesApi },
        { provide: TenantsApiService, useValue: tenantsApi },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            queryParamMap: queryParamMap$.asObservable(),
            snapshot: { paramMap: paramMap$.value, queryParamMap: queryParamMap$.value },
          },
        },
      ],
    }).compileComponents();
  });

  it('requires the owning-tenant selector on create and omits it on edit (FR-022)', () => {
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    expect(query('[data-testid="branch-tenant-id"]')).not.toBeNull();
    expect(fixture.componentInstance.form.controls.tenant_id.hasError('required')).toBe(true);

    paramMap$.next(convertToParamMap({ id: '4' }));
    fixture.detectChanges();

    expect(query('[data-testid="branch-tenant-id"]')).toBeNull();
    expect(query('[data-testid="branch-owning-tenant-readonly"]')).not.toBeNull();
  });

  it('pre-selects and fixes the owning tenant when reached from a tenant Branches tab (FR-032)', () => {
    queryParamMap$.next(convertToParamMap({ tenantId: '7' }));
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.form.controls.tenant_id.getRawValue()).toBe(7);
    expect(component.form.controls.tenant_id.disabled).toBe(true);

    fillValidCreate(component, { tenantId: 9 });
    component.submit();

    expect(branchesApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ tenant_id: 7 }),
      expect.objectContaining({ context: expect.any(HttpContext) }),
    );
  });

  it('validates each locale name as required before submit', () => {
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidCreate(component);
    component.form.get('ar.name')?.setValue('');
    component.submit();

    expect(component.form.get('ar.name')?.hasError('required')).toBe(true);
    expect(branchesApi.create).not.toHaveBeenCalled();
  });

  it('accepts coordinates at exactly ±90 / ±180 and rejects beyond', () => {
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidCreate(component);

    component.form.controls.address.controls.latitude.setValue(90);
    component.form.controls.address.controls.longitude.setValue(-180);
    expect(component.form.controls.address.controls.latitude.valid).toBe(true);
    expect(component.form.controls.address.controls.longitude.valid).toBe(true);

    component.form.controls.address.controls.latitude.setValue(90.1);
    component.form.controls.address.controls.longitude.setValue(-180.1);
    component.form.controls.address.controls.latitude.markAsTouched();
    component.form.controls.address.controls.longitude.markAsTouched();
    component.submit();

    expect(component.form.controls.address.controls.latitude.hasError('max')).toBe(true);
    expect(component.form.controls.address.controls.longitude.hasError('min')).toBe(true);
    expect(branchesApi.create).not.toHaveBeenCalled();
  });

  it('rejects a phone that does not match E.164 before any request', () => {
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidCreate(component);
    component.form.controls.phone.setValue('201234567890');
    component.submit();

    expect(component.form.controls.phone.hasError('e164')).toBe(true);
    expect(branchesApi.create).not.toHaveBeenCalled();
  });

  it('shows the FR-028 not-returned hint on both phone and email', () => {
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenantBranches.form.hints.notReturned');
    expect(query('[data-testid="branch-phone"]')).not.toBeNull();
    expect(query('[data-testid="branch-email"]')).not.toBeNull();
  });

  it('pre-fills the edit form from the detail translations', () => {
    paramMap$.next(convertToParamMap({ id: '4' }));
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    const value = fixture.componentInstance.form.getRawValue();
    expect(value.en.name).toBe('Downtown Store');
    expect(value.ar.name).toBe('متجر وسط المدينة');
    expect(value.address.address).toBe('12 Main St');
    expect(value.address.latitude).toBe(30.0444);
    expect(value.address.longitude).toBe(31.2357);
  });

  it('strips tenant_id from the update payload even when the control holds a stale value', () => {
    paramMap$.next(convertToParamMap({ id: '4' }));
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidEdit(component);
    component.form.controls.tenant_id.enable({ emitEvent: false });
    component.form.controls.tenant_id.setValue(99);
    component.submit();

    expect(branchesApi.update).toHaveBeenCalledWith(
      4,
      expect.not.objectContaining({ tenant_id: expect.anything() }),
      expect.objectContaining({ context: expect.any(HttpContext) }),
    );
  });

  it('submits create with the owning tenant and both locale names', () => {
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidCreate(component);
    component.submit();

    expect(branchesApi.create).toHaveBeenCalledWith(
      {
        tenant_id: 7,
        en: { name: 'Downtown Store' },
        ar: { name: 'متجر وسط المدينة' },
        address: {
          address: '12 Main St',
          latitude: 30.0444,
          longitude: 31.2357,
        },
        phone: '+201234567890',
        email: 'downtown@acme.com',
      },
      expect.objectContaining({ context: expect.any(HttpContext) }),
    );
  });

  it('maps a per-locale duplicate-name 422 onto the correct locale field', () => {
    const error: ApiError = {
      statusCode: 422,
      message: 'Invalid',
      errors: {
        'en.name': ['The en.name has already been taken.'],
        'ar.name': ['The ar.name has already been taken.'],
      },
    };
    branchesApi.create.mockReturnValueOnce(throwError(() => error));
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();
    fillValidCreate(fixture.componentInstance);

    fixture.componentInstance.submit();

    const form = fixture.componentInstance.form;
    expect(form.get('en.name')?.getError('api')).toBe('The en.name has already been taken.');
    expect(form.get('ar.name')?.getError('api')).toBe('The ar.name has already been taken.');
  });

  it('reports unsaved changes only while the form is dirty', () => {
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.hasUnsavedChanges()).toBe(false);

    component.form.get('en.name')?.setValue('Changed Name');
    component.form.get('en.name')?.markAsDirty();
    expect(component.hasUnsavedChanges()).toBe(true);

    component.form.markAsPristine();
    expect(component.hasUnsavedChanges()).toBe(false);
  });

  function query(selector: string): Element | null {
    return fixture.nativeElement.querySelector(selector) as Element | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});

function fillValidCreate(
  component: TenantBranchFormComponent,
  options: { tenantId?: number } = {},
): void {
  component.form.patchValue({
    en: { name: 'Downtown Store' },
    ar: { name: 'متجر وسط المدينة' },
    tenant_id: options.tenantId ?? 7,
    address: {
      address: '12 Main St',
      latitude: 30.0444,
      longitude: 31.2357,
    },
    phone: '+201234567890',
    email: 'downtown@acme.com',
  });
}

function fillValidEdit(component: TenantBranchFormComponent): void {
  component.form.patchValue({
    en: { name: 'Downtown Store' },
    ar: { name: 'متجر وسط المدينة' },
    address: {
      address: '12 Main St',
      latitude: 30.0444,
      longitude: 31.2357,
    },
    phone: '',
    email: '',
  });
}

function branchDetail() {
  return {
    id: 4,
    tenant_id: 7,
    name: 'Downtown Store',
    slug: 'downtown-store',
    address: {
      id: 11,
      tenant_id: 7,
      branch_id: 4,
      address: '12 Main St',
      latitude: 30.0444,
      longitude: 31.2357,
      type: null,
      label: null,
      phone: null,
      city_id: null,
      state_id: null,
      country_id: null,
      postal_code: null,
      created_at: '2026-08-01T09:12:44+00:00',
      updated_at: '2026-08-01T09:12:44+00:00',
    },
    tenant: {
      id: 7,
      name: 'Acme Storefront',
      slug: 'acme-storefront',
      email: 'ops@acme.com',
      phone: '+201234567890',
      image_url: null,
    },
    created_by: null,
    updated_by: null,
    translations: [
      { locale: 'en', name: 'Downtown Store', slug: 'downtown-store' },
      { locale: 'ar', name: 'متجر وسط المدينة', slug: 'متجر-وسط-المدينة' },
    ],
  } as const;
}
