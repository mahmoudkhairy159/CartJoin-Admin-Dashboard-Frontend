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
import { LatLng } from '@core/maps/geocoding.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { City, Country, State } from '@domain/models/geo.model';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { LocationPickerFieldComponent } from '@shared/components/location-picker/location-picker-field.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { timezoneValidator } from '@shared/forms/timezone.validator';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { translationField } from '@shared/utils/translations';
import { GeoCascadeComponent } from '../../components/geo-cascade/geo-cascade.component';
import { GeoLevelConfig, geoLevelConfig } from '../../geo-level.config';
import { GeoLookupService } from '../../services/geo-lookup.service';
import { GeoRecord, GeoResourceService } from '../../services/geo-resource.service';
import { GeoFormValue, toGeoPayload } from './geo-form-payload';
import { CurrencyLookupService } from '../../../currencies/services/currency-lookup.service';
import { TimezoneSelectComponent } from '@shared/components/timezone-select/timezone-select.component';
import { AlertComponent } from '@shared/components/alert/alert.component';

const NAME_MAX_LENGTH = 255;
const CODE_MAX_LENGTH = 10;
const TIMEZONE_MAX_LENGTH = 64;

/** Bounds a manually-entered point; the map itself cannot produce an invalid one. */
function latLngRangeValidator(): ValidatorFn {
  return (control) => {
    const value = control.value as LatLng | null;
    if (!value) {
      return null;
    }

    const inRange =
      value.latitude >= -90 &&
      value.latitude <= 90 &&
      value.longitude >= -180 &&
      value.longitude <= 180;

    return inRange ? null : { latLngRange: true };
  };
}

/**
 * The create and edit form for all three geo levels.
 *
 * Which level it edits comes from the route's `geoLevel` data. The shared 80% —
 * translatable names, coordinates, the required active flag, 422 mapping, the
 * unsaved-changes guard — is written once; the differences are three
 * conditional blocks driven by {@link GeoLevelConfig.fields}.
 *
 * Two contract details shape the whole component:
 *
 * - **`PUT` is a full replacement.** No rule in the Area module is `sometimes`,
 *   so an edit resends every field. There is no "only send what changed" path
 *   here, and there must not be: an omitted required field is a 422.
 * - **Writes are message-only.** Create answers 201 and update 200, both with
 *   no `data`, so the screen navigates back to the list rather than trying to
 *   read the saved record out of the response.
 */
