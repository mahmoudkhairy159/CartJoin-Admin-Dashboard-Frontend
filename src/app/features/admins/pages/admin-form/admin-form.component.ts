import { DropdownOption } from '@domain/models/dropdown-option.model';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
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

import { PermissionKey } from '@core/authorization/permission-keys';
import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { Administrator } from '@domain/models/admin.model';
import { AvatarFieldComponent } from '@shared/components/avatar-field/avatar-field.component';
import { DateFieldComponent } from '@shared/components/date-field/date-field.component';
import { dateBeforeTodayMax } from '@shared/utils/picker-value';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { formWriteOptions } from '@shared/forms/form-write-options';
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
import {
  optionalAdminPasswordValidators,
  toAdminCreatePayload,
  toAdminUpdatePayload,
} from './admin-form-payload';
import { AdminsApiService } from '../../services/admins-api.service';
import { numericRouteId } from '@shared/utils/route-params';
import { PageStatus } from '@shared/utils/page-status';
import { AlertComponent } from '@shared/components/alert/alert.component';

const ADMINS_CREATE_PERMISSION = 'admins.create' satisfies PermissionKey;
const ADMINS_UPDATE_PERMISSION = 'admins.update' satisfies PermissionKey;

@Component({
  selector: 'app-admin-form',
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
    DateFieldComponent,
    EntitySelectComponent,
    PasswordFieldComponent,
    ErrorStateComponent,
    LoadingBlockComponent,
    NotFoundStateComponent,
  ],
  templateUrl: './admin-form.component.html',
  styleUrl: './admin-form.component.scss',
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
  readonly status = signal<PageStatus>('loading');
  readonly loadError = signal('errors.generic');
  readonly adminId = signal<number | null>(null);
  readonly currentImageUrl = signal<string | null>(null);
  readonly avatarFile = signal<File | null>(null);
  readonly avatarError = signal<string | null>(null);
  readonly birthDateMax = dateBeforeTodayMax();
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

  readonly selectedRole = signal<DropdownOption | null>(null);
  readonly roleSource: EntitySelectSource = (query) =>
    this.rolesApi.listDropdown(query.search, query.per_page, query.page);

  constructor() {
    this.form.controls.password_confirmation.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.password.updateValueAndValidity({ onlySelf: true }));

    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = numericRouteId(params.get('id'));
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

    const writeOptions = formWriteOptions();
    const id = this.adminId();
    const request =
      id === null
        ? this.adminsApi.create(this.toCreatePayload(), writeOptions)
        : this.adminsApi.update(id, this.toUpdatePayload(), writeOptions);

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
        changesPassword
          ? adminPasswordValidators('password_confirmation')
          : optionalAdminPasswordValidators(),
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
    this.selectedRole.set({ id: admin.role.id, name: admin.role.name });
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
    return toAdminCreatePayload(this.form.getRawValue(), this.avatarFile());
  }

  private toUpdatePayload(): AdminUpdatePayload {
    return toAdminUpdatePayload(this.form.getRawValue(), this.avatarFile());
  }
}
