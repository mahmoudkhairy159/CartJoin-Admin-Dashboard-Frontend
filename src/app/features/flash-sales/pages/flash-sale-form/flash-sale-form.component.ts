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
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { FlashSale } from '@domain/models/flash-sale.model';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { dateRangeValidator } from '@shared/forms/date-range.validator';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { FLASH_SALE_PERMISSIONS } from '../../flash-sales.permissions';
import { validateFlashSaleImage } from '../../models/flash-sale-image.validator';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';
import {
  FlashSaleFormValue,
  toFlashSaleUpdatePayload,
  toDateTimeInputValue,
} from './flash-sale-form-payload';

const NAME_MAX_LENGTH = 255;
const VALIDATION_ALIASES = {
  'name.en': 'en.name',
  'name.ar': 'ar.name',
  'description.en': 'en.description',
  'description.ar': 'ar.description',
} as const;

/**
 * Update-only moderation form: schedule, translations and image. Status,
 * products and lifecycle transitions live on the tenant surface — they are
 * not editable here.
 */
@Component({
  selector: 'app-flash-sale-form',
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
    AvatarFieldComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './flash-sale-form.component.html',
  styleUrl: './flash-sale-form.component.scss',
})
export class FlashSaleFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(FlashSalesApiService);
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
  readonly validateImage = validateFlashSaleImage;

  readonly imageFile = signal<File | null>(null);
  readonly imageError = signal<string | null>(null);
  readonly currentImageUrl = signal<string | null>(null);

  readonly form = this.fb.group(
    {
      starts_at: this.fb.control(''),
      ends_at: this.fb.control(''),
      en: this.fb.group({
        name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
        description: this.fb.control(''),
      }),
      ar: this.fb.group({
        name: this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]),
        description: this.fb.control(''),
      }),
    },
    { validators: dateRangeValidator('starts_at', 'ends_at') },
  );

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('flashSales.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('flashSales.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'name',
      label: this.i18n.instant('flashSales.form.fields.name'),
      required: true,
    },
    {
      controlName: 'description',
      label: this.i18n.instant('flashSales.form.fields.description'),
      multiline: true,
      rows: 3,
    },
  ]);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.recordId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.imageFile() !== null;
  }

  reload(): void {
    const id = this.recordId();
    if (id === null) {
      this.status.set('not-found');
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

    if (this.imageError()) {
      this.submitState.setFormError(this.imageError());
      return;
    }

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const id = this.recordId();
    if (id === null) {
      return;
    }

    const value = this.form.getRawValue() as FlashSaleFormValue;
    this.api
      .updateRecord(id, toFlashSaleUpdatePayload(value, this.imageFile()), formWriteOptions())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.form.markAsPristine();
          this.toast.success('flashSales.form.updated');
          void this.router.navigate(['/flash-sales', id]);
        },
        error: (error: ApiError) => {
          if (error.statusCode === 404) {
            this.status.set('not-found');
            this.submitState.finish();
            return;
          }
          this.imageError.set(error.errors?.['image']?.[0] ?? null);
          this.submitState.fail(error, {
            form: this.form,
            validationAliases: VALIDATION_ALIASES,
            defaultMessage: 'errors.generic',
          });
        },
      });
  }

  onImageFile(file: File | null): void {
    if (!file) {
      this.imageError.set(null);
      this.imageFile.set(null);
      return;
    }
    const failure = validateFlashSaleImage(file);
    this.imageError.set(failure);
    this.imageFile.set(failure ? null : file);
  }

  onImageValidation(message: string | null): void {
    this.imageError.set(message);
    if (message) {
      this.imageFile.set(null);
    }
  }

  controlError(path: string): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  periodError(): string | null {
    const endsAtError = this.controlError('ends_at');
    if (endsAtError) {
      return endsAtError;
    }

    const scheduleTouched =
      this.form.controls.starts_at.touched || this.form.controls.ends_at.touched;
    return this.form.hasError('dateRange') && scheduleTouched
      ? 'flashSales.form.errors.period'
      : null;
  }

  backToList(): void {
    void this.router.navigate(['/flash-sales']);
  }

  private patch(record: FlashSale): void {
    this.form.reset({
      starts_at: toDateTimeInputValue(record.starts_at),
      ends_at: toDateTimeInputValue(record.ends_at),
      en: {
        name: translationField(record.translations, 'en', 'name'),
        description: translationField(record.translations, 'en', 'description'),
      },
      ar: {
        name: translationField(record.translations, 'ar', 'name'),
        description: translationField(record.translations, 'ar', 'description'),
      },
    });
    this.currentImageUrl.set(record.image_url);
    this.imageFile.set(null);
    this.imageError.set(null);
    this.form.markAsPristine();
  }
}
