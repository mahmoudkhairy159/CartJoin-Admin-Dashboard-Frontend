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
import { map } from 'rxjs';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { CouponType } from '@domain/enums/coupon-type';
import { ProductStatus } from '@domain/enums/product-status';
import { Coupon } from '@domain/models/coupon.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';
import { CategoriesApiService } from '@features/categories/services/categories-api.service';
import { CurrencyLookupService } from '@features/currencies/services/currency-lookup.service';
import { ProductsApiService } from '@features/products/services/products-api.service';
import { TenantsApiService, tenantPicker } from '@features/tenants/services/tenants-api.service';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { TimeFieldComponent } from '@shared/components/time-field/time-field.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { scheduleOrderValidator } from '@shared/forms/schedule-order.validator';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { EntityMultiPickerComponent } from '../../components/entity-multi-picker/entity-multi-picker.component';
import { CouponsApiService } from '../../services/coupons-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  CODE_MAX_LENGTH,
  CODE_PATTERN,
  CouponFormValue,
  DECIMAL_PATTERN,
  NAME_MAX_LENGTH,
  OriginalSnapshot,
  couponFormValueFromRecord,
  couponTypeOptions,
  emptyCouponFormValue,
  isValidCouponCode,
  normalizeCouponCode,
  originalSnapshotFromRecord,
  percentageCapValidator,
  toCouponCreatePayload,
  toCouponUpdatePayload,
} from './coupon-form-payload';

