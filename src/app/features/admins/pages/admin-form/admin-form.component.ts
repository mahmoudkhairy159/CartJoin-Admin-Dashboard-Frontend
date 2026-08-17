import { HttpContext } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PermissionKey } from '@core/authorization/permission-keys';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Administrator } from '@domain/models/admin.model';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
import { EntitySelectComponent, EntitySelectSource } from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import {
  adminEmailValidators,
  adminNameValidators,
  adminPasswordConfirmationValidators,
  adminPasswordValidators,
  adminPhoneValidators,
  optionalAdminBirthDateValidators,
  optionalAdminUsernameValidators,
  validateAdminAvatar,
} from '@shared/validators/admin-auth.validators';
import { RolesApiService } from '@features/roles/services/roles-api.service';
import { AdminCreatePayload, AdminUpdatePayload } from '../../models/admin-payload.model';
import { AdminsApiService } from '../../services/admins-api.service';

const ADMINS_CREATE_PERMISSION = 'admins.create' satisfies PermissionKey;
const ADMINS_UPDATE_PERMISSION = 'admins.update' satisfies PermissionKey;

type FormStatus = 'ready' | 'loading' | 'error' | 'not-found';

@Component({
  selector: 'app-admin-form',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    AvatarFieldComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    NotFoundStateComponent,
  ],
  template: `
    <section class="app-panel tagus-card admin-form">
      <header class="admin-form__header">
        <div>
          <h1>{{ titleKey() | translate }}</h1>
          <p class="app-muted">{{ 'admins.form.subtitle' | translate }}</p>
        </div>
      </header>

      <div class="app-panel__body">
        @if (status() === 'loading') {
          <p class="admin-form__loading" role="status">{{ 'admins.form.loading' | translate }}</p>
        } @else if (status() === 'not-found') {
          <app-not-found-state
            [title]="'admins.detail.notFound.title' | translate"
            [description]="'admins.detail.notFound.description' | translate"
            [actionLabel]="'admins.actions.backToList' | translate"
            (action)="backToList()"
          />
        } @else if (status() === 'error') {
          <app-error-state
            [title]="'admins.form.error.title' | translate"
            [message]="loadError() | translate"
            [retryLabel]="'actions.retry' | translate"
            (retry)="reload()"
          />
        } @else {
          <form class="admin-form__form" [formGroup]="form" (ngSubmit)="submit()">
            @if (formError(); as summary) {
              <p class="app-form-summary" role="alert">{{ summary | translate }}</p>
            }

            <app-avatar-field
              [currentImageUrl]="currentImageUrl()"
              [displayName]="form.controls.name.value"
              [disabled]="busy()"
              (fileChange)="onAvatarFile($event)"
              (validationChange)="onAvatarValidation($event)"
            />

            <div class="admin-form__grid">
              <mat-form-field appearance="outline">
                <mat-label>{{ 'admins.form.fields.name' | translate }}</mat-label>
                <input matInput formControlName="name" />
                @if (controlError('name'); as error) {
                  <mat-error>{{ error | translate }}</mat-error>
                }
              </mat-form-field>

              @if (isCreateMode()) {
                <mat-form-field appearance="outline" data-testid="admin-username">
                  <mat-label>{{ 'admins.form.fields.username' | translate }}</mat-label>
                  <input matInput formControlName="username" />
                  @if (controlError('username'); as error) {
                    <mat-error>{{ error | translate }}</mat-error>
                  }
                </mat-form-field>
              }

              <mat-form-field appearance="outline">
                <mat-label>{{ 'admins.form.fields.email' | translate }}</mat-label>
                <input matInput type="email" formControlName="email" />
                @if (controlError('email'); as error) {
                  <mat-error>{{ error | translate }}</mat-error>
                }
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>{{ 'admins.form.fields.phone' | translate }}</mat-label>
                <input matInput type="tel" formControlName="phone" />
                @if (controlError('phone'); as error) {
                  <mat-error>{{ error | translate }}</mat-error>
                }
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>{{ 'admins.form.fields.birthDate' | translate }}</mat-label>
                <input matInput type="date" formControlName="birth_date" />
                @if (controlError('birth_date'); as error) {
                  <mat-error>{{ error | translate }}</mat-error>
                }
              </mat-form-field>

              <app-entity-select
                formControlName="role_id"
                [label]="'admins.form.fields.role' | translate"
                [placeholder]="'admins.form.placeholders.role' | translate"
                [source]="roleSource"
              />

              <mat-form-field appearance="outline">
                <mat-label>{{ 'admins.form.fields.active' | translate }}</mat-label>
                <mat-select formControlName="is_active">
                  <mat-option [value]="1">{{ 'admins.status.active' | translate }}</mat-option>
                  <mat-option [value]="0">{{ 'admins.status.inactive' | translate }}</mat-option>
                </mat-select>
                @if (controlError('is_active'); as error) {
                  <mat-error>{{ error | translate }}</mat-error>
                }
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>{{ 'admins.form.fields.blocked' | translate }}</mat-label>
                <mat-select formControlName="blocked">
                  <mat-option [value]="0">{{ 'admins.status.notBlocked' | translate }}</mat-option>
                  <mat-option [value]="1">{{ 'admins.status.blocked' | translate }}</mat-option>
                </mat-select>
                @if (controlError('blocked'); as error) {
                  <mat-error>{{ error | translate }}</mat-error>
                }
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>{{ passwordLabelKey() | translate }}</mat-label>
                <input matInput type="password" formControlName="password" />
                @if (controlError('password'); as error) {
                  <mat-error>{{ error | translate }}</mat-error>
                }
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>{{ 'admins.form.fields.passwordConfirmation' | translate }}</mat-label>
                <input matInput type="password" formControlName="password_confirmation" />
                @if (controlError('password_confirmation'); as error) {
                  <mat-error>{{ error | translate }}</mat-error>
                }
              </mat-form-field>
            </div>

            <div class="admin-form__actions">
              <button mat-flat-button color="primary" type="submit" [disabled]="busy()">
                {{ submitLabelKey() | translate }}
              </button>
              <button mat-stroked-button type="button" (click)="backToList()">
                {{ 'admins.actions.cancel' | translate }}
              </button>
            </div>
          </form>
        }
      </div>
    </section>
  `,
  styles: `
    .admin-form__header {
      padding: var(--app-space-5) var(--app-space-6);
      border-block-end: 1px solid var(--app-color-border);
    }

    h1 {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 700;
    }

    .admin-form__header p {
      margin: 6px 0 0;
    }

    .admin-form__form {
      display: grid;
      gap: var(--app-space-5);
    }

    .admin-form__grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--app-space-4);
    }

    app-entity-select {
      min-width: 0;
    }

    .admin-form__actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--app-space-3);
    }

    .admin-form__loading {
      margin: 0;
      padding: var(--app-space-8);
      color: var(--app-color-muted);
      text-align: center;
    }

    @media (max-width: 767px) {
      .admin-form__grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class AdminFormComponent implements CanLeaveWithUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly adminsApi = inject(AdminsApiService);
  private readonly rolesApi = inject(RolesApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly adminsCreatePermission = ADMINS_CREATE_PERMISSION;
  readonly adminsUpdatePermission = ADMINS_UPDATE_PERMISSION;
  readonly status = signal<FormStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly adminId = signal<number | null>(null);
  readonly currentImageUrl = signal<string | null>(null);
  readonly avatarFile = signal<File | null>(null);
  readonly avatarError = signal<string | null>(null);
  readonly busy = this.submitState.busy;
  readonly formError = this.submitState.formError;
  readonly titleKey = computed(() =>
    this.adminId() ? 'admins.form.editTitle' : 'admins.form.createTitle',
  );
  readonly submitLabelKey = computed(() =>
    this.adminId() ? 'admins.actions.update' : 'admins.actions.save',
  );
  readonly passwordLabelKey = computed(() =>
    this.adminId() ? 'admins.form.fields.newPassword' : 'admins.form.fields.password',
  );

  readonly form = this.fb.group({
    name: ['', adminNameValidators()],
    username: ['', optionalAdminUsernameValidators()],
    email: ['', adminEmailValidators()],
    phone: ['', adminPhoneValidators()],
    birth_date: ['', optionalAdminBirthDateValidators()],
    is_active: this.fb.control<0 | 1>(1, { validators: [Validators.required] }),
    blocked: this.fb.control<0 | 1>(0, { validators: [Validators.required] }),
    role_id: this.fb.control<number | null>(null, { validators: [Validators.required] }),
    password: ['', adminPasswordValidators('password_confirmation')],
    password_confirmation: ['', adminPasswordConfirmationValidators()],
  });

  readonly roleSource: EntitySelectSource = (query) => this.rolesApi.listDropdown(query.search);

  constructor() {
    this.form.controls.password_confirmation.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.password.updateValueAndValidity({ onlySelf: true }));

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericId(params.get('id'));
      this.adminId.set(id);
      this.configureModeValidators();
      this.reload();
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty || this.avatarFile() !== null;
  }

  isCreateMode(): boolean {
    return this.adminId() === null;
  }

  reload(): void {
    const id = this.adminId();
    if (id === null) {
      this.currentImageUrl.set(null);
      this.avatarFile.set(null);
      this.avatarError.set(null);
      this.status.set('ready');
      return;
    }

    this.status.set('loading');
    this.adminsApi
      .show(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (admin) => {
          if (!admin) {
            this.status.set('not-found');
            return;
          }
          this.patchAdmin(admin);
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
    this.configureModeValidators();
    this.submitState.setFormError(null);

    const avatarError = this.avatarError();
    if (avatarError) {
      this.submitState.setFormError(avatarError);
      return;
    }

    const avatar = this.avatarFile();
    if (avatar) {
      const validationError = validateAdminAvatar(avatar);
      if (validationError) {
        this.avatarError.set(validationError);
        this.submitState.setFormError(validationError);
        return;
      }
    }

    if (!this.submitState.begin(this.form)) {
      return;
    }

    const context = new HttpContext().set(SKIP_FORBIDDEN_TOAST, true);
    const id = this.adminId();
    const request = id === null
      ? this.adminsApi.create(this.toCreatePayload(), { context })
      : this.adminsApi.update(id, this.toUpdatePayload(), { context });

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.markAsPristine();
        this.avatarFile.set(null);
        this.toast.success(id === null ? 'admins.form.created' : 'admins.form.updated');
        void this.router.navigate(['/admins']);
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

  onAvatarFile(file: File | null): void {
    if (!file) {
      this.avatarFile.set(null);
      return;
    }

    const failure = validateAdminAvatar(file);
    this.avatarError.set(failure);
    this.avatarFile.set(failure ? null : file);
  }

  onAvatarValidation(message: string | null): void {
    this.avatarError.set(message);
    if (message) {
      this.avatarFile.set(null);
    }
  }

  controlError(controlName: keyof typeof this.form.controls): string | null {
    return fieldError(this.form.controls[controlName]);
  }

  backToList(): void {
    void this.router.navigate(['/admins']);
  }

  private configureModeValidators(): void {
    if (this.isCreateMode()) {
      this.form.controls.username.setValidators(optionalAdminUsernameValidators());
      this.form.controls.password.setValidators(adminPasswordValidators('password_confirmation'));
      this.form.controls.password_confirmation.setValidators(adminPasswordConfirmationValidators());
    } else {
      this.form.controls.username.clearValidators();
      const password = this.form.controls.password.value.trim();
      const confirmation = this.form.controls.password_confirmation.value.trim();
      const changesPassword = Boolean(password || confirmation);
      this.form.controls.password.setValidators(
        changesPassword ? adminPasswordValidators('password_confirmation') : optionalPasswordValidators(),
      );
      this.form.controls.password_confirmation.setValidators(
        changesPassword ? adminPasswordConfirmationValidators() : [],
      );
    }

    this.form.controls.username.updateValueAndValidity({ onlySelf: true, emitEvent: false });
    this.form.controls.password.updateValueAndValidity({ onlySelf: true, emitEvent: false });
    this.form.controls.password_confirmation.updateValueAndValidity({
      onlySelf: true,
      emitEvent: false,
    });
  }

  private patchAdmin(admin: Administrator): void {
    this.form.reset({
      name: admin.name,
      username: '',
      email: admin.email,
      phone: admin.phone,
      birth_date: admin.birth_date ?? '',
      is_active: admin.is_active,
      blocked: admin.blocked,
      role_id: admin.role.id,
      password: '',
      password_confirmation: '',
    });
    this.currentImageUrl.set(admin.image_url);
    this.avatarFile.set(null);
    this.avatarError.set(null);
    this.configureModeValidators();
    this.form.markAsPristine();
  }

  private toCreatePayload(): AdminCreatePayload {
    const value = this.form.getRawValue();
    const payload: AdminCreatePayload = {
      name: value.name,
      email: value.email,
      phone: value.phone,
      birth_date: normalizeOptionalText(value.birth_date),
      is_active: value.is_active,
      blocked: value.blocked,
      role_id: value.role_id ?? 0,
      password: value.password,
      password_confirmation: value.password_confirmation,
    };
    const username = value.username.trim();
    if (username) {
      payload.username = username;
    }
    const image = this.avatarFile();
    if (image) {
      payload.image = image;
    }
    return payload;
  }

  private toUpdatePayload(): AdminUpdatePayload {
    const value = this.form.getRawValue();
    // Do not replicate the self-security-field privilege rule client-side: whether the actor may
    // change their own role, active state, or blocked state depends on server-only grant state.
    // Per FR-005, the form submits and renders the server's localized refusal message inline.
    const payload: AdminUpdatePayload = {
      name: value.name,
      email: value.email,
      phone: value.phone,
      birth_date: normalizeOptionalText(value.birth_date),
      is_active: value.is_active,
      blocked: value.blocked,
      role_id: value.role_id ?? 0,
    };
    const password = value.password.trim();
    const confirmation = value.password_confirmation.trim();
    if (password || confirmation) {
      payload.password = value.password;
      payload.password_confirmation = value.password_confirmation;
    }
    const image = this.avatarFile();
    if (image) {
      payload.image = image;
    }
    return payload;
  }
}

function numericId(value: string | null): number | null {
  if (value === null) {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function optionalPasswordValidators(): ValidatorFn[] {
  const validators = adminPasswordValidators('password_confirmation').filter(
    (validator) => validator !== Validators.required,
  );

  return [
    (control) => {
      if (!String(control.value ?? '').trim()) {
        return null;
      }

      return validators.reduce(
        (errors, validator) => ({ ...errors, ...(validator(control) ?? {}) }),
        null as ReturnType<ValidatorFn>,
      );
    },
  ];
}
