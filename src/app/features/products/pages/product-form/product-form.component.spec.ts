import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { Product } from '@domain/models/product.model';
import { CategoriesApiService } from '@features/categories/services/categories-api.service';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { ProductsApiService } from '../../services/products-api.service';
import { ProductFormComponent } from './product-form.component';
import {
  ProductFormValue,
  toProductCreatePayload,
  toProductUpdatePayload,
} from './product-form-payload';

describe('product-form payload', () => {
  it('keeps tenant_id on create and strips it on update', () => {
    const value = formValue();

    expect(toProductCreatePayload(value).tenant_id).toBe(7);
    expect(toProductUpdatePayload(value)).not.toHaveProperty('tenant_id');
  });

  it('serializes translatables as locale-keyed objects and omits blank optionals', () => {
    const payload = toProductCreatePayload({
      ...formValue(),
      sku: '   ',
      slug: '',
      en: { name: '  Acme Widget  ', slug: '', description: 'Nice product' },
    });

    expect(payload.en).toEqual({ name: 'Acme Widget', description: 'Nice product' });
    expect(payload.sku).toBeUndefined();
    expect(payload.slug).toBeUndefined();
    expect(payload.ar).toEqual({ name: 'ويدجت أكمي' });
  });

  it('sends categories only when chosen on create, and always on update so a clear sticks', () => {
    expect(toProductCreatePayload(formValue()).categories).toBeUndefined();
    expect(toProductCreatePayload({ ...formValue(), categories: [12, 9] }).categories).toEqual([
      12, 9,
    ]);
    expect(toProductUpdatePayload(formValue()).categories).toEqual([]);
  });

  it('carries the enum selects when chosen', () => {
    const payload = toProductUpdatePayload(formValue());

    expect(payload.type).toBe(1);
    expect(payload.status).toBe(2);
    expect(payload.weight_unit).toBe(2);
  });
});

