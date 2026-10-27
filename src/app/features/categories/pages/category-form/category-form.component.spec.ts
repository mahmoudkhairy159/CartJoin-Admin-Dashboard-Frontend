import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { Category, CategoryTreeNode } from '@domain/models/category.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { CategoriesApiService } from '../../services/categories-api.service';
import { deriveSlug } from './category-form.component';
import { CategoryFormComponent } from './category-form.component';
import {
  CategoryFormValue,
  toCategoryCreatePayload,
  toCategoryUpdatePayload,
} from './category-form-payload';

describe('category-form payload', () => {
  it('keeps tenant_id on create and strips it on update', () => {
    const value = formValue();
    const files = { image: null, icon: null };

    expect(toCategoryCreatePayload(value, files).tenant_id).toBe(3);
    expect(toCategoryUpdatePayload(value, files)).not.toHaveProperty('tenant_id');
  });

  it('trims names and slugs and collapses blank optionals to null', () => {
    const payload = toCategoryCreatePayload(
      {
        ...formValue(),
        en: { ...formValue().en, name: '  Electronics  ', meta_title: '   ' },
      },
      { image: null, icon: null },
    );

    expect(payload.en.name).toBe('Electronics');
    expect(payload.en.meta_title).toBeNull();
    expect(payload.is_active).toBe(1);
  });

  it('carries files onto both payloads', () => {
    const image = new File(['x'], 'image.png', { type: 'image/png' });
    const icon = new File(['y'], 'icon.png', { type: 'image/png' });

    expect(toCategoryCreatePayload(formValue(), { image, icon }).image).toBe(image);
    expect(toCategoryUpdatePayload(formValue(), { image, icon }).icon).toBe(icon);
  });
});

describe('deriveSlug', () => {
  it('kebab-cases latin names, lowercases, and allows Arabic through', () => {
    expect(deriveSlug("  Men's Shoes & Boots ")).toBe('mens-shoes-boots');
    expect(deriveSlug('إلكترونيات')).toBe('إلكترونيات');
  });
});

