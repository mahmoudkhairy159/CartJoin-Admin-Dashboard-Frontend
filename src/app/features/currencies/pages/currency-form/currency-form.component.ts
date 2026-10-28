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
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { CurrencyDetail } from '@domain/models/currency.model';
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
import { CurrencyLookupService } from '../../services/currency-lookup.service';
import { CurrenciesApiService } from '../../services/currencies-api.service';
import { CurrencyFormValue, toCurrencyPayload } from './currency-form-payload';
import { AlertComponent } from '@shared/components/alert/alert.component';

const NAME_MAX_LENGTH = 255;
const CODE_MAX_LENGTH = 3;
const SYMBOL_MAX_LENGTH = 10;
const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/;
const EXCHANGE_RATE_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d{0,6})?$/;

function exchangeRateValidator(): ValidatorFn {
  return (control) => {
    const value = String(control.value ?? '').trim();
    if (!value) {
      return null;
    }
    return EXCHANGE_RATE_PATTERN.test(value) ? null : { pattern: true };
  };
}

@Component({
  selector: 'app-currency-form',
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
    MatSlideToggleModule,
    TranslatableInputComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './currency-form.component.html',
  styleUrl: './currency-form.component.scss',
})
export class CurrencyFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CurrenciesApiService);
  private readonly lookup = inject(CurrencyLookupService);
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
    this.isCreateMode() ? 'currencies.form.createTitle' : 'currencies.form.editTitle',
  );

  readonly form = this.fb.group({
    en: this.fb.group({ name: this.nameControl() }),
    ar: this.fb.group({ name: this.nameControl() }),
    code: this.fb.control('', [
      Validators.required,
      Validators.maxLength(CODE_MAX_LENGTH),
      Validators.pattern(CURRENCY_CODE_PATTERN),
    ]),
    symbol: this.fb.control('', [Validators.maxLength(SYMBOL_MAX_LENGTH)]),
    exchange_rate: this.fb.control('', [exchangeRateValidator()]),
    is_active: this.fb.control(true),
  });

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('currencies.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('currencies.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'name',
      label: this.i18n.instant('currencies.form.fields.name'),
      required: true,
    },
  ]);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.form.reset({ is_active: true });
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
    this.uppercaseCode();

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const payload = toCurrencyPayload(this.form.getRawValue() as CurrencyFormValue);
    const id = this.recordId();
    const request =
      id === null
        ? this.api.createRecord(payload, formWriteOptions())
        : this.api.updateRecord(id, payload, formWriteOptions());

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.lookup.invalidate();
        this.toast.success(id === null ? 'currencies.form.created' : 'currencies.form.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, {
          form: this.form,
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  uppercaseCode(): void {
    const current = this.form.controls.code.value;
    const upper = current.toUpperCase();
    if (current !== upper) {
      this.form.controls.code.setValue(upper);
    }
  }

  controlError(path: 'code' | 'symbol' | 'exchange_rate'): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  backToList(): void {
    void this.router.navigate(['/currencies']);
  }

  private patch(record: CurrencyDetail): void {
    this.form.reset({
      en: { name: currencyTranslationField(record, 'en') },
      ar: { name: currencyTranslationField(record, 'ar') },
      code: record.code,
      symbol: record.symbol ?? '',
      exchange_rate: record.exchange_rate ?? '',
      is_active: record.is_active === 1,
    });

    this.form.markAsPristine();
  }

  private nameControl() {
    return this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]);
  }
}

function currencyTranslationField(record: CurrencyDetail, locale: 'en' | 'ar'): string {
  const translations = record.translations;
  if (Array.isArray(translations)) {
    return translations.find((entry) => entry.locale === locale)?.name ?? '';
  }
  const map = translations as Exclude<CurrencyDetail['translations'], readonly unknown[]>;
  return map?.[locale]?.name ?? '';
}