/** Create sets the owning tenant. Edit sends only changed coupon terms. */
@Component({
  selector: 'app-coupon-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    DateFieldComponent,
    EntityMultiPickerComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    TimeFieldComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './coupon-form.component.html',
  styleUrl: './coupon-form.component.scss',
})
export class CouponFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CouponsApiService);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly productsApi = inject(ProductsApiService);
  private readonly categoriesApi = inject(CategoriesApiService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly isBatchCode = signal(false);
  readonly couponType = CouponType;
  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly recordId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode() ? 'coupons.form.createTitle' : 'coupons.form.editTitle',
  );

  private original: OriginalSnapshot | null = null;
  readonly restrictionsDirty = signal(false);
  readonly productLabels = signal<Readonly<Record<number, string>>>({});
  readonly categoryLabels = signal<Readonly<Record<number, string>>>({});
  readonly tenantSource = tenantPicker(this.tenantsApi, undefined, true);

  /** Products have no dropdown endpoint — list results adapted to options. */
  readonly productSource = (query: { search?: string; per_page: number }) =>
    this.productsApi
      .listRecords({
        search: query.search,
        per_page: query.per_page,
        tenantId: this.selectedTenantId() ?? undefined,
        status: ProductStatus.ACTIVE,
      })
      .pipe(
        // Adapt Product rows to the DropdownOption shape the picker consumes;
        // an unnamed product falls back to its id so `name` is always a string.
        map((page) =>
          page
            ? {
                ...page,
                items: page.items.map((product) => ({
                  id: product.id,
                  name: product.name ?? `#${product.id}`,
                })),
              }
            : page,
        ),
      );

  readonly categorySource = (query: { search?: string; per_page: number }) =>
    this.categoriesApi.dropdown({
      search: query.search,
      per_page: query.per_page,
      tenantId: this.selectedTenantId() ?? undefined,
      isActive: 1,
    });

  readonly form = this.fb.group(
    {
      tenant_id: this.fb.control<number | null>(null, Validators.required),
      currency_id: this.fb.control<number | null>(null),
      code: this.fb.control('', [
        Validators.required,
        Validators.maxLength(CODE_MAX_LENGTH),
        Validators.pattern(CODE_PATTERN),
      ]),
      type: this.fb.control<CouponType>(CouponType.PERCENTAGE, Validators.required),
      value: this.fb.control('', [Validators.required, Validators.pattern(DECIMAL_PATTERN)]),
      min_order_amount: this.fb.control('', Validators.pattern(DECIMAL_PATTERN)),
      max_discount_amount: this.fb.control('', Validators.pattern(DECIMAL_PATTERN)),
      usage_limit_global: this.fb.control<number | null>(null, [
        Validators.min(1),
        Validators.pattern(/^\d+$/),
      ]),
      usage_limit_per_user: this.fb.control<number | null>(null, [
        Validators.min(1),
        Validators.pattern(/^\d+$/),
      ]),
      is_active: this.fb.control(true),
      is_stackable: this.fb.control(false),
      first_order_only: this.fb.control(false),
      starts_at_date: this.fb.control(''),
      starts_at_time: this.fb.control(''),
      ends_at_date: this.fb.control(''),
      ends_at_time: this.fb.control(''),
      en: this.fb.group({
        name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
        description: this.fb.control(''),
      }),
      ar: this.fb.group({
        name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
        description: this.fb.control(''),
      }),
      product_ids: this.fb.control<readonly number[]>([]),
      category_ids: this.fb.control<readonly number[]>([]),
    },
    {
      validators: [scheduleOrderValidator(), percentageCapValidator],
    },
  );

  // Reactive-form values are not signals. Reading them from `computed()` would
  // cache the initial value forever because Angular has no signal dependency to
  // track. Keep these as direct accessors so tenant-scoped lookups and conditional value UI always see the current control value.
  readonly selectedTenantId = () => this.original?.tenantId ?? this.form.controls.tenant_id.value;

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('coupons.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('coupons.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    { controlName: 'name', label: this.i18n.instant('coupons.form.fields.name'), required: true },
    {
      controlName: 'description',
      label: this.i18n.instant('coupons.form.fields.description'),
      multiline: true,
      rows: 3,
    },
  ]);

  readonly typeOptions = translatedComputed(() => couponTypeOptions(this.i18n));

  readonly isPercentage = () => this.form.controls.type.value === CouponType.PERCENTAGE;
  readonly isFreeShipping = () => this.form.controls.type.value === CouponType.FREE_SHIPPING;

  /** Active-currency dropdown source for the fixed-value denomination. */
  readonly currencySource = (query: { search?: string; per_page?: number; page?: number }) =>
    this.currencyLookup.activeCurrencies({ search: query.search });

  /** id → ISO code for the value suffix; a signal so the suffix renders once the list lands. */
  readonly currencyCodes = signal<ReadonlyMap<number, string>>(new Map());

  private readonly savedCurrency = signal<{ id: number; code: string | undefined } | null>(null);
  readonly currencyHint = computed<DropdownOption | null>(() => {
    const saved = this.savedCurrency();
    if (!saved) return null;
    const code = saved.code || this.currencyCodes().get(saved.id);
    return code ? { id: saved.id, name: code } : null;
  });

  /** ISO code of the selected currency — the fixed-value input suffix. */
  readonly currencyCode = () => {
    const id = this.form.controls.currency_id.value;
    if (id === null) return null;
    const saved = this.currencyHint();
    return saved?.id === id ? saved.name : (this.currencyCodes().get(id) ?? null);
  };

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });

    // ISO-code map for the fixed-value suffix — one shared request. A failure
    // just leaves the suffix absent; it must not become a global error toast.
    this.currencyLookup
      .codes()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (codes) => this.currencyCodes.set(codes), error: () => undefined });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.restrictionsDirty();
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      const tenantId = Number(this.route.snapshot.queryParamMap.get('tenantId'));
      this.form.reset(
        emptyCouponFormValue(Number.isInteger(tenantId) && tenantId > 0 ? tenantId : null),
      );
      this.original = null;
      this.form.controls.tenant_id.enable({ emitEvent: false });
      this.restrictionsDirty.set(false);
      this.form.markAsPristine();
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

    // The code is uppercased/trimmed the moment the operator leaves the field,
    // but a submit straight from a still-focused input bypasses blur —
    // normalize first so validation sees the value the backend will receive.
    const code = normalizeCouponCode(this.form.controls.code.value);
    if (code !== this.form.controls.code.value) {
      this.form.controls.code.setValue(code);
    }

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    if (!isValidCouponCode(code)) {
      this.submitState.finish();
      this.form.controls.code.setErrors({ pattern: true });
      this.form.controls.code.markAsTouched();
      return;
    }

    const id = this.recordId();

    const value = this.form.getRawValue() as CouponFormValue;
    const writeOptions = formWriteOptions();

    if (id === null || this.original === null) {
      this.api
        .createRecord(toCouponCreatePayload(value), writeOptions)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => this.onSaved(id),
          error: (error: ApiError) => this.onSaveError(error),
        });
      return;
    }

    this.saveUpdate(id);
  }

  private saveUpdate(id: number): void {
    const value = this.form.getRawValue() as CouponFormValue;

    this.api
      .updateRecord(
        id,
        this.isBatchCode()
          ? { is_active: value.is_active ? 1 : 0 }
          : this.buildUpdatePayload(value),
        formWriteOptions(),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.onSaved(id),
        error: (error: ApiError) => this.onSaveError(error),
      });
  }

  controlError(path: string): string | null {
    const control = this.form.get(path);
    if (!control) {
      return null;
    }
    if (path === 'value' && this.form.hasError('percentageOverflow')) {
      return 'coupons.form.errors.percentageOverflow';
    }
    return fieldError(control, {
      pattern:
        path === 'code'
          ? 'coupons.form.errors.code'
          : path.startsWith('usage_limit')
            ? 'coupons.form.errors.wholeNumber'
            : 'validation.pattern',
    });
  }

  periodError(): string | null {
    const scheduleTouched =
      this.form.controls.ends_at_date.touched || this.form.controls.ends_at_time.touched;
    return this.form.hasError('dateRange') && scheduleTouched ? 'coupons.form.errors.period' : null;
  }

  percentageError(): string | null {
    return this.form.hasError('percentageOverflow') && this.form.controls.value.touched
      ? 'coupons.form.errors.percentageOverflow'
      : null;
  }

  /** Uppercases the code the moment the operator leaves the field. */
  onCodeBlur(): void {
    const control = this.form.controls.code;
    const normalized = normalizeCouponCode(control.value);
    if (normalized !== control.value) {
      control.setValue(normalized);
    }
  }

  onRestrictionsTouched(): void {
    this.restrictionsDirty.set(true);
  }

  backToList(): void {
    void this.router.navigate(['/coupons']);
  }

  private buildUpdatePayload(value: CouponFormValue) {
    const original = this.original!;
    return toCouponUpdatePayload(
      value,
      {
        productRestrictions: this.restrictionsDirty() ? 'replace' : 'preserve',
        categoryRestrictions: this.restrictionsDirty() ? 'replace' : 'preserve',
      },
      original,
    );
  }

  private onSaved(id: number | null): void {
    this.submitState.finish();
    this.form.markAsPristine();
    this.restrictionsDirty.set(false);
    this.toast.success(id === null ? 'coupons.form.created' : 'coupons.form.updated');
    void this.router.navigate(['/coupons']);
  }

  private onSaveError(error: ApiError): void {
    if (error.statusCode === 404) {
      this.status.set('not-found');
      this.submitState.finish();
      return;
    }
    this.submitState.fail(error, {
      form: this.form,
      validationAliases: {
        'tenant_id.exists': 'tenant_id',
        'product_ids.0': 'product_ids',
        'category_ids.0': 'category_ids',
      },
      defaultMessage: 'errors.generic',
    });
    if (error.errors?.['code']) {
      this.form.controls.code.setErrors({ api: error.errors['code'][0] });
      this.form.controls.code.markAsTouched();
    }
    if (error.errors?.['value'] || error.errors?.['value.numeric']) {
      this.form.controls.value.setErrors({
        api: error.errors?.['value']?.[0] ?? 'validation.pattern',
      });
      this.form.controls.value.markAsTouched();
    }
  }

  private patch(record: Coupon): void {
    this.isBatchCode.set(record.coupon_batch_id != null);
    this.productLabels.set(
      Object.fromEntries(
        (record.restricted_products ?? [])
          .filter((item) => item.name?.trim())
          .map((item) => [item.id, item.name!]),
      ),
    );
    this.categoryLabels.set(
      Object.fromEntries(
        (record.restricted_categories ?? [])
          .filter((item) => item.name?.trim())
          .map((item) => [item.id, item.name!]),
      ),
    );
    const id = record.currency_id;
    const code = record.currency?.id === id ? record.currency?.code : undefined;
    this.savedCurrency.set(id == null ? null : { id, code });
    this.form.reset(couponFormValueFromRecord(record));

    this.original = originalSnapshotFromRecord(record);

    this.form.controls.tenant_id.disable({ emitEvent: false });
    this.restrictionsDirty.set(false);
    this.form.markAsPristine();
  }
}
