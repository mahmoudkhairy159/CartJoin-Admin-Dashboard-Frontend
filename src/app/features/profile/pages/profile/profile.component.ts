import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import {
  TypeToConfirmDialogComponent,
  TypeToConfirmDialogData,
} from '@shared/components/type-to-confirm-dialog/type-to-confirm-dialog.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import {
  adminEmailValidators,
  adminNameValidators,
  adminPhoneValidators,
  adminUsernameValidators,
  optionalAdminBirthDateValidators,
  validateAdminAvatar,
} from '@shared/validators/admin-auth.validators';

type ProfileField = 'name' | 'username' | 'email' | 'phone' | 'birth_date';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  template: `
    <form
      class="app-form app-panel tagus-card profile-form"
      autocomplete="off"
      [formGroup]="form"
      (ngSubmit)="submit()"
    >
      <div class="app-panel__body app-form">
        <div class="profile-form__header">
          <div>
            <h2>{{ 'profile.title' | translate }}</h2>
            <p class="app-muted">{{ 'profile.copy' | translate }}</p>
          </div>
        </div>

        @if (formError(); as summary) {
          <p class="app-form-summary" role="alert">{{ summary | translate }}</p>
        }

        <div class="app-form__row">
          <div class="tagus-form-group without-icon">
            <label for="profile-name">
              {{ 'profile.fields.name' | translate }} <span>*</span>
            </label>
            <mat-form-field appearance="fill">
              <mat-label>{{ 'profile.placeholders.name' | translate }}</mat-label>
              <input id="profile-name" matInput formControlName="name" autocomplete="off" />
              @if (fieldError('name'); as error) {
                <mat-error>{{ error | translate }}</mat-error>
              }
            </mat-form-field>
          </div>

          <div class="tagus-form-group without-icon">
            <label for="profile-username">
              {{ 'profile.fields.username' | translate }} <span>*</span>
            </label>
            <mat-form-field appearance="fill">
              <mat-label>{{ 'profile.placeholders.username' | translate }}</mat-label>
              <input id="profile-username" matInput formControlName="username" autocomplete="off" />
              @if (fieldError('username'); as error) {
                <mat-error>{{ error | translate }}</mat-error>
              }
            </mat-form-field>
          </div>
        </div>

        <div class="app-form__row">
          <div class="tagus-form-group without-icon">
            <label for="profile-email">
              {{ 'profile.fields.email' | translate }} <span>*</span>
            </label>
            <mat-form-field appearance="fill">
              <mat-label>{{ 'profile.placeholders.email' | translate }}</mat-label>
              <input
                id="profile-email"
                matInput
                type="email"
                formControlName="email"
                autocomplete="off"
              />
              @if (fieldError('email'); as error) {
                <mat-error>{{ error | translate }}</mat-error>
              }
            </mat-form-field>
          </div>

          <div class="tagus-form-group without-icon">
            <label for="profile-phone">
              {{ 'profile.fields.phone' | translate }} <span>*</span>
            </label>
            <mat-form-field appearance="fill">
              <mat-label>{{ 'profile.placeholders.phone' | translate }}</mat-label>
              <input id="profile-phone" matInput formControlName="phone" autocomplete="off" />
              @if (fieldError('phone'); as error) {
                <mat-error>{{ error | translate }}</mat-error>
              }
            </mat-form-field>
          </div>
        </div>

        <div class="tagus-form-group without-icon">
          <label for="profile-birth-date">{{ 'profile.fields.birthDate' | translate }}</label>
          <mat-form-field appearance="fill">
            <mat-label>{{ 'profile.placeholders.birthDate' | translate }}</mat-label>
            <input id="profile-birth-date" matInput type="date" formControlName="birth_date" />
          </mat-form-field>
        </div>

        <label class="avatar tagus-form-group">
          <span>{{ 'profile.fields.avatar' | translate }}</span>
          <input
            type="file"
            accept=".jpeg,.jpg,.png,.svg,image/jpeg,image/png,image/svg+xml"
            (change)="selectAvatar($event)"
          />
        </label>
        @if (avatarError()) {
          <p class="app-field-error">{{ avatarError() | translate }}</p>
        }

        <div class="app-inline">
          <button mat-flat-button color="primary" type="submit" [disabled]="busy()">
            {{ 'profile.actions.save' | translate }}
          </button>
          <button mat-stroked-button color="warn" type="button" (click)="closeAccount()">
            {{ 'profile.actions.closeAccount' | translate }}
          </button>
        </div>
      </div>
    </form>
  `,
})
export class ProfileComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly profileApi = inject(ProfileApiService);
  private readonly session = inject(SessionStore);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();
  private selectedAvatar: File | null = null;

  readonly avatarError = signal<string | null>(null);
  readonly formError = this.submitState.formError;
  readonly busy = this.submitState.busy;
  readonly form = this.fb.group({
    name: ['', adminNameValidators()],
    username: ['', adminUsernameValidators()],
    email: ['', adminEmailValidators()],
    phone: ['', adminPhoneValidators()],
    birth_date: ['', optionalAdminBirthDateValidators()],
  });

  constructor() {
    // Reacts to the store instead of reading it once: the identity can arrive
    // after construction (cold start still restoring, or a refresh elsewhere),
    // and a one-shot read leaves the form permanently blank when it does.
    effect(() => {
      const admin = this.session.admin();
      if (!admin) {
        return;
      }

      untracked(() => {
        if (this.form.dirty) {
          return;
        }

        this.form.patchValue({
          name: admin.name,
          username: admin.username,
          email: admin.email,
          phone: admin.phone,
          birth_date: admin.birth_date ?? '',
        });
        this.form.markAsPristine();
      });
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  submit(): void {
    if (this.avatarError()) {
      this.form.markAllAsTouched();
      return;
    }

    if (!this.submitState.begin(this.form)) {
      return;
    }

    const raw = this.form.getRawValue();
    this.profileApi
      .updateProfile({
        ...raw,
        birth_date: raw.birth_date || null,
        ...(this.selectedAvatar ? { image: this.selectedAvatar } : {}),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (admin) => {
          this.submitState.finish();
          if (admin) {
            this.session.setAdmin(admin);
          }
          this.selectedAvatar = null;
          this.form.markAsPristine();
          this.toast.success(this.i18n.instant('profile.saved'));
        },
        error: (error: ApiError) => {
          this.mapError(error);
        },
      });
  }

  selectAvatar(event: Event): void {
    this.avatarError.set(null);
    this.selectedAvatar = null;
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    if (!file) {
      return;
    }

    const avatarFailure = validateAdminAvatar(file);
    if (avatarFailure) {
      this.avatarError.set(avatarFailure);
      return;
    }

    this.selectedAvatar = file;
    this.form.markAsDirty();
  }

  fieldError(field: ProfileField): string | null {
    return fieldError(this.form.controls[field]);
  }

  closeAccount(): void {
    const username = this.session.admin()?.username;
    if (!username) {
      return;
    }

    this.dialog
      .open<TypeToConfirmDialogComponent, TypeToConfirmDialogData, boolean>(
        TypeToConfirmDialogComponent,
        {
          data: {
            title: 'profile.closure.title',
            prompt: 'profile.closure.prompt',
            expectedValue: username,
            confirmLabel: 'profile.actions.closeAccount',
          },
        },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed) {
          this.profileApi.closeAccount().subscribe({
            error: (error: ApiError) => this.submitState.setFormError(error.message),
          });
        }
      });
  }

  private mapError(error: ApiError): void {
    this.submitState.fail(error, {
      form: this.form,
      defaultMessage: 'errors.generic',
    });
  }
}