@Component({
  selector: 'app-geo-form',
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
    EntitySelectComponent,
    GeoCascadeComponent,
    LocationPickerFieldComponent,
    TimezoneSelectComponent,
    TranslatableInputComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './geo-form.component.html',
  styleUrl: './geo-form.component.scss',
})
export class GeoFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly geoApi = inject(GeoResourceService);
  private readonly lookup = inject(GeoLookupService);
  private readonly currencyLookup = inject(CurrencyLookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly config: GeoLevelConfig = geoLevelConfig(this.route.snapshot.data['geoLevel'] as string);

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly recordId = signal<number | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreateMode = computed(() => this.recordId() === null);
  readonly titleKey = computed(() =>
    this.isCreateMode()
      ? `${this.config.namespace}.form.createTitle`
      : `${this.config.namespace}.form.editTitle`,
  );

  readonly form = this.fb.group({
    en: this.fb.group({ name: this.nameControl() }),
    ar: this.fb.group({ name: this.nameControl() }),
    code: this.fb.control('', this.codeValidators()),
    phone_code: this.fb.control('', this.phoneCodeValidators()),
    timezone: this.fb.control('', this.timezoneValidators()),
    currency_id: this.fb.control<number | null>(null, this.currencyValidators()),
    country_id: this.fb.control<number | null>(null, this.parentValidators(this.config.fields.country)),
    state_id: this.fb.control<number | null>(null, this.parentValidators(this.config.fields.state)),
    // One control for the pair: a half-picked point is not a point, and the map
    // hands both numbers back together.
    location: this.fb.control<LatLng | null>(null, [
      Validators.required,
      latLngRangeValidator(),
    ]),
    is_active: this.fb.control(true),
  });

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('geo.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('geo.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly translatableFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'name',
      label: this.i18n.instant(`${this.config.namespace}.form.fields.name`),
      required: true,
    },
  ]);

  readonly currencySource = (query: { search?: string; per_page: number }) =>
    this.currencyLookup.activeCurrencies(query);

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
      this.form.reset({ is_active: true, currency_id: null, timezone: '' });
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.geoApi
      .show(this.config.level, id)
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

    const payload = toGeoPayload(this.config.level, this.form.getRawValue() as GeoFormValue);
    const id = this.recordId();
    const writeOptions = formWriteOptions();
    const request =
      id === null
        ? this.geoApi.create(this.config.level, payload, writeOptions)
        : this.geoApi.update(this.config.level, id, payload, writeOptions);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        // The saved record can now appear in — or vanish from — any picker at
        // this level or below, so every cached feed for them is dropped.
        this.lookup.invalidate(this.config.level);
        this.toast.success(
          id === null
            ? `${this.config.namespace}.form.created`
            : `${this.config.namespace}.form.updated`,
        );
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

  controlError(path: 'code' | 'phone_code' | 'location'): string | null {
    const control = this.form.get(path);
    return control ? fieldError(control) : null;
  }

  backToList(): void {
    void this.router.navigate(['/geo', this.config.route]);
  }

  private patch(record: GeoRecord): void {
    const country = record as Partial<State & City>;

    this.form.reset({
      en: { name: translationField(record.translations, 'en', 'name') },
      ar: { name: translationField(record.translations, 'ar', 'name') },
      code: (record as Partial<Country & State>).code ?? '',
      phone_code: (record as Partial<Country>).phone_code ?? '',
      timezone: (record as Partial<Country>).timezone ?? '',
      currency_id: (record as Partial<Country>).currencyId ?? null,
      country_id: country.country_id ?? null,
      state_id: country.state_id ?? null,
      // Decimal strings off the wire; the picker's value is numeric.
      location: toLatLng(record.latitude, record.longitude),
      is_active: record.is_active === 1,
    });

    this.form.markAsPristine();
  }

  private nameControl() {
    return this.fb.control('', [Validators.required, Validators.maxLength(NAME_MAX_LENGTH)]);
  }

  private codeValidators(): ValidatorFn[] {
    // Required and unique on countries, freely nullable on states, absent on
    // cities. Uniqueness is server-side only — a 422 on `code` maps straight
    // back onto this control.
    switch (this.config.fields.code) {
      case 'required':
        return [Validators.required, Validators.maxLength(CODE_MAX_LENGTH)];
      case 'optional':
        return [Validators.maxLength(CODE_MAX_LENGTH)];
      case 'none':
        return [];
    }
  }

  private phoneCodeValidators(): ValidatorFn[] {
    // The platform has no format rule at all for `phone_code`, so the UI
    // constrains it lightly rather than strictly: legacy rows exist that would
    // fail a stricter pattern, and they must remain editable.
    return this.config.fields.phoneCode
      ? [Validators.required, Validators.maxLength(CODE_MAX_LENGTH)]
      : [];
  }

  private timezoneValidators(): ValidatorFn[] {
    return this.config.level === 'country'
      ? [Validators.required, Validators.maxLength(TIMEZONE_MAX_LENGTH), timezoneValidator()]
      : [];
  }

  private currencyValidators(): ValidatorFn[] {
    return this.config.level === 'country' ? [Validators.required] : [];
  }

  private parentValidators(present: boolean): ValidatorFn[] {
    return present ? [Validators.required] : [];
  }
}

/**
 * Coerces the platform's `DECIMAL(10,7)` strings into the numeric pair the map
 * picker holds, rejecting a half-present or unparseable coordinate.
 */
function toLatLng(
  latitude: string | null | undefined,
  longitude: string | null | undefined,
): LatLng | null {
  if (latitude == null || longitude == null) {
    return null;
  }

  const lat = Number(latitude);
  const lng = Number(longitude);

  return Number.isFinite(lat) && Number.isFinite(lng) ? { latitude: lat, longitude: lng } : null;
}
