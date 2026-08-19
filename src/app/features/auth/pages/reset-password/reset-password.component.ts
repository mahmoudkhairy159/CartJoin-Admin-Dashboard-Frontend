import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PasswordRecoveryStore } from '@core/auth/password-recovery.store';
import { ApiError } from '@core/models/api-error.model';
import { AuthApiService } from '@features/auth/services/auth-api.service';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import {
  adminPasswordConfirmationValidators,
  adminPasswordValidators,
} from '@shared/validators/admin-auth.validators';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    AuthCardComponent,
    PasswordFieldComponent,
  ],
  template: `
    <app-auth-card
      [title]="'auth.recovery.reset.title' | translate"
      [subtitle]="'auth.recovery.reset.copy' | translate"
    >
      <form [formGroup]="form" (ngSubmit)="submit()">
        @if (error(); as summary) {
          <div class="alert alert-danger" role="alert">
            <i class="ri-error-warning-line" aria-hidden="true"></i>
            {{ summary | translate }}
          </div>
        }

        @if (codeRejected()) {
          <button
            mat-flat-button
            class="gray d-block fw-semibold restart"
            type="button"
            (click)="restart()"
          >
            {{ 'auth.recovery.reset.restart' | translate }}
          </button>
        }

        <div class="bg-white border-radius pt-20 ps-20 pe-20">
          <app-password-field
            formControlName="password"
            [label]="'auth.recovery.reset.password' | translate"
            [confirmation]="form.controls.password_confirmation.value"
            [error]="fieldError('password')"
            [showPolicy]="true"
            autocomplete="new-password"
            appearance="fill"
          />

          <div class="tagus-form-group without-icon">
            <label class="d-block mb-12 fw-semibold gray-color" for="reset-confirmation">
              {{ 'auth.recovery.reset.confirmation' | translate }} <span>*</span>
            </label>
            <mat-form-field appearance="fill">
              <mat-label>{{ 'auth.recovery.reset.placeholders.confirmation' | translate }}</mat-label>
              <input
                id="reset-confirmation"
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
        </div>

        <button
          mat-flat-button
          class="tagus d-block fw-semibold"
          type="submit"
          [disabled]="busy()"
        >
          {{ 'auth.recovery.reset.submit' | translate }}
        </button>

        <div class="text-center back-to-login">
          <a routerLink="/auth/login" class="d-inline-block main-color fw-medium position-relative">
            <i class="ri-arrow-left-s-line" aria-hidden="true"></i>
            {{ 'auth.backToLogin' | translate }}
          </a>
        </div>
      </form>
    </app-auth-card>
  `,
  styles: `
    .mdc-button.restart {
      margin-top: 0;
    }
  `,
})
export class ResetPasswordComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(AuthApiService);
  private readonly recovery = inject(PasswordRecoveryStore);
  private readonly router = inject(Router);
  private readonly submitState = createAsyncFormSubmit();

  readonly error = this.submitState.formError;
  readonly busy = this.submitState.busy;
  readonly codeRejected = signal(false);
  readonly form = this.fb.group({
    password: ['', adminPasswordValidators('password_confirmation')],
    password_confirmation: ['', adminPasswordConfirmationValidators()],
  });

  submit(): void {
    this.codeRejected.set(false);
    this.form.controls.password.updateValueAndValidity();
    const email = this.recovery.email();
    const code = this.recovery.code();
    if (!email || !code) {
      this.form.markAllAsTouched();
      return;
    }

    if (!this.submitState.begin(this.form)) {
      return;
    }

    this.api
      .resetPassword({
        email,
        code,
        ...this.form.getRawValue(),
      })
      .subscribe({
        next: () => {
          this.submitState.finish();
          this.recovery.clear();
          void this.router.navigate(['/auth/login'], {
            queryParams: { reset: 'done' },
          });
        },
        error: (failure: ApiError) => this.present(failure),
      });
  }

  restart(): void {
    this.recovery.clear();
    void this.router.navigate(['/auth/forgot-password']);
  }

  private present(failure: ApiError): void {
    // 400 means the code expired or was already consumed — the administrator
    // cannot recover by retyping a password, so offer a restart instead.
    if (failure.statusCode === 400) {
      this.submitState.finish();
      this.codeRejected.set(true);
      this.submitState.setFormError('auth.recovery.reset.codeRejected');
      return;
    }

    this.submitState.fail(failure, {
      form: this.form,
      validationSummary: 'auth.recovery.reset.policyRejected',
      throttledMessage: 'auth.recovery.throttled',
      defaultMessage: 'errors.generic',
    });
  }

  fieldError(field: 'password' | 'password_confirmation'): string | null {
    return fieldError(this.form.controls[field], {
      passwordPolicy: 'auth.recovery.reset.policyRejected',
    });
  }
}
