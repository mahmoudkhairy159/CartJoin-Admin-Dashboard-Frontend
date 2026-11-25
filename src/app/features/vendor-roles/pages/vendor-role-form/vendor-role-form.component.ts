import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatRadioModule } from '@angular/material/radio';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { startWith } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { VendorRolePermissionType } from '@domain/enums/vendor-role-permission-type';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { VendorRole } from '@domain/models/vendor-role.model';
import { VendorsApiService } from '@features/vendors/services/vendors-api.service';
import { EntitySelectComponent } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { PermissionMatrixComponent } from '@shared/components/permission-matrix/permission-matrix.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { formWriteOptions } from '@shared/forms/form-write-options';
import { positiveIntegerQueryValue } from '@shared/utils/list-query';
import { PageStatus } from '@shared/utils/page-status';
import { numericRouteId } from '@shared/utils/route-params';
import { VendorPermissionsApiService } from '../../services/vendor-permissions-api.service';
import { VendorRolesApiService } from '../../services/vendor-roles-api.service';
import { AlertComponent } from '@shared/components/alert/alert.component';

@Component({
  selector: 'app-vendor-role-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatRadioModule,
    EntitySelectComponent,
    TranslatableInputComponent,
    PermissionMatrixComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './vendor-role-form.component.html',
  styleUrl: './vendor-role-form.component.scss',
})
export class VendorRoleFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly rolesApi = inject(VendorRolesApiService);
  private readonly permissionsApi = inject(VendorPermissionsApiService);
  private readonly vendorsApi = inject(VendorsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly rolePermissionType = VendorRolePermissionType;
  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly roleId = signal<number | null>(null);
  readonly contextVendorId = signal<number | null>(null);
  readonly vendorLocked = signal(false);
  readonly permissionGroups = signal<readonly PermissionGroupView[]>([]);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly isCreate = computed(() => this.roleId() === null);
  readonly titleKey = computed(() =>
    this.isCreate() ? 'vendorRoles.form.createTitle' : 'vendorRoles.form.editTitle',
  );
  readonly submitLabelKey = computed(() =>
    this.isCreate() ? 'vendorRoles.actions.save' : 'vendorRoles.actions.update',
  );
  readonly isCustom = signal(true);
  readonly vendorSource = (query: { search?: string; per_page?: number; page?: number }) =>
    this.vendorsApi.listDropdown(query.search, query.per_page, query.page, 1);
  readonly locales = computed<readonly TranslatableLocale[]>(() => {
    this.i18n.catalogueVersion();
    return [
      { code: 'en', label: this.i18n.instant('vendorRoles.form.locales.en'), dir: 'ltr' },
      { code: 'ar', label: this.i18n.instant('vendorRoles.form.locales.ar'), dir: 'rtl' },
    ];
  });
  readonly fields = computed<readonly TranslatableInputField[]>(() => {
    this.i18n.catalogueVersion();
    return [
      {
        controlName: 'name',
        label: this.i18n.instant('vendorRoles.form.fields.name'),
        required: true,
      },
      {
        controlName: 'description',
        label: this.i18n.instant('vendorRoles.form.fields.description'),
        multiline: true,
        rows: 4,
      },
    ];
  });

  readonly form = this.fb.group({
    vendor_id: this.fb.control<number | null>(null),
    en: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      description: ['', [optionalDescriptionValidator]],
    }),
    ar: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      description: ['', [optionalDescriptionValidator]],
    }),
    permission_type: this.fb.control<VendorRolePermissionType>(VendorRolePermissionType.CUSTOM, {
      validators: [Validators.required],
    }),
    permissions: this.fb.control<readonly string[]>([]),
  });

  constructor() {
    this.form.controls.permission_type.valueChanges
      .pipe(
        startWith(this.form.controls.permission_type.value),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((value) => {
        this.isCustom.set(value === VendorRolePermissionType.CUSTOM);
        if (value === VendorRolePermissionType.ALL) {
          this.form.controls.permissions.setErrors(null);
        }
      });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
      this.roleId.set(id);
      const vendorId =
        positiveIntegerQueryValue(this.route.snapshot.queryParamMap.get('vendorId')) ?? null;
      this.contextVendorId.set(vendorId);
      this.vendorLocked.set(
        id === null && this.route.snapshot.queryParamMap.get('lockVendor') === '1',
      );
      if (id === null) {
        this.form.controls.vendor_id.setValidators(Validators.required);
        if (vendorId) {
          this.form.controls.vendor_id.setValue(vendorId);
        }
        if (vendorId && this.vendorLocked()) {
          this.form.controls.vendor_id.disable({ emitEvent: false });
        } else {
          this.form.controls.vendor_id.enable({ emitEvent: false });
        }
      } else {
        this.form.controls.vendor_id.clearValidators();
      }
      this.form.controls.vendor_id.updateValueAndValidity({ emitEvent: false });
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    this.status.set('loading');
    this.permissionsApi
      .catalogue()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (groups) => {
          this.permissionGroups.set(groups);
          const id = this.roleId();
          if (id === null) {
            this.status.set('ready');
          } else {
            this.loadRole(id);
          }
        },
        error: (error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  submit(): void {
    this.applyPermissionRequirement();
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    const id = this.roleId();
    const request =
      id === null
        ? this.rolesApi.create(
            this.rolesApi.toCreatePayload({
              vendor_id: raw.vendor_id!,
              en: raw.en,
              ar: raw.ar,
              permission_type: raw.permission_type,
              permissions: raw.permissions,
            }),
            formWriteOptions(),
          )
        : this.rolesApi.update(
            id,
            this.rolesApi.toUpdatePayload({
              en: raw.en,
              ar: raw.ar,
              permission_type: raw.permission_type,
              permissions: raw.permissions,
            }),
            formWriteOptions(),
          );

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'vendorRoles.form.created' : 'vendorRoles.form.updated');
        void this.router.navigate(['/vendor-roles'], {
          queryParams: { vendorId: id === null ? raw.vendor_id : this.contextVendorId() },
        });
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

  onPermissionSelection(keys: readonly string[]): void {
    this.form.controls.permissions.setValue([...keys]);
    this.form.controls.permissions.markAsDirty();
    this.form.controls.permissions.setErrors(null);
  }

  permissionError(): string | null {
    return fieldError(this.form.controls.permissions);
  }

  backToList(): void {
    void this.router.navigate(['/vendor-roles'], {
      queryParams: { vendorId: this.contextVendorId() },
    });
  }

  private loadRole(id: number): void {
    this.rolesApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (role) => {
          if (!role) {
            this.status.set('not-found');
            return;
          }
          this.patchRole(role);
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

  private patchRole(role: VendorRole): void {
    this.contextVendorId.set(role.vendor_id);
    this.form.reset({
      vendor_id: null,
      en: translationValue(role, 'en'),
      ar: translationValue(role, 'ar'),
      permission_type: role.permission_type,
      permissions: role.permissions ?? [],
    });
    this.form.markAsPristine();
  }

  private applyPermissionRequirement(): void {
    const permissions = this.form.controls.permissions;
    if (this.form.controls.permission_type.value !== VendorRolePermissionType.CUSTOM) {
      permissions.setErrors(null);
      return;
    }
    if (permissions.value.length === 0) {
      permissions.setErrors({ required: true });
      permissions.markAsTouched();
    }
  }
}

function optionalDescriptionValidator(control: AbstractControl): ValidationErrors | null {
  const value = typeof control.value === 'string' ? control.value.trim() : '';
  if (!value) return null;
  if (value.length < 3) return { minlength: { requiredLength: 3, actualLength: value.length } };
  if (value.length > 5000)
    return { maxlength: { requiredLength: 5000, actualLength: value.length } };
  return null;
}

function translationValue(
  role: VendorRole,
  locale: 'en' | 'ar',
): { name: string; description: string } {
  const translation = role.translations.find((item) => item.locale === locale);
  return {
    name: translation?.name ?? (locale === 'en' ? role.name : ''),
    description: translation?.description ?? '',
  };
}
