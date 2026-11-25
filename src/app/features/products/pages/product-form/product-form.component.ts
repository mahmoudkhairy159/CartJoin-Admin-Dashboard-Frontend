import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { TenantLookup } from '@shared/utils/tenant-lookup';
import { ImageDropzoneComponent } from '@shared/components/image-dropzone/image-dropzone.component';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ProductStatus } from '@domain/enums/product-status';
import { ProductType } from '@domain/enums/product-type';
import { WeightUnit } from '@domain/enums/weight-unit';
import { Product } from '@domain/models/product.model';
import { CategoriesApiService } from '@features/categories/services/categories-api.service';
import { EntityMultiPickerComponent } from '@features/coupons/components/entity-multi-picker/entity-multi-picker.component';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { ProductsApiService } from '../../services/products-api.service';
import {
  ProductFormValue,
  toProductCreatePayload,
  toProductUpdatePayload,
} from './product-form-payload';
import { AlertComponent } from '@shared/components/alert/alert.component';

const NAME_MAX_LENGTH = 255;
const IDENTIFIER_MAX_LENGTH = 255;

@Component({
  selector: 'app-product-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ImageDropzoneComponent,
    ActionButtonComponent,
    AlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    EntityMultiPickerComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './product-form.component.html',
  styleUrl: './product-form.component.scss',
})
export class ProductFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ProductsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly categoriesApi = inject(CategoriesApiService);
  readonly categoryLabels = signal<Readonly<Record<number, string>>>({});
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly recordId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'products.form.createTitle' : 'products.form.editTitle',
  );

  /** Edit-mode label for the immutable owning tenant. */
  private readonly tenantLookup = inject(TenantLookup);
  readonly existingTenantId = signal<number | null>(null);
  readonly existingTenantName = signal<string | null>(null);
  readonly existingTenantLabel = computed(() => {
    const id = this.existingTenantId();
    return this.existingTenantName() ?? (id ? (this.tenantLookup.nameFor(id) ?? `#${id}`) : null);
  });

  private initialFormSnapshot = '';

  /** Cover image preview (object URL) + raw file. */
  readonly selectedImagePreview = signal<string | null>(null);
  readonly currentImageUrl = signal<string | null>(null);
  readonly coverPreviews = computed(() => {
    const url = this.selectedImagePreview() ?? this.currentImageUrl();
    return url ? [url] : [];
  });
  readonly galleryUrls = computed(() => this.galleryPreviews().map((entry) => entry.url));
  private selectedImageFile: File | null = null;

  /** Gallery additions queued for this save: `file -> preview URL`. */
  readonly galleryPreviews = signal<{ file: File; url: string }[]>([]);

  /** House upload limits — mirrored from the backend's `images.*` rules. */
  protected readonly maxImages = 10;
  private readonly maxImageBytes = 5_000 * 1024; // `max:5000` = 5 MB (kilobytes)
  private readonly acceptedMimes = ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'];

  galleryFull = computed(() => this.galleryPreviews().length >= this.maxImages);

  onImageSelected(input: HTMLInputElement): void {
    const file = input.files?.[0] ?? null;
    input.value = '';
    this.selectCoverFiles(file ? [file] : []);
  }

  selectCoverFiles(files: readonly File[]): void {
    const file = files[0];
    if (!file) return;
    if (!this.acceptedMimes.includes(file.type) || file.size > this.maxImageBytes) {
      this.toast.error('products.form.errors.imageInvalid');
      return;
    }
    this.clearCoverPreview();
    this.selectedImageFile = file;
    this.selectedImagePreview.set(URL.createObjectURL(file));
  }

  clearSelectedImage(): void {
    this.clearCoverPreview();
    this.selectedImageFile = null;
  }

  onGallerySelected(input: HTMLInputElement): void {
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.selectGalleryFiles(files);
  }

  selectGalleryFiles(files: readonly File[]): void {
    for (const file of files) {
      if (this.galleryPreviews().length >= this.maxImages) {
        this.toast.error('products.form.errors.tooManyImages');
        break;
      }
      if (!this.acceptedMimes.includes(file.type) || file.size > this.maxImageBytes) {
        this.toast.error('products.form.errors.imageInvalid');
        continue;
      }
      this.galleryPreviews.update((entries) => [
        ...entries,
        { file, url: URL.createObjectURL(file) },
      ]);
    }
  }

  removeGalleryImage(index: number): void {
    this.galleryPreviews.update((entries) => {
      const [removed] = entries.splice(index, 1);
      if (removed) {
        URL.revokeObjectURL(removed.url);
      }
      return [...entries];
    });
  }

  private hasPendingFiles(): boolean {
    return this.selectedImageFile !== null || this.galleryPreviews().length > 0;
  }

  private clearCoverPreview(): void {
    if (this.selectedImagePreview()) {
      URL.revokeObjectURL(this.selectedImagePreview() as string);
      this.selectedImagePreview.set(null);
    }
  }

  readonly tenantSource = tenantPicker(this.tenantsApi, undefined, true);
  /** Categories belong to a tenant; the feed follows the chosen owner. */
  readonly categorySource = (query: { search?: string; per_page?: number; page?: number }) =>
    this.categoriesApi.dropdownSource({
      search: query.search,
      tenantId: this.form.controls.tenant_id.value ?? undefined,
    });

  readonly form = this.fb.group({
    tenant_id: this.fb.control<number | null>(null, Validators.required),
    en: this.fb.group({
      // Nullable in the request, NOT NULL in the DB — required client-side
      // (Constraint 1: a blank name is a 500, not a 422).
      name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
      slug: this.fb.control('', Validators.maxLength(IDENTIFIER_MAX_LENGTH)),
      description: this.fb.control(''),
    }),
    ar: this.fb.group({
      name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
      slug: this.fb.control('', Validators.maxLength(IDENTIFIER_MAX_LENGTH)),
      description: this.fb.control(''),
    }),
    sku: this.fb.control('', Validators.maxLength(IDENTIFIER_MAX_LENGTH)),
    slug: this.fb.control('', Validators.maxLength(IDENTIFIER_MAX_LENGTH)),
    type: this.fb.control<ProductType | null>(ProductType.SIMPLE),
    status: this.fb.control<ProductStatus | null>(ProductStatus.DRAFT),
    weight_unit: this.fb.control<WeightUnit | null>(WeightUnit.KG),
    categories: this.fb.control<readonly number[]>([]),
  });

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('products.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('products.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    { controlName: 'name', label: this.i18n.instant('products.form.fields.name'), required: true },
    { controlName: 'slug', label: this.i18n.instant('products.form.fields.localeSlug') },
    {
      controlName: 'description',
      label: this.i18n.instant('products.form.fields.description'),
      multiline: true,
      rows: 5,
    },
  ]);

  readonly typeOptions = translatedComputed(() => [
    { value: ProductType.SIMPLE, label: this.i18n.instant('products.type.simple') },
    { value: ProductType.VARIABLE, label: this.i18n.instant('products.type.variable') },
  ]);

  readonly statusOptions = translatedComputed(() => [
    { value: ProductStatus.DRAFT, label: this.i18n.instant('products.status.draft') },
    { value: ProductStatus.ACTIVE, label: this.i18n.instant('products.status.active') },
    { value: ProductStatus.INACTIVE, label: this.i18n.instant('products.status.inactive') },
    { value: ProductStatus.ARCHIVED, label: this.i18n.instant('products.status.archived') },
    { value: ProductStatus.UNDER_REVIEW, label: this.i18n.instant('products.status.underReview') },
  ]);

  readonly weightUnitOptions = translatedComputed(() => [
    { value: WeightUnit.G, label: this.i18n.instant('products.weightUnit.g') },
    { value: WeightUnit.KG, label: this.i18n.instant('products.weightUnit.kg') },
    { value: WeightUnit.LB, label: this.i18n.instant('products.weightUnit.lb') },
  ]);

  constructor() {
    this.form.controls.status.disable({ emitEvent: false });
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.formSnapshot() !== this.initialFormSnapshot;
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      const tenantId = Number(this.route.snapshot.queryParamMap.get('tenantId'));
      this.form.reset({
        tenant_id: Number.isInteger(tenantId) && tenantId > 0 ? tenantId : null,
        en: { name: '', slug: '', description: '' },
        ar: { name: '', slug: '', description: '' },
        sku: '',
        slug: '',
        type: ProductType.SIMPLE,
        status: ProductStatus.DRAFT,
        weight_unit: WeightUnit.KG,
        categories: [],
      });
      this.existingTenantName.set(null);
      this.existingTenantId.set(null);
      this.currentImageUrl.set(null);
      this.rememberCleanForm();
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.api
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (record) => {
          if (!record) {
            this.status.set('not-found');
            return;
          }
          this.patch(record);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  submit(): void {
    this.submitState.setFormError(null);

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const value = this.form.getRawValue() as ProductFormValue;
    const id = this.recordId();
    const writeOptions = formWriteOptions();
    const request =
      id === null
        ? this.api.createRecord(
            toProductCreatePayload(value, {
              image: this.selectedImageFile ?? undefined,
              images: this.galleryPreviews().map((entry) => entry.file),
            }),
            writeOptions,
          )
        : this.api.updateRecord(
            id,
            toProductUpdatePayload(value, {
              image: this.selectedImageFile ?? undefined,
              images: this.galleryPreviews().map((entry) => entry.file),
            }),
            writeOptions,
          );

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.galleryPreviews.set([]);
        this.clearSelectedImage();
        this.rememberCleanForm();
        this.toast.success(id === null ? 'products.form.created' : 'products.form.updated');
        void this.router.navigate(['/products']);
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        const result = this.submitState.fail(error, {
          form: this.form,
          defaultMessage: 'errors.generic',
        });

        // Duplicate SKU / blank name surface as 500 with a flat errors[]
        // (Constraints 1 & 4) — offer the save hint instead of a crash toast.
        if (result.statusCode >= 500) {
          this.submitState.setFormError('products.form.errors.saveHint');
        }
      },
    });
  }

  controlError(path: 'sku' | 'slug'): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  backToList(): void {
    void this.router.navigate(['/products']);
  }

  private rememberCleanForm(): void {
    this.form.markAsPristine();
    this.initialFormSnapshot = this.formSnapshot();
  }

  private formSnapshot(): string {
    return JSON.stringify(this.form.getRawValue());
  }

  /** Binds from `translations`, never the active-locale projections. */
  private patch(record: Product): void {
    this.currentImageUrl.set(record.image_url);
    this.form.reset({
      tenant_id: record.tenant_id,
      en: {
        name: translationField(record.translations, 'en', 'name'),
        slug: translationField(record.translations, 'en', 'slug'),
        description: translationField(record.translations, 'en', 'description'),
      },
      ar: {
        name: translationField(record.translations, 'ar', 'name'),
        slug: translationField(record.translations, 'ar', 'slug'),
        description: translationField(record.translations, 'ar', 'description'),
      },
      sku: record.sku ?? '',
      slug: record.slug ?? '',
      type: record.type,
      status: record.status,
      weight_unit: record.weight_unit ?? null,
      categories: (record.categories ?? []).map((category) => category.id),
    });
    this.categoryLabels.set(
      Object.fromEntries(
        (record.categories ?? [])
          .filter((category) => category.name?.trim())
          .map((category) => [category.id, category.name!]),
      ),
    );
    this.existingTenantId.set(record.tenant_id);
    this.existingTenantName.set(record.tenant?.name ?? null);
    this.form.markAsPristine();
  }
}
