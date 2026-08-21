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
import { Tenant } from '@domain/models/tenant.model';
import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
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
  optionalTenantEmailValidators,
  tenantCodeValidators,
  tenantNameValidators,
  tenantPhoneValidators,
  validateTenantLogo,
} from '@shared/validators/tenant.validators';
import { TenantCreatePayload, TenantUpdatePayload } from '../../models/tenant-payload.model';
import {
  toTenantCreatePayload,
  toTenantUpdatePayload,
} from './tenant-form-payload';
import { TenantsApiService } from '../../services/tenants-api.service';

type FormStatus = 'ready' | 'loading' | 'error' | 'not-found';

@Component({
  selector: 'app-tenant-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
  templateUrl: './tenant-form.component.html',
  styleUrl: './tenant-form.component.scss',
})
export class TenantFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly tenantsApi = inject(TenantsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly submitState = createAsyncFormSubmit();

  readonly status = signal<FormStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly tenantId = signal<number | null>(null);
  readonly currentImageUrl = signal<string | null>(null);
  readonly logoFile = signal<File | null>(null);
  readonly logoError = signal<string | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  /** Bound into the avatar field so the logo limit is the tenant's 15,000 KB, never the avatar's 5,000 (FR-024). */
  readonly validateTenantLogo = validateTenantLogo;
  readonly titleKey = computed(() =>
    this.tenantId() ? 'tenants.form.editTitle' : 'tenants.form.createTitle',
  );
  readonly submitLabelKey = computed(() =>
    this.tenantId() ? 'tenants.actions.update' : 'tenants.actions.save',
  );

  readonly form = this.fb.group({
    en: this.fb.group({
      name: ['', tenantNameValidators()],
    }),
    ar: this.fb.group({
      name: ['', tenantNameValidators()],
    }),
    code: ['', tenantCodeValidators()],
    type: this.fb.control<TenantTypeEnum | null>(null, { validators: [Validators.required] }),
    is_active: this.fb.control<0 | 1>(1, { validators: [Validators.required] }),
    email: ['', optionalTenantEmailValidators()],
    phone: ['', tenantPhoneValidators()],
  });

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('tenants.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('tenants.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly nameFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    { controlName: 'name', label: this.i18n.instant('tenants.form.fields.name'), required: true },
  ]);

  readonly typeOptions = translatedComputed<readonly { value: TenantTypeEnum; label: string }[]>(
    () =>
      (Object.keys(TenantTypeEnum) as (keyof typeof TenantTypeEnum)[]).map((name) => ({
        value: TenantTypeEnum[name],
        label: this.i18n.instant(`tenants.type.${name}`),
      })),
  );

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.tenantId.set(numericId(params.get('id')));
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.logoFile() !== null;
  }

  isCreateMode(): boolean {
    return this.tenantId() === null;
  }

  reload(): void {
    const id = this.tenantId();
    if (id === null) {
      this.currentImageUrl.set(null);
      this.logoFile.set(null);
      this.logoError.set(null);
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.tenantsApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (tenant) => {
          if (!tenant) {
            this.status.set('not-found');
            return;
          }
          this.patchTenant(tenant);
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
      const failure = validateTenantLogo(logo);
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
    const id = this.tenantId();
    const request =
      id === null
        ? this.tenantsApi.create(this.toCreatePayload(), writeOptions)
        : this.tenantsApi.update(id, this.toUpdatePayload(), writeOptions);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.logoFile.set(null);
        this.toast.success(id === null ? 'tenants.form.created' : 'tenants.form.updated');
        void this.router.navigate(['/tenants']);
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

    const failure = validateTenantLogo(file);
    this.logoError.set(failure);
    this.logoFile.set(failure ? null : file);
  }

  onLogoValidation(message: string | null): void {
    this.logoError.set(message);
    if (message) {
      this.logoFile.set(null);
    }
  }

  controlError(controlName: 'code' | 'type' | 'is_active' | 'email' | 'phone'): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  backToList(): void {
    void this.router.navigate(['/tenants']);
  }

  /** Pre-fills from the detail payload; `translations` always arrives (R-002). */
  private patchTenant(tenant: Tenant): void {
    this.form.reset({
      en: { name: translationName(tenant, 'en') },
      ar: { name: translationName(tenant, 'ar') },
      // `code` is create-only (FR-021): the control exists but is neither
      // rendered nor populated in edit mode.
      code: '',
      type: tenant.type,
      is_active: tenant.is_active,
      email: tenant.email ?? '',
      phone: tenant.phone,
    });
    this.currentImageUrl.set(tenant.image_url);
    this.logoFile.set(null);
    this.logoError.set(null);
    this.form.markAsPristine();
  }

  private toCreatePayload(): TenantCreatePayload {
    return toTenantCreatePayload(this.form.getRawValue(), this.logoFile());
  }

  private toUpdatePayload(): TenantUpdatePayload {
    return toTenantUpdatePayload(this.form.getRawValue(), this.logoFile());
  }
}

function translationName(tenant: Tenant, locale: 'en' | 'ar'): string {
  return tenant.translations.find((translation) => translation.locale === locale)?.name ?? '';
}

function numericId(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}
