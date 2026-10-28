import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { FlashSale } from '@domain/models/flash-sale.model';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { TimeFieldComponent } from '@shared/components/time-field/time-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { scheduleOrderValidator } from '@shared/forms/schedule-order.validator';
import { toInputDateTimeParts } from '@shared/utils/date-time-parts';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { validateFlashSaleImage } from '../../models/flash-sale-image.validator';
import { FlashSalesApiService } from '../../services/flash-sales-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { FlashSaleFormValue, toFlashSaleUpdatePayload } from './flash-sale-form-payload';

const NAME_MAX_LENGTH = 255;
const VALIDATION_ALIASES = {
  'name.en': 'en.name',
  'name.ar': 'ar.name',
  'description.en': 'en.description',
  'description.ar': 'ar.description',
  // Backend schedule errors name the combined fields; surface them on the
  // matching picker halves.
  starts_at: 'starts_at_time',
  ends_at: 'ends_at_time',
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
    AvatarFieldComponent,
    DateFieldComponent,
    TimeFieldComponent,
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
    },
    {
      validators: scheduleOrderValidator(),
    },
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
    const endsAtError = this.controlError('ends_at_time');
    if (endsAtError) {
      return endsAtError;
    }

    const schedule = this.form.controls;
    const scheduleTouched =
      schedule.starts_at_date.touched ||
      schedule.starts_at_time.touched ||
      schedule.ends_at_date.touched ||
      schedule.ends_at_time.touched;
    return this.form.hasError('dateRange') && scheduleTouched
      ? 'flashSales.form.errors.period'
      : null;
  }

  backToList(): void {
    void this.router.navigate(['/flash-sales']);
  }

  private patch(record: FlashSale): void {
    const startsAt = toInputDateTimeParts(record.starts_at);
    const endsAt = toInputDateTimeParts(record.ends_at);
    this.form.reset({
      starts_at_date: startsAt.date,
      starts_at_time: startsAt.time,
      ends_at_date: endsAt.date,
      ends_at_time: endsAt.time,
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
