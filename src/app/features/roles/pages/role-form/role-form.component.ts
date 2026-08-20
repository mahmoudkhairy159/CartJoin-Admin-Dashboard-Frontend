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
import { MatCardModule } from '@angular/material/card';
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
    MatCardModule,
    MatRadioModule,
    TranslatableInputComponent,
    PermissionMatrixComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  template: `
    <!-- forms/basic-form composition: one tagus-card with an h5 header and the
         labelled fields inside mat-card-content. -->
    <mat-card class="mb-25 tagus-card">
      <mat-card-header>
        <h5 class="mb-0">{{ titleKey() | translate }}</h5>
      </mat-card-header>

      <mat-card-content>
        @if (status() === 'loading') {
          <app-loading-block [label]="'roles.form.loading' | translate" />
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
              <p class="role-form__summary" role="alert">{{ summary | translate }}</p>
            }

            <app-translatable-input [form]="form" [locales]="locales()" [fields]="fields()" />

            <fieldset class="role-form__permission-type">
              <legend class="d-block mb-12 fw-semibold gray-color">
                {{ 'roles.form.permissionType.legend' | translate }}
              </legend>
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
              <section class="role-form__permissions">
                <h5 class="fw-semibold mb-0">{{ 'roles.form.permissions.title' | translate }}</h5>
                <p class="muted-color">
                  {{ 'roles.form.permissions.description' | translate }}
                </p>
                @if (permissionError(); as error) {
                  <p class="role-form__summary" role="alert">{{ error | translate }}</p>
                }
                <app-permission-matrix
                  [groups]="permissionGroups()"
                  [selectedKeys]="form.controls.permissions.value"
                  [selectAllLabel]="'roles.form.permissions.selectAll' | translate"
                  [unknownGroupLabel]="'roles.form.permissions.unknownGroup' | translate"
                  (selectionChange)="onPermissionSelection($event)"
                />
              </section>
            }

            <div class="d-flex flex-wrap role-form__actions role-form__actions--sticky">
              <button
                mat-flat-button
                class="tagus"
                type="submit"
                [disabled]="busy()"
                [attr.aria-busy]="busy()"
              >
                {{ (busy() ? 'roles.form.submitting' : submitLabelKey()) | translate }}
              </button>
              <button
                mat-flat-button
                class="gray"
                type="button"
                [disabled]="busy()"
                (click)="backToList()"
              >
                {{ 'roles.actions.cancel' | translate }}
              </button>
            </div>
          </form>
        }
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    .role-form__form {
      display: grid;
      gap: 20px;
    }

    /* Tagus ships no form-level error row; composed from the danger token the
       way the shared entity-select renders its field error. */
    .role-form__summary {
      margin: 0;
      color: var(--dangerColor);
      font-size: 13px;
    }

    .role-form__permission-type {
      min-width: 0;
      padding: 0;
      border: none;
    }

    .role-form__permission-type legend {
      padding: 0;
    }

    mat-radio-group {
      display: flex;
      flex-wrap: wrap;
      gap: 15px;
    }

    .role-form__permissions {
      display: grid;
      gap: 12px;
    }

    .role-form__permissions p {
      margin: 0;
    }

    .role-form__actions {
      gap: 10px;
    }

    .role-form__actions--sticky {
      position: sticky;
      bottom: 0;
      z-index: 2;
      margin-block-start: 8px;
      padding-block: 12px;
      background: var(--whiteColor);
      border-block-start: 1px solid #eef0f7;
    }

    :host-context(body.dark-theme) .role-form__actions--sticky {
      background: #1e2227;
      border-block-start-color: rgba(255, 255, 255, 0.1);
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
  readonly titleKey = computed(() =>
    this.roleId() ? 'roles.form.editTitle' : 'roles.form.createTitle',
  );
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
      .pipe(
        startWith(this.form.controls.permission_type.value),
        takeUntilDestroyed(this.destroyRef),
      )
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
    const request =
      id === null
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

function translationValue(
  role: RoleDetail,
  locale: 'en' | 'ar',
): { name: string; description: string } {
  const translation = role.translations.find((item) => item.locale === locale);
  return {
    name: translation?.name ?? (locale === 'en' ? role.name : ''),
    description: translation?.description ?? '',
  };
}
