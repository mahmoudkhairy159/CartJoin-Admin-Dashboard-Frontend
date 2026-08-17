import { HttpContext } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatRadioModule } from '@angular/material/radio';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { startWith } from 'rxjs';

import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { RolePermissionType } from '@domain/enums/role-permission-type';
import { PermissionGroupView } from '@domain/models/permission-catalogue.model';
import { RoleDetail } from '@domain/models/role.model';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { PermissionMatrixComponent } from '@shared/components/permission-matrix/permission-matrix.component';
import {
  TranslatableInputComponent,
  TranslatableInputField,
  TranslatableLocale,
} from '@shared/components/translatable-input/translatable-input.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { PermissionsApiService } from '../../services/permissions-api.service';
import { RolesApiService } from '../../services/roles-api.service';

type FormStatus = 'ready' | 'loading' | 'error' | 'not-found';

@Component({
  selector: 'app-role-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatRadioModule,
    TranslatableInputComponent,
    PermissionMatrixComponent,
    ErrorStateComponent,
    NotFoundStateComponent,
  ],
  template: `
    <section class="app-panel tagus-card role-form">
      <header class="role-form__header">
        <div>
          <h1>{{ titleKey() | translate }}</h1>
          <p class="app-muted">{{ 'roles.form.subtitle' | translate }}</p>
        </div>
      </header>

      <div class="app-panel__body">
        @if (status() === 'loading') {
          <p class="role-form__loading" role="status">{{ 'roles.form.loading' | translate }}</p>
        } @else if (status() === 'not-found') {
          <app-not-found-state
            [title]="'roles.detail.notFound.title' | translate"
            [description]="'roles.detail.notFound.description' | translate"
            [actionLabel]="'roles.actions.backToList' | translate"
            (action)="backToList()"
          />
        } @else if (status() === 'error') {
          <app-error-state
            [title]="'roles.form.error.title' | translate"
            [message]="loadError() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="reload()"
          />
        } @else {
          <form class="role-form__form" [formGroup]="form" (ngSubmit)="submit()">
            @if (formError(); as summary) {
              <p class="app-form-summary" role="alert">{{ summary | translate }}</p>
            }

            <app-translatable-input [form]="form" [locales]="locales()" [fields]="fields()" />

            <fieldset class="role-form__fieldset">
              <legend>{{ 'roles.form.permissionType.legend' | translate }}</legend>
              <mat-radio-group formControlName="permission_type">
                <mat-radio-button [value]="rolePermissionType.ALL">
                  {{ 'roles.permissionType.all' | translate }}
                </mat-radio-button>
                <mat-radio-button [value]="rolePermissionType.CUSTOM">
                  {{ 'roles.permissionType.custom' | translate }}
                </mat-radio-button>
              </mat-radio-group>
            </fieldset>

            @if (isCustom()) {
              <div class="role-form__matrix">
                <h2>{{ 'roles.form.permissions.title' | translate }}</h2>
                <p class="app-muted">{{ 'roles.form.permissions.description' | translate }}</p>
                @if (permissionError(); as error) {
                  <p class="app-form-summary" role="alert">{{ error | translate }}</p>
                }
                <app-permission-matrix
                  [groups]="permissionGroups()"
                  [selectedKeys]="form.controls.permissions.value"
                  [selectAllLabel]="'roles.form.permissions.selectAll' | translate"
                  [unknownGroupLabel]="'roles.form.permissions.unknownGroup' | translate"
                  (selectionChange)="onPermissionSelection($event)"
                />
              </div>
            }

            <div class="role-form__actions">
              <button mat-flat-button color="primary" type="submit" [disabled]="busy()">
                {{ submitLabelKey() | translate }}
              </button>
              <button mat-stroked-button type="button" (click)="backToList()">
                {{ 'roles.actions.cancel' | translate }}
              </button>
            </div>
          </form>
        }
      </div>
    </section>
  `,
  styles: `
    .role-form__header {
      padding: var(--app-space-5) var(--app-space-6);
      border-block-end: 1px solid var(--app-color-border);
    }

    h1,
    h2,
    p {
      margin-top: 0;
    }

    h1 {
      margin-bottom: 6px;
      font-size: 1.25rem;
      font-weight: 700;
    }

    .role-form__form {
      display: grid;
      gap: var(--app-space-5);
    }

    .role-form__fieldset {
      display: grid;
      gap: var(--app-space-3);
      min-width: 0;
      padding: var(--app-space-4);
      border: 1px solid var(--app-color-border);
      border-radius: var(--app-radius-sm);
    }

    legend {
      padding-inline: var(--app-space-2);
      font-weight: 700;
    }

    mat-radio-group {
      display: flex;
      flex-wrap: wrap;
      gap: var(--app-space-4);
    }

    .role-form__matrix {
      display: grid;
      gap: var(--app-space-3);
    }

    .role-form__matrix h2 {
      margin-bottom: 0;
      font-size: 1.0625rem;
      font-weight: 700;
    }

    .role-form__actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--app-space-3);
    }

    .role-form__loading {
      margin: 0;
      padding: var(--app-space-8);
      text-align: center;
      color: var(--app-color-muted);
    }
  `,
})
export class RoleFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly rolesApi = inject(RolesApiService);
  private readonly permissionsApi = inject(PermissionsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly rolePermissionType = RolePermissionType;
  readonly status = signal<FormStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly roleId = signal<number | null>(null);
  readonly permissionGroups = signal<readonly PermissionGroupView[]>([]);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly titleKey = computed(() => (this.roleId() ? 'roles.form.editTitle' : 'roles.form.createTitle'));
  readonly submitLabelKey = computed(() =>
    this.roleId() ? 'roles.actions.update' : 'roles.actions.save',
  );
  readonly isCustom = signal(true);
  readonly locales = computed<readonly TranslatableLocale[]>(() => {
    this.i18n.catalogueVersion();
    return [
      { code: 'en', label: this.i18n.instant('roles.form.locales.en'), dir: 'ltr' },
      { code: 'ar', label: this.i18n.instant('roles.form.locales.ar'), dir: 'rtl' },
    ];
  });
  readonly fields = computed<readonly TranslatableInputField[]>(() => {
    this.i18n.catalogueVersion();
    return [
      {
        controlName: 'name',
        label: this.i18n.instant('roles.form.fields.name'),
        required: true,
      },
      {
        controlName: 'description',
        label: this.i18n.instant('roles.form.fields.description'),
        multiline: true,
        rows: 4,
      },
    ];
  });

  readonly form = this.fb.group({
    en: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      description: ['', [optionalDescriptionValidator]],
    }),
    ar: this.fb.group({
      name: ['', [Validators.required, Validators.maxLength(255)]],
      description: ['', [optionalDescriptionValidator]],
    }),
    permission_type: this.fb.control<RolePermissionType>(RolePermissionType.CUSTOM, {
      validators: [Validators.required],
    }),
    permissions: this.fb.control<readonly string[]>([]),
  });

  constructor() {
    this.form.controls.permission_type.valueChanges
      .pipe(startWith(this.form.controls.permission_type.value), takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.isCustom.set(value === RolePermissionType.CUSTOM);
        if (value === RolePermissionType.ALL) {
          this.form.controls.permissions.setErrors(null);
        }
      });

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericId(params.get('id'));
      this.roleId.set(id);
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  reload(): void {
    this.status.set('loading');
    this.loadPermissionsThenRole();
  }

  submit(): void {
    this.applyPermissionRequirement();

    if (!this.submitState.begin(this.form)) {
      return;
    }

    const payload = this.rolesApi.toRolePayload(this.form.getRawValue());
    const context = new HttpContext().set(SKIP_FORBIDDEN_TOAST, true);
    const id = this.roleId();
    const request = id === null
      ? this.rolesApi.create(payload, { context })
      : this.rolesApi.update(id, payload, { context });

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.toast.success(id === null ? 'roles.form.created' : 'roles.form.updated');
        void this.router.navigate(['/roles']);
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
    void this.router.navigate(['/roles']);
  }

  private loadPermissionsThenRole(): void {
    this.permissionsApi
      .catalogue()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (groups) => {
          this.permissionGroups.set(groups);
          const id = this.roleId();
          if (id === null) {
            this.status.set('ready');
            return;
          }
          this.loadRole(id);
        },
        error: (error: ApiError) => {
          this.loadError.set(error.message || 'errors.generic');
          this.status.set('error');
        },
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

  private patchRole(role: RoleDetail): void {
    this.form.reset({
      en: translationValue(role, 'en'),
      ar: translationValue(role, 'ar'),
      permission_type: role.permission_type,
      permissions: role.permissions ?? [],
    });
    this.form.markAsPristine();
  }

  private applyPermissionRequirement(): void {
    const permissions = this.form.controls.permissions;
    if (this.form.controls.permission_type.value !== RolePermissionType.CUSTOM) {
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
  const rawValue = control.value;
  const value = typeof rawValue === 'string' ? rawValue.trim() : '';
  if (!value) {
    return null;
  }
  if (value.length < 6) {
    return { minlength: { requiredLength: 6, actualLength: value.length } };
  }
  if (value.length > 5000) {
    return { maxlength: { requiredLength: 5000, actualLength: value.length } };
  }
  return null;
}

function numericId(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function translationValue(role: RoleDetail, locale: 'en' | 'ar'): { name: string; description: string } {
  const translation = role.translations.find((item) => item.locale === locale);
  return {
    name: translation?.name ?? (locale === 'en' ? role.name : ''),
    description: translation?.description ?? '',
  };
}
