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

    // The map cannot produce an out-of-range point; the no-key manual
    // fallback can, so the pair is range-checked as one value.
    component.form.controls.location.setValue({ latitude: 90, longitude: -180 });
    expect(component.form.controls.location.valid).toBe(true);

    component.form.controls.location.setValue({ latitude: 90.1, longitude: -180.1 });
    component.form.controls.location.markAsTouched();
    component.submit();

    expect(component.form.controls.location.hasError('latLngRange')).toBe(true);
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

  it('shows the FR-028 write-only hint on both phone and email', () => {
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    expect(text()).toContain('tenantBranches.form.hints.writeOnly');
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
    expect(value.en.address).toBe('12 Main St');
    expect(value.ar.address).toBe('شارع رئيسي');
    expect(value.en.label).toBe('Main Store');
    expect(value.location).toEqual({ latitude: 30.0444, longitude: 31.2357 });
  });

  it('reads translations from the locale-keyed map, not a list', () => {
    paramMap$.next(convertToParamMap({ id: '4' }));
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    // The platform emits getTranslationsArray() - an object keyed by locale.
    // Treating it as an array silently yields blank names (or throws).
    expect(Array.isArray(branchDetail().translations)).toBe(false);
    expect(fixture.componentInstance.form.getRawValue().ar.name).toBe(
      'متجر وسط المدينة',
    );
  });

  it('omits phone and email from the update payload when the operator did not type in them', () => {
    paramMap$.next(convertToParamMap({ id: '4' }));
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidEdit(component);
    component.submit();

    // B-001: the platform never returns them, so a blank field means "unknown",
    // not "empty" - sending null would erase a stored value (FR-028).
    const [, payload] = branchesApi.update.mock.calls[0] as [number, Record<string, unknown>];
    expect('phone' in payload).toBe(false);
    expect('email' in payload).toBe(false);
  });

  it('sends phone and email on update once the operator edits them', () => {
    paramMap$.next(convertToParamMap({ id: '4' }));
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidEdit(component);
    component.form.controls.phone.setValue('+201111111111');
    component.form.controls.phone.markAsDirty();
    component.submit();

    const [, payload] = branchesApi.update.mock.calls[0] as [number, Record<string, unknown>];
    expect(payload['phone']).toBe('+201111111111');
    expect('email' in payload).toBe(false);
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
          en: { address: '12 Main St', label: 'Main Store' },
          ar: { address: 'شارع رئيسي', label: null },
          latitude: 30.0444,
          longitude: 31.2357,
        },
        phone: '+201234567890',
        email: 'downtown@acme.com',
      },
      expect.objectContaining({ context: expect.any(HttpContext) }),
    );
  });

  it('prefills both locale addresses from a reverse-geocoded pin', () => {
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    component.applyGeocodedAddresses({
      en: '7 Haret Abou Qedra, Abdeen, Cairo',
      ar: 'حارة أبو قدرة، عابدين، القاهرة',
    });

    const value = component.form.getRawValue();
    expect(value.en.address).toBe('7 Haret Abou Qedra, Abdeen, Cairo');
    expect(value.ar.address).toBe('حارة أبو قدرة، عابدين، القاهرة');
    // Marked dirty so the operator sees it as an edit they can still change.
    expect(component.form.get('en.address')?.dirty).toBe(true);
  });

  it('leaves a locale address untouched when geocoding could not resolve it', () => {
    fixture = TestBed.createComponent(TenantBranchFormComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    fillValidCreate(component);
    component.applyGeocodedAddresses({ en: 'Somewhere else' });

    const value = component.form.getRawValue();
    expect(value.en.address).toBe('Somewhere else');
    expect(value.ar.address).toBe('شارع رئيسي');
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
    en: { name: 'Downtown Store', address: '12 Main St', label: 'Main Store' },
    ar: {
      name: 'متجر وسط المدينة',
      address: 'شارع رئيسي',
      label: '',
    },
    tenant_id: options.tenantId ?? 7,
    location: { latitude: 30.0444, longitude: 31.2357 },
    phone: '+201234567890',
    email: 'downtown@acme.com',
  });
}

function fillValidEdit(component: TenantBranchFormComponent): void {
  component.form.patchValue({
    en: { name: 'Downtown Store', address: '12 Main St', label: 'Main Store' },
    ar: {
      name: 'متجر وسط المدينة',
      address: 'شارع رئيسي',
      label: '',
    },
    location: { latitude: 30.0444, longitude: 31.2357 },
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
      label: 'Main Store',
      translations: {
        en: { address: '12 Main St', label: 'Main Store' },
        ar: { address: 'شارع رئيسي', label: null },
      },
      latitude: '30.0444',
      longitude: '31.2357',
      type: null,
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
    translations: {
      en: { name: 'Downtown Store', slug: 'downtown-store' },
      ar: {
        name: 'متجر وسط المدينة',
        slug: 'متجر-وسط-المدينة',
      },
    },
  } as const;
}