describe('CategoryFormComponent', () => {
  let fixture: ComponentFixture<CategoryFormComponent>;
  let params$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let categoriesApi: {
    show: ReturnType<typeof vi.fn>;
    tree: ReturnType<typeof vi.fn>;
    dropdown: ReturnType<typeof vi.fn>;
    createRecord: ReturnType<typeof vi.fn>;
    updateRecord: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    params$ = new BehaviorSubject(convertToParamMap({}));
    categoriesApi = {
      show: vi.fn(() => of(record())),
      tree: vi.fn(() => of(tree())),
      dropdown: vi.fn(() => of({ items: [], pagination: emptyPagination() })),
      createRecord: vi.fn(() => of(undefined)),
      updateRecord: vi.fn(() => of(undefined)),
    };

    await TestBed.configureTestingModule({
      imports: [CategoryFormComponent],
      providers: [
        provideRouter([{ path: 'categories', children: [] }]),
        provideNoopAnimations(),
        provideTranslateStub(),
        {
          provide: CategoriesApiService,
          useValue: categoriesApi,
        },
        {
          provide: TenantsApiService,
          useValue: { listDropdown: () => of({ items: [], pagination: emptyPagination() }) },
        },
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
    fixture = TestBed.createComponent(CategoryFormComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('ready');
    expect(fixture.componentInstance.form.controls.tenant_id.value).toBe(7);
    expect(categoriesApi.show).not.toHaveBeenCalled();
  });

  it('patches the edit form from translations, not projections', () => {
    params$.next(convertToParamMap({ id: '12' }));
    fixture = TestBed.createComponent(CategoryFormComponent);
    fixture.detectChanges();

    expect(categoriesApi.show).toHaveBeenCalledWith(12);
    expect(fixture.componentInstance.form.controls.en.controls.name.value).toBe('Electronics');
    expect(fixture.componentInstance.form.controls.ar.controls.slug.value).toBe('electronics-ar');
    expect(fixture.componentInstance.form.controls.parent_id.value).toBe(4);
  });

  it('renders not-found on a 404 show', () => {
    categoriesApi.show.mockReturnValueOnce(throwError(() => ({ statusCode: 404 })));
    params$.next(convertToParamMap({ id: '99' }));
    fixture = TestBed.createComponent(CategoryFormComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.status()).toBe('not-found');
  });

  it('requires both locales for name and slug', () => {
    fixture = TestBed.createComponent(CategoryFormComponent);
    fixture.detectChanges();

    const form = fixture.componentInstance.form;
    form.controls.en.controls.name.setValue('');
    form.controls.ar.controls.slug.setValue('');
    expect(form.invalid).toBe(true);
  });

  it('auto-derives the slug from the name until the operator edits it', () => {
    fixture = TestBed.createComponent(CategoryFormComponent);
    fixture.detectChanges();

    const en = fixture.componentInstance.form.controls.en.controls;
    en.name.setValue("Men's Shoes");
    expect(en.slug.value).toBe('mens-shoes');

    en.slug.setValue('custom-slug');
    en.name.setValue('Another Name');
    expect(en.slug.value).toBe('custom-slug');
  });

  it('rejects a depth-6 parent client-side before any request', () => {
    // tree: 5 levels; the deepest node (id 5) sits at depth 5.
    categoriesApi.tree.mockReturnValue(of(tree()));
    params$.next(convertToParamMap({ id: '12' }));
    fixture = TestBed.createComponent(CategoryFormComponent);
    fixture.detectChanges();

    fixture.componentInstance.form.controls.parent_id.setValue(5);
    fixture.componentInstance.submit();

    expect(categoriesApi.updateRecord).not.toHaveBeenCalled();
    expect(fixture.componentInstance.formError()).toBe('categories.form.errors.depth');
  });

  it('submits a create payload with tenant_id and navigates back', () => {
    fixture = TestBed.createComponent(CategoryFormComponent);
    fixture.detectChanges();

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const form = fixture.componentInstance.form;
    form.controls.tenant_id.setValue(3);
    form.controls.en.controls.name.setValue('Electronics');
    form.controls.en.controls.slug.setValue('electronics');
    form.controls.ar.controls.name.setValue('إلكترونيات');
    form.controls.ar.controls.slug.setValue('electronics-ar');
    fixture.componentInstance.submit();

    expect(categoriesApi.createRecord).toHaveBeenCalledWith(
      expect.objectContaining({ tenant_id: 3 }),
      expect.anything(),
    );
    expect(navigate).toHaveBeenCalledWith(['/categories']);
  });

  it('reports unsaved changes for a dirty form or a chosen file', () => {
    fixture = TestBed.createComponent(CategoryFormComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);

    fixture.componentInstance.form.controls.en.controls.name.setValue('X');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);

    fixture.componentInstance.form.markAsPristine();
    fixture.componentInstance.onImageFile(pngFile());
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });

  it('rejects an SVG client-side for both file fields', () => {
    fixture = TestBed.createComponent(CategoryFormComponent);
    fixture.detectChanges();

    const svg = new File(['<svg/>'], 'icon.svg', { type: 'image/svg+xml' });
    fixture.componentInstance.onImageFile(svg);
    expect(fixture.componentInstance.imageFile()).toBeNull();
    expect(fixture.componentInstance.imageError()).toBe('categories.form.imageInvalidType');

    fixture.componentInstance.onIconFile(svg);
    expect(fixture.componentInstance.iconFile()).toBeNull();
  });

  it('maps a 422 on ar.slug into the Arabic tab control', () => {
    fixture = TestBed.createComponent(CategoryFormComponent);
    fixture.detectChanges();

    categoriesApi.createRecord.mockReturnValueOnce(
      throwError(() => ({
        statusCode: 422,
        message: 'invalid',
        errors: { 'ar.slug': ['category::app.categories.slug-already-taken'] },
      })),
    );

    const form = fixture.componentInstance.form;
    form.controls.tenant_id.setValue(3);
    form.controls.en.controls.name.setValue('Electronics');
    form.controls.en.controls.slug.setValue('electronics');
    form.controls.ar.controls.name.setValue('إلكترونيات');
    form.controls.ar.controls.slug.setValue('taken-slug');
    fixture.componentInstance.submit();

    const slugControl = form.controls.ar.controls.slug;
    expect(slugControl.errors?.['api']).toBe('category::app.categories.slug-already-taken');
  });
});

function pngFile(): File {
  return new File(['x'], 'image.png', { type: 'image/png' });
}

function formValue(): CategoryFormValue {
  return {
    tenant_id: 3,
    parent_id: null,
    en: {
      name: 'Electronics',
      slug: 'electronics',
      meta_title: '',
      meta_description: '',
      description: '',
    },
    ar: {
      name: 'إلكترونيات',
      slug: 'electronics-ar',
      meta_title: '',
      meta_description: '',
      description: '',
    },
    sort_order: 1,
    is_active: true,
  };
}

function record(): Category {
  return {
    id: 12,
    parent_id: 4,
    name: 'Electronics',
    slug: 'electronics',
    description: null,
    image_url: null,
    icon_url: null,
    sort_order: 2,
    tenant_id: 3,
    is_active: 1,
    updated_at: '2026-08-01T10:00:00+00:00',
    created_at: '2026-08-01T10:00:00+00:00',
    parent: { id: 4, name: 'Root' },
    tenant: { id: 3, name: 'Acme', code: 'ACME' },
    translations: {
      en: {
        name: 'Electronics',
        slug: 'electronics',
        meta_title: null,
        meta_description: null,
        description: null,
      },
      ar: {
        name: 'إلكترونيات',
        slug: 'electronics-ar',
        meta_title: null,
        meta_description: null,
        description: null,
      },
    },
  };
}

/** A right-leaning 5-level chain: 1 → 2 → 3 → 4 → 5. */
function tree(): CategoryTreeNode[] {
  return [
    {
      ...node(1),
      children: [
        {
          ...node(2),
          children: [{ ...node(3), children: [{ ...node(4), children: [node(5)] }] }],
        },
      ],
    },
  ];
}

function node(id: number): CategoryTreeNode {
  return {
    id,
    parent_id: null,
    name: `Node ${id}`,
    slug: `node-${id}`,
    description: null,
    image_url: null,
    icon_url: null,
    sort_order: 1,
    tenant_id: 3,
    is_active: 1,
    updated_at: null,
    created_at: null,
    parent: null,
    children: [],
  };
}

function emptyPagination() {
  return {
    total: 0,
    per_page: 10,
    current_page: 1,
    last_page: 1,
    from: null,
    to: null,
  };
}
