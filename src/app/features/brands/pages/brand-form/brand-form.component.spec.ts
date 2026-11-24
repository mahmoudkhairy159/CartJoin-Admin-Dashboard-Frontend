import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { Brand } from '@domain/models/brand.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { BrandsApiService } from '../../services/brands-api.service';
import { BrandFormComponent } from './brand-form.component';
import { BrandFormValue, toBrandCreatePayload, toBrandUpdatePayload } from './brand-form-payload';

describe('brand-form payload', () => {
  it('keeps tenant_id on create and strips it on update', () => {
    const value = formValue();

    expect(toBrandCreatePayload(value, null).tenant_id).toBe(3);
    expect(toBrandUpdatePayload(value, null)).not.toHaveProperty('tenant_id');
  });

  it('never carries a slug key on either payload', () => {
    const value = formValue();

    expect(toBrandCreatePayload(value, null).en).not.toHaveProperty('slug');
    expect(toBrandUpdatePayload(value, null).ar).not.toHaveProperty('slug');
  });

  it('trims names, collapses blank optionals to null, and nulls a blank website', () => {
    const payload = toBrandCreatePayload(
      { ...formValue(), en: { name: '  Nike  ', description: '   ' }, website_url: '   ' },
      null,
    );

    expect(payload.en.name).toBe('Nike');
    expect(payload.en.description).toBeNull();
    expect(payload.website_url).toBeNull();
    expect(payload.is_active).toBe(1);
  });

  it('carries the image onto both payloads', () => {
    const image = new File(['x'], 'logo.png', { type: 'image/png' });
    expect(toBrandCreatePayload(formValue(), image).image).toBe(image);
    expect(toBrandUpdatePayload(formValue(), image).image).toBe(image);
  });
});

