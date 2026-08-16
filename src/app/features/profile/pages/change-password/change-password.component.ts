import { Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { SettingsTabsComponent } from '@features/profile/components/settings-tabs.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError, setControlApiError } from '@shared/forms/form-errors';
import {
  adminPasswordConfirmationValidators,
  adminPasswordValidators,
  currentAdminPasswordValidators,
} from '@shared/validators/admin-auth.validators';

@Component({
  selector: 'app-change-password',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    SettingsTabsComponent,
    PasswordFieldComponent,
  ],
  template: `
    <form class="app-form app-panel tagus-card" [formGroup]="form" (ngSubmit)="submit()">
      <div class="app-panel__body app-form">
        <app-settings-tabs />
        <div>
          <h2>{{ 'profile.changePassword.title' | translate }}</h2>
        </div>
        @if (message(); as summary) {
          <p class="app-form-summary" role="alert">{{ summary | translate }}</p>
        }
        <div class="tagus-form-group without-icon">
          <label>{{ 'profile.changePassword.current' | translate }} <span>*</span></label>
          <app-password-field
            formControlName="old_password"
            [label]="'profile.changePassword.placeholders.current' | translate"
            autocomplete="current-password"
            appearance="fill"
          />
          @if (oldPasswordError()) {
            <p class="app-field-error">{{ oldPasswordError() | translate }}</p>
          }
        </div>
        <div class="tagus-form-group without-icon">
          <label>{{ 'profile.changePassword.next' | translate }} <span>*</span></label>
          <app-password-field
            formControlName="password"
            [label]="'profile.changePassword.placeholders.next' | translate"
            [confirmation]="form.controls.password_confirmation.value"
            [showPolicy]="true"
            autocomplete="new-password"
            appearance="fill"
          />
          @if (fieldError('password'); as failure) {
            <p class="app-field-error">{{ failure | translate }}</p>
          }
        </div>
        <div class="tagus-form-group without-icon">
          <label for="change-password-confirmation"
            >{{ 'profile.changePassword.confirmation' | translate }} <span>*</span></label
          >
          <mat-form-field appearance="fill">
            <mat-label>{{ 'profile.changePassword.placeholders.confirmation' | translate }}</mat-label>
            <input
              id="change-password-confirmation"
              matInput
              type="password"
              formControlName="password_confirmation"
              autocomplete="new-password"
            />
            @if (fieldError('password_confirmation'); as failure) {
              <mat-error>{{ failure | translate }}</mat-error>
            }
          </mat-form-field>
        </div>
        <button mat-flat-button color="primary" type="submit" [disabled]="busy()">
          {{ 'profile.changePassword.submit' | translate }}
        </button>
      </div>
    </form>
  `,
})
export class ChangePasswordComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly profileApi = inject(ProfileApiService);
  private readonly submitState = createAsyncFormSubmit();

  readonly message = this.submitState.formError;
  readonly busy = this.submitState.busy;
  readonly form = this.fb.group({
    old_password: ['', currentAdminPasswordValidators()],
    password: ['', adminPasswordValidators('password_confirmation')],
    password_confirmation: ['', adminPasswordConfirmationValidators()],
  });

  submit(): void {
    this.form.controls.password.updateValueAndValidity();
    if (!this.submitState.begin(this.form)) {
      return;
    }

    this.profileApi.changePassword(this.form.getRawValue()).subscribe({
      next: () => {
        this.submitState.finish();
        this.form.reset();
        this.submitState.setFormError('profile.changePassword.changed');
      },
      error: (error: ApiError) => {
        this.present(error);
      },
    });
  }

  private present(error: ApiError): void {
    // 401 here means the *current* password was wrong, not an expired session —
    // the interceptor deliberately leaves this endpoint alone.
    if (error.statusCode === 401) {
      this.submitState.finish();
      setControlApiError(
        this.form.controls.old_password,
        'profile.changePassword.currentIncorrect',
      );
      return;
    }

    this.submitState.fail(error, {
      form: this.form,
      validationSummary: error.message,
      defaultMessage: 'errors.generic',
    });
  }

  oldPasswordError(): string | null {
    return fieldError(this.form.controls.old_password);
  }

  fieldError(field: 'password' | 'password_confirmation'): string | null {
    return fieldError(this.form.controls[field], {
      passwordPolicy: 'auth.recovery.reset.policyRejected',
    });
  }
}
