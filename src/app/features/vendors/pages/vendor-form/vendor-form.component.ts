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
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Vendor } from '@domain/models/vendor.model';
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
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import {
  vendorNameValidators,
  vendorPhoneValidators,
  vendorSlugValidators,
  vendorWebsiteValidators,
  validateVendorLogo,
  vendorEmailValidators,
} from '@shared/validators/vendor.validators';
import { VendorCreatePayload } from '../../models/vendor-payload.model';
import { toVendorPayload } from './vendor-form-payload';
import { VendorsApiService } from '../../services/vendors-api.service';
import { numericRouteId } from '@shared/utils/route-params';
import { PageStatus } from '@shared/utils/page-status';
import { AlertComponent } from '@shared/components/alert/alert.component';

@Component({
  selector: 'app-vendor-form',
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
    AvatarFieldComponent,
    TranslatableInputComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './vendor-form.component.html',
  styleUrl: './vendor-form.component.scss',
})
export class VendorFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly vendorId = signal<number | null>(null);
  readonly currentImageUrl = signal<string | null>(null);
  readonly logoFile = signal<File | null>(null);
  readonly logoError = signal<string | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  /** Bound into the avatar field so the logo limit is the vendor's 15,000 KB, never the avatar's 5,000 (FR-024). */
  readonly validateVendorLogo = validateVendorLogo;
  readonly titleKey = computed(() =>
    this.vendorId() ? 'vendors.form.editTitle' : 'vendors.form.createTitle',
  );
  readonly submitLabelKey = computed(() =>
    this.vendorId() ? 'vendors.actions.update' : 'vendors.actions.save',
  );

  readonly form = this.fb.group({
    en: this.fb.group({
      name: ['', vendorNameValidators()],
      description: [''],
    }),
    ar: this.fb.group({
      name: ['', vendorNameValidators()],
      description: [''],
    }),
    slug: ['', vendorSlugValidators()],
    is_active: this.fb.control<0 | 1>(1),
    email: ['', vendorEmailValidators()],
    phone: ['', vendorPhoneValidators()],
    website: ['', vendorWebsiteValidators()],
  });

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('vendors.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('vendors.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly nameFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    { controlName: 'name', label: this.i18n.instant('vendors.form.fields.name'), required: true },
    {
      controlName: 'description',
      label: this.i18n.instant('vendors.form.fields.description'),
      type: 'textarea',
    },
  ]);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.vendorId.set(numericRouteId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.logoFile() !== null;
  }

  isCreateMode(): boolean {
    return this.vendorId() === null;
  }

  reload(): void {
    const id = this.vendorId();
    if (id === null) {
      this.currentImageUrl.set(null);
      this.logoFile.set(null);
      this.logoError.set(null);
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.vendorsApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (vendor) => {
          if (!vendor) {
            this.status.set('not-found');
            return;
          }
          this.patchVendor(vendor);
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

    const logoError = this.logoError();
    if (logoError) {
      this.submitState.setFormError(logoError);
      return;
    }

    const logo = this.logoFile();
    if (logo) {
      const failure = validateVendorLogo(logo);
      if (failure) {
        this.logoError.set(failure);
        this.submitState.setFormError(failure);
        return;
      }
    }

    if (!this.submitState.begin(this.form)) {
      focusFirstInvalidControl(this.form, this.host.nativeElement);
      return;
    }

    const writeOptions = formWriteOptions();
    const id = this.vendorId();
    const request =
      id === null
        ? this.vendorsApi.create(this.toPayload(), writeOptions)
        : this.vendorsApi.update(id, this.toPayload(), writeOptions);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.logoFile.set(null);
        this.toast.success(id === null ? 'vendors.form.created' : 'vendors.form.updated');
        void this.router.navigate(['/vendors']);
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

  onLogoFile(file: File | null): void {
    if (!file) {
      this.logoFile.set(null);
      return;
    }

    const failure = validateVendorLogo(file);
    this.logoError.set(failure);
    this.logoFile.set(failure ? null : file);
  }

  onLogoValidation(message: string | null): void {
    this.logoError.set(message);
    if (message) {
      this.logoFile.set(null);
    }
  }

  controlError(controlName: 'slug' | 'is_active' | 'email' | 'phone' | 'website'): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  backToList(): void {
    void this.router.navigate(['/vendors']);
  }

  /** Pre-fills from the detail payload; `translations` always arrives (R-002). */
  private patchVendor(vendor: Vendor): void {
    this.form.reset({
      en: {
        name: translationName(vendor, 'en'),
        description: translationDescription(vendor, 'en'),
      },
      ar: {
        name: translationName(vendor, 'ar'),
        description: translationDescription(vendor, 'ar'),
      },
      slug: vendor.slug ?? '',
      is_active: vendor.is_active,
      email: vendor.email,
      phone: vendor.phone ?? '',
      website: vendor.website ?? '',
    });
    this.currentImageUrl.set(vendor.logo_url);
    this.logoFile.set(null);
    this.logoError.set(null);
    this.form.markAsPristine();
  }

  /** Create and update accept the same keys, so one builder serves both. */
  private toPayload(): VendorCreatePayload {
    return toVendorPayload(this.form.getRawValue(), this.logoFile());
  }
}

function translationName(vendor: Vendor, locale: 'en' | 'ar'): string {
  return vendor.translations.find((translation) => translation.locale === locale)?.name ?? '';
}

function translationDescription(vendor: Vendor, locale: 'en' | 'ar'): string {
  return (
    vendor.translations.find((translation) => translation.locale === locale)?.description ?? ''
  );
}
