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
import { combineLatest } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { TenantBranch } from '@domain/models/tenant-branch.model';
import { TenantsApiService } from '@features/tenants/services/tenants-api.service';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { UserInfoComponent } from '@shared/components/user-info/user-info.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { focusFirstInvalidControl } from '@shared/forms/focus-first-invalid';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { phoneE164Validator } from '@shared/validators/phone-e164.validator';
import {
  optionalTenantEmailValidators,
  tenantNameValidators,
} from '@shared/validators/tenant.validators';
import {
  TenantBranchCreatePayload,
  TenantBranchUpdatePayload,
} from '../../models/tenant-branch-payload.model';
import {
  toTenantBranchCreatePayload,
  toTenantBranchUpdatePayload,
} from './tenant-branch-form-payload';
import { TenantBranchesApiService } from '../../services/tenant-branches-api.service';

const BRANCH_ADDRESS_MAX_LENGTH = 5000;

type FormStatus = 'ready' | 'loading' | 'error' | 'not-found';

@Component({
  selector: 'app-tenant-branch-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    EntitySelectComponent,
    TranslatableInputComponent,
    UserInfoComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './tenant-branch-form.component.html',
  styleUrl: './tenant-branch-form.component.scss',
})
export class TenantBranchFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly branchesApi = inject(TenantBranchesApiService);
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
  readonly branchId = signal<number | null>(null);
  readonly fixedTenantId = signal<number | null>(null);
  /** Owning tenant shown as read-only context on edit (FR-022). */
  readonly owningTenant = signal<{ name: string; slug: string; image_url: string | null } | null>(
    null,
  );
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly titleKey = computed(() =>
    this.branchId() ? 'tenantBranches.form.editTitle' : 'tenantBranches.form.createTitle',
  );
  readonly submitLabelKey = computed(() =>
    this.branchId() ? 'tenantBranches.actions.update' : 'tenantBranches.actions.save',
  );

  readonly form = this.fb.group({
    en: this.fb.group({
      name: ['', tenantNameValidators()],
    }),
    ar: this.fb.group({
      name: ['', tenantNameValidators()],
    }),
    tenant_id: this.fb.control<number | null>(null, { validators: [Validators.required] }),
    address: this.fb.group({
      address: ['', [Validators.required, Validators.maxLength(BRANCH_ADDRESS_MAX_LENGTH)]],
      latitude: this.fb.control<number | null>(null, {
        validators: [Validators.required, Validators.min(-90), Validators.max(90)],
      }),
      longitude: this.fb.control<number | null>(null, {
        validators: [Validators.required, Validators.min(-180), Validators.max(180)],
      }),
    }),
    phone: ['', [phoneE164Validator()]],
    email: ['', optionalTenantEmailValidators()],
  });

  readonly tenantSource: EntitySelectSource = (query) =>
    this.tenantsApi.listDropdown(query.search);

  readonly locales = translatedComputed<readonly TranslatableLocale[]>(() => [
    { code: 'en', label: this.i18n.instant('tenantBranches.form.locales.en'), dir: 'ltr' },
    { code: 'ar', label: this.i18n.instant('tenantBranches.form.locales.ar'), dir: 'rtl' },
  ]);

  readonly nameFields = translatedComputed<readonly TranslatableInputField[]>(() => [
    {
      controlName: 'name',
      label: this.i18n.instant('tenantBranches.form.fields.name'),
      required: true,
    },
  ]);

  constructor() {
    combineLatest([this.route.paramMap, this.route.queryParamMap])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, queryParams]) => {
        const id = numericId(params.get('id'));
        this.branchId.set(id);
        this.fixedTenantId.set(id === null ? numericId(queryParams.get('tenantId')) : null);
        this.configureModeValidators();
        this.reload();
      });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  isCreateMode(): boolean {
    return this.branchId() === null;
  }

  reload(): void {
    const id = this.branchId();
    if (id === null) {
      this.owningTenant.set(null);
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.branchesApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (branch) => {
          if (!branch) {
            this.status.set('not-found');
            return;
          }
          this.patchBranch(branch);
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

    const writeOptions = formWriteOptions();
    const id = this.branchId();
    const request =
      id === null
        ? this.branchesApi.create(this.toCreatePayload(), writeOptions)
        : this.branchesApi.update(id, this.toUpdatePayload(), writeOptions);

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(
          id === null ? 'tenantBranches.form.created' : 'tenantBranches.form.updated',
        );
        void this.router.navigate(['/tenant-branches']);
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

  controlError(
    path:
      | 'tenant_id'
      | 'phone'
      | 'email'
      | 'address.address'
      | 'address.latitude'
      | 'address.longitude',
  ): string | null {
    const control = this.form.get(path);
    if (!control) {
      return null;
    }
    if (control.hasError('min') || control.hasError('max')) {
      if (!control.touched && !control.dirty) {
        return null;
      }
      return 'validation.invalid';
    }
    return fieldError(control);
  }

  backToList(): void {
    void this.router.navigate(['/tenant-branches']);
  }

  private configureModeValidators(): void {
    const tenantControl = this.form.controls.tenant_id;
    const fixedTenantId = this.fixedTenantId();
    if (this.isCreateMode() && fixedTenantId !== null) {
      tenantControl.setValue(fixedTenantId, { emitEvent: false });
      tenantControl.disable({ emitEvent: false });
      tenantControl.setValidators([Validators.required]);
    } else if (this.isCreateMode()) {
      tenantControl.enable({ emitEvent: false });
      tenantControl.setValidators([Validators.required]);
    } else {
      tenantControl.clearValidators();
      tenantControl.disable({ emitEvent: false });
    }
    tenantControl.updateValueAndValidity({ emitEvent: false });
  }

  /** Pre-fills from the detail payload; `translations` always arrives on show. */
  private patchBranch(branch: TenantBranch): void {
    this.form.reset({
      en: { name: translationName(branch, 'en') },
      ar: { name: translationName(branch, 'ar') },
      tenant_id: branch.tenant_id,
      address: {
        address: branch.address.address,
        latitude: branch.address.latitude,
        longitude: branch.address.longitude,
      },
      // Phone and email are never returned (B-001 / FR-028); leave blank.
      phone: '',
      email: '',
    });
    this.owningTenant.set({
      name: branch.tenant.name,
      slug: branch.tenant.slug,
      image_url: branch.tenant.image_url,
    });
    this.form.markAsPristine();
  }

  private toCreatePayload(): TenantBranchCreatePayload {
    const value = this.form.getRawValue();
    const fixedTenantId = this.fixedTenantId();
    return toTenantBranchCreatePayload(
      fixedTenantId === null ? value : { ...value, tenant_id: fixedTenantId },
    );
  }

  private toUpdatePayload(): TenantBranchUpdatePayload {
    return toTenantBranchUpdatePayload(this.form.getRawValue());
  }
}

function translationName(branch: TenantBranch, locale: 'en' | 'ar'): string {
  return branch.translations.find((translation) => translation.locale === locale)?.name ?? '';
}

function numericId(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}