describe('BrandFormComponent', () => {
  let fixture: ComponentFixture<BrandFormComponent>;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let brandsApi: {
    show: ReturnType<typeof vi.fn>;
    createRecord: ReturnType<typeof vi.fn>;
    updateRecord: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    params$ = new BehaviorSubject(convertToParamMap({}));
    brandsApi = {
      show: vi.fn(() => of(record())),
      createRecord: vi.fn(() => of(undefined)),
      updateRecord: vi.fn(() => of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [BrandFormComponent],
      providers: [
        provideRouter([{ path: 'brands', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: BrandsApiService, useValue: brandsApi },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(tenantPage()) } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: params$.asObservable(),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    }).compileComponents();
  });

  it('prefills the tenant from the query param in create mode without a request', () => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: {
        paramMap: params$.asObservable(),
        snapshot: { queryParamMap: convertToParamMap({ tenantId: '7' }) },
      },
    });
    fixture = TestBed.createComponent(BrandFormComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.form.controls.tenant_id.value).toBe(7);
    expect(brandsApi.show).not.toHaveBeenCalled();
  });

  it('patches the edit form from translations and shows the fixed slugs read-only', () => {
    params$.next(convertToParamMap({ id: '7' }));
    fixture = TestBed.createComponent(BrandFormComponent);
    fixture.detectChanges();

    expect(brandsApi.show).toHaveBeenCalledWith(7);
    expect(fixture.componentInstance.form.controls.en.controls.name.value).toBe('Nike');
    expect(fixture.componentInstance.form.controls.ar.controls.name.value).toBe('نايكي');
    expect(fixture.componentInstance.form.controls.website_url.value).toBe('https://nike.com');
    expect(fixture.componentInstance.currentSlugs()).toEqual({ en: 'nike', ar: 'nike-ar' });
    expect(fixture.componentInstance.existingTenantLabel()).toBe('Acme');
  });

  it('renders not-found on a 404 show', () => {
    brandsApi.show.mockReturnValueOnce(throwError(() => ({ statusCode: 404 })));
    params$.next(convertToParamMap({ id: '99' }));
    fixture = TestBed.createComponent(BrandFormComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  it('requires both locales for name', () => {
    fixture = TestBed.createComponent(BrandFormComponent);
    fixture.detectChanges();

    const form = fixture.componentInstance.form;
    form.controls.en.controls.name.setValue('');
    form.controls.ar.controls.name.setValue('');
    expect(form.invalid).toBe(true);
  });

  it('rejects a scheme-less website client-side (Laravel url rule requires a scheme)', () => {
    fixture = TestBed.createComponent(BrandFormComponent);
    fixture.detectChanges();

    const control = fixture.componentInstance.form.controls.website_url;
    control.setValue('nike.com');
    expect(control.invalid).toBe(true);
    control.setValue('https://nike.com');
    expect(control.valid).toBe(true);
    control.setValue('');
    expect(control.valid).toBe(true);
  });

  it('rejects an SVG client-side before any request', () => {
    fixture = TestBed.createComponent(BrandFormComponent);
    fixture.detectChanges();

    const svg = new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' });
    fixture.componentInstance.onImageFile(svg);
    expect(fixture.componentInstance.imageFile()).toBeNull();
    expect(fixture.componentInstance.imageError()).toBe('brands.form.imageInvalidType');
  });

  it('submits a create payload with tenant_id and no slug, then navigates back', () => {
    fixture = TestBed.createComponent(BrandFormComponent);
    fixture.detectChanges();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const form = fixture.componentInstance.form;
    form.controls.tenant_id.setValue(3);
    form.controls.en.controls.name.setValue('Nike');
    form.controls.ar.controls.name.setValue('نايكي');
    fixture.componentInstance.submit();

    expect(brandsApi.createRecord).toHaveBeenCalledWith(
      expect.objectContaining({ tenant_id: 3 }),
      expect.anything(),
    );
    const payload = brandsApi.createRecord.mock.calls[0]![0] as Record<string, unknown>;
    expect(payload['en']).not.toHaveProperty('slug');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/brands']);
  });

  it('submits an update payload without tenant_id', () => {
    params$.next(convertToParamMap({ id: '7' }));
    fixture = TestBed.createComponent(BrandFormComponent);
    fixture.detectChanges();

    fixture.componentInstance.submit();
    expect(brandsApi.updateRecord).toHaveBeenCalledWith(
      7,
      expect.not.objectContaining({ tenant_id: expect.anything() }),
      expect.anything(),
    );
  });

  it('reports unsaved changes for a dirty form or a chosen file', () => {
    fixture = TestBed.createComponent(BrandFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);

    fixture.componentInstance.form.controls.en.controls.name.setValue('X');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);

    fixture.componentInstance.form.markAsPristine();
    fixture.componentInstance.onImageFile(new File(['x'], 'logo.png', { type: 'image/png' }));
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });

  it('maps a 422 on ar.name into the Arabic tab control', () => {
    fixture = TestBed.createComponent(BrandFormComponent);
    fixture.detectChanges();

    brandsApi.createRecord.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 422,
        message: 'invalid',
        errors: { 'ar.name': ['The ar.name field is required.'] },
      })),
    );

    const form = fixture.componentInstance.form;
    form.controls.tenant_id.setValue(3);
    form.controls.en.controls.name.setValue('Nike');
    form.controls.ar.controls.name.setValue('نايكي');
    fixture.componentInstance.submit();

    expect(form.controls.ar.controls.name.errors?.['api']).toBe('The ar.name field is required.');
  });
});

function formValue(): BrandFormValue {
  return {
    tenant_id: 3,
    en: { name: 'Nike', description: 'Sportswear' },
    ar: { name: 'نايكي', description: '' },
    website_url: 'https://nike.com',
    sort_order: 1,
    is_active: true,
  };
}

function record(): Brand {
  return {
    id: 7,
    name: 'Nike',
    slug: 'nike',
    description: 'Sportswear',
    image_url: null,
    website_url: 'https://nike.com',
    sort_order: 1,
    tenant_id: 3,
    is_active: 1,
    updated_at: '2026-08-01T10:00:00+00:00',
    created_at: '2026-08-01T10:00:00+00:00',
    translations: {
      en: { name: 'Nike', slug: 'nike', description: 'Sportswear' },
      ar: { name: 'نايكي', slug: 'nike-ar', description: null },
    },
  };
}

function tenantPage() {
  return {
    items: [{ id: 3, name: 'Acme' }],
    pagination: {
      total: 1,
      per_page: 10,
      current_page: 1,
      last_page: 1,
      from: 1,
      to: 1,
    },
  };
}
