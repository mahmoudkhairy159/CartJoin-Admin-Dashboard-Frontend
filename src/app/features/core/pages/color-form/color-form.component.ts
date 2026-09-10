import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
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
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ColorSwatchComponent } from '@shared/components/color-swatch/color-swatch.component';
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
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { readTranslationField } from '@shared/utils/translations';
import {
  Color,
  ColorPayload,
  ColorTranslationFields,
  HEX_COLOR_PATTERN,
} from '../../models/color.models';
import { ColorLookupService } from '../../services/color-lookup.service';
import { ColorsApiService } from '../../services/colors-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';

const HEX_VALIDATOR: ValidatorFn = (control) => {
  const value = String(control.value ?? '').trim();
  return HEX_COLOR_PATTERN.test(value) ? null : { pattern: true };
};

@Component({
  selector: 'app-color-form',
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
    ColorSwatchComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
    TranslatableInputComponent,
  ],
  templateUrl: './color-form.component.html',
  styleUrl: './color-form.component.scss',
})
export class ColorFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ColorsApiService);
  private readonly lookup = inject(ColorLookupService);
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
    this.isCreateMode() ? 'colors.form.createTitle' : 'colors.form.editTitle',
  );

  readonly form = this.fb.group({
    en: this.fb.group({ title: this.titleControl() }),
    ar: this.fb.group({ title: this.titleControl() }),
    code: this.fb.control('#000000', [
      Validators.required,
      Validators.maxLength(255),
      HEX_VALIDATOR,
    ]),
  });

  /**
   * Drives the live preview. Reading `form.controls.code.value` straight from
   * the template would leave the swatch dependent on some *other* binding
   * scheduling a check — this app is zoneless, so the preview gets its own
   * reactive source.
   */
  readonly previewCode = toSignal(this.form.controls.code.valueChanges, {
    initialValue: this.form.controls.code.value,
  });

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('colors.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('colors.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'title',
      label: this.i18n.instant('colors.form.fields.title'),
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
      this.form.reset({ en: { title: '' }, ar: { title: '' }, code: '#000000' });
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
    this.normalizeCode();
    this.submitState.setFormError(null);
    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const value = this.form.getRawValue();
    const payload: ColorPayload = {
      code: value.code.trim().toUpperCase(),
      en: { title: value.en.title.trim() },
      ar: { title: value.ar.title.trim() },
    };
    const id = this.recordId();
    const request =
      id === null ? this.api.createRecord(payload) : this.api.updateRecord(id, payload);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.lookup.invalidate();
        this.toast.success(id === null ? 'colors.form.created' : 'colors.form.updated');
        this.backToList();
      },
      error: (error: ApiError) => {
        if (error.statusCode === 404) {
          this.status.set('not-found');
          this.submitState.finish();
          return;
        }
        this.submitState.fail(error, { form: this.form, defaultMessage: 'errors.generic' });
      },
    });
  }

  normalizeCode(): void {
    const value = this.form.controls.code.value.trim();
    const normalized = value.startsWith('#') ? value.toUpperCase() : `#${value.toUpperCase()}`;
    if (normalized !== this.form.controls.code.value) {
      this.form.controls.code.setValue(normalized);
    }
  }

  controlError(path: 'code'): string | null {
    return fieldError(this.form.controls[path]);
  }

  backToList(): void {
    void this.router.navigate(['/colors']);
  }

  private patch(record: Color): void {
    // `ColorResource` serializes the `translations` relation directly, so this
    // arrives as a row list rather than the locale map most resources emit;
    // `readTranslationField` accepts either.
    const translations = record.translations;

    this.form.reset({
      en: { title: readTranslationField<ColorTranslationFields>(translations, 'en', 'title') },
      ar: { title: readTranslationField<ColorTranslationFields>(translations, 'ar', 'title') },
      code: record.code,
    });
    this.form.markAsPristine();
  }

  private titleControl() {
    return this.fb.control('', [Validators.required, Validators.maxLength(255)]);
  }
}