describe('ProductFormComponent', () => {
  let fixture: ComponentFixture<ProductFormComponent>;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let productsApi: {
    show: ReturnType<typeof vi.fn>;
    createRecord: ReturnType<typeof vi.fn>;
    updateRecord: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    params$ = new BehaviorSubject(convertToParamMap({}));
    productsApi = {
      show: vi.fn(() => of(record())),
      createRecord: vi.fn(() => of(undefined)),
      updateRecord: vi.fn(() => of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [ProductFormComponent],
      providers: [
        provideRouter([{ path: 'products', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        { provide: ProductsApiService, useValue: productsApi },
        { provide: TenantsApiService, useValue: { listDropdown: () => of(tenantPage()) } },
        { provide: CategoriesApiService, useValue: { dropdownSource: () => of(tenantPage()) } },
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
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.form.controls.tenant_id.value).toBe(7);
    expect(productsApi.show).not.toHaveBeenCalled();
    // Enum defaults match the DB defaults.
    expect(fixture.componentInstance.form.controls.type.value).toBe(1);
    expect(fixture.componentInstance.form.controls.status.value).toBe(1);
    expect(fixture.componentInstance.form.controls.weight_unit.value).toBe(2);
  });

  it('patches the edit form from translations, never projections', () => {
    params$.next(convertToParamMap({ id: '91' }));
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();

    expect(productsApi.show).toHaveBeenCalledWith(91);
    expect(fixture.componentInstance.form.controls.en.controls.name.value).toBe('Acme Widget');
    expect(fixture.componentInstance.form.controls.ar.controls.name.value).toBe('ويدجت أكمي');
    // PROD-OPEN-3: the complete category set hydrates the picker.
    expect(fixture.componentInstance.form.controls.categories.value).toEqual([12]);
    expect(fixture.componentInstance.form.controls.sku.value).toBe('ACME-001');
    expect(fixture.componentInstance.existingTenantLabel()).toBe('Acme Store');
  });

  it('loads the current cover and restores it when a replacement is removed', () => {
    productsApi.show.mockReturnValueOnce(of({ ...record(), image_url: '/saved-cover.png' }));
    params$.next(convertToParamMap({ id: '91' }));
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.coverPreviews()).toEqual(['/saved-cover.png']);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:replacement');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    fixture.componentInstance.selectCoverFiles([
      new File(['image'], 'cover.png', { type: 'image/png' }),
    ]);
    expect(fixture.componentInstance.coverPreviews()).toEqual(['blob:replacement']);
    fixture.componentInstance.clearSelectedImage();
    expect(fixture.componentInstance.coverPreviews()).toEqual(['/saved-cover.png']);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:replacement');
    vi.restoreAllMocks();
  });

  it('keeps the embedded category name after the form writes its ids again', () => {
    params$.next(convertToParamMap({ id: '91' }));
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();
    fixture.componentInstance.form.controls.categories.setValue([12]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.entity-multi-picker__chip bdi')?.textContent).toBe(
      'Widgets',
    );
  });

  it('resolves a category name from the existing lookup when the record omits it', async () => {
    productsApi.show.mockReturnValueOnce(
      of({ ...record(), categories: [{ id: 12, name: null, primary: true }] }),
    );
    TestBed.overrideProvider(CategoriesApiService, {
      useValue: {
        dropdownSource: () => of({ ...tenantPage(), items: [{ id: 12, name: 'Shop supplies' }] }),
      },
    });
    params$.next(convertToParamMap({ id: '91' }));
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    fixture.componentInstance.form.controls.categories.setValue([12]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.entity-multi-picker__chip bdi')?.textContent).toBe(
      'Shop supplies',
    );
  });

  it('renders not-found on a 404 show', () => {
    productsApi.show.mockReturnValueOnce(throwError(() => ({ statusCode: 404 })));
    params$.next(convertToParamMap({ id: '99' }));
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  it('requires both locale names client-side (blank name is a server 500)', () => {
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();

    const form = fixture.componentInstance.form;
    form.controls.tenant_id.setValue(7);
    form.controls.en.controls.name.setValue('');
    form.controls.ar.controls.name.setValue('');
    expect(form.invalid).toBe(true);
  });

  it('submits a create payload with tenant_id and locale-keyed translatables', () => {
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const form = fixture.componentInstance.form;
    form.controls.tenant_id.setValue(7);
    form.controls.en.controls.name.setValue('Acme Widget');
    form.controls.ar.controls.name.setValue('ويدجت أكمي');
    fixture.componentInstance.submit();

    expect(productsApi.createRecord).toHaveBeenCalledWith(
      expect.objectContaining({ tenant_id: 7 }),
      expect.anything(),
    );
    const payload = productsApi.createRecord.mock.calls[0]![0] as Record<string, unknown>;
    expect(payload['en']).toEqual(expect.objectContaining({ name: 'Acme Widget' }));
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/products']);
  });

  it('submits an update payload without tenant_id', () => {
    params$.next(convertToParamMap({ id: '91' }));
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();

    fixture.componentInstance.submit();
    expect(productsApi.updateRecord).toHaveBeenCalledWith(
      91,
      expect.not.objectContaining({ tenant_id: expect.anything() }),
      expect.anything(),
    );
  });

  it('maps a 422 dotted key onto the nested locale control', () => {
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();

    productsApi.createRecord.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 422,
        message: 'invalid',
        errors: { 'en.name': ['The en.name may not be blank.'] },
      })),
    );

    const form = fixture.componentInstance.form;
    form.controls.tenant_id.setValue(7);
    form.controls.en.controls.name.setValue('Acme Widget');
    form.controls.ar.controls.name.setValue('ويدجت أكمي');
    fixture.componentInstance.submit();

    expect(form.controls.en.controls.name.errors?.['api']).toBe('The en.name may not be blank.');
  });

  it('surfaces the save hint on a 500 (duplicate SKU / blank name class)', () => {
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();

    productsApi.createRecord.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 500,
        message: 'Something went wrong',
        errors: ['product::app.products.sku-already-taken'],
      })),
    );

    const form = fixture.componentInstance.form;
    form.controls.tenant_id.setValue(7);
    form.controls.en.controls.name.setValue('Acme Widget');
    form.controls.ar.controls.name.setValue('ويدجت أكمي');
    fixture.componentInstance.submit();

    expect(fixture.componentInstance.formError()).toBe('products.form.errors.saveHint');
  });

  it('reports unsaved changes for a dirty form', () => {
    fixture = TestBed.createComponent(ProductFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);

    fixture.componentInstance.form.controls.sku.setValue('X-1');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });
});

function formValue(): ProductFormValue {
  return {
    tenant_id: 7,
    en: { name: 'Acme Widget', slug: '', description: '' },
    ar: { name: 'ويدجت أكمي', slug: '', description: '' },
    sku: 'ACME-001',
    slug: 'acme-widget',
    type: 1,
    status: 2,
    weight_unit: 2,
    categories: [],
  };
}

function record(): Product {
  return {
    id: 91,
    tenant_id: 7,
    vendor_id: null,
    brand_id: 3,
    type: 1,
    status: 1,
    sku: 'ACME-001',
    slug: 'acme-widget',
    image_url: null,
    is_featured: false,
    published_at: null,
    created_at: '2026-08-01T10:00:00+00:00',
    updated_at: '2026-08-01T10:00:00+00:00',
    name: 'Acme Widget',
    tenant: { id: 7, name: 'Acme Store', code: 'ACME' },
    brand: { id: 3, name: 'Acme' },
    categories: [{ id: 12, name: 'Widgets', primary: true }],
    translations: {
      en: { name: 'Acme Widget', slug: 'acme-widget', description: 'Nice product' },
      ar: { name: 'ويدجت أكمي', slug: 'acme-widget-ar', description: null },
    },
  };
}

function tenantPage() {
  return {
    items: [{ id: 7, name: 'Acme Store' }],
    pagination: { total: 1, per_page: 10, current_page: 1, last_page: 1, from: 1, to: 1 },
  };
}
