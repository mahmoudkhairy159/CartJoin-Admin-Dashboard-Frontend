import { Component, inject } from '@angular/core';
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
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import { recoveryCodeValidators } from '@shared/validators/admin-auth.validators';

@Component({
  selector: 'app-verify-code',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    AuthCardComponent,
  ],
  template: `
    <app-auth-card
      [title]="'auth.recovery.verify.title' | translate"
      [subtitle]="'auth.recovery.verify.copy' | translate"
    >
      <form [formGroup]="form" (ngSubmit)="submit()" [attr.aria-busy]="busy()">
        @if (message(); as summary) {
          <div
            class="alert"
            [class.alert-danger]="!isSuccessMessage(summary)"
            [class.alert-success]="isSuccessMessage(summary)"
            [attr.role]="isSuccessMessage(summary) ? 'status' : 'alert'"
          >
            <i
              [class]="
                isSuccessMessage(summary) ? 'ri-checkbox-circle-line' : 'ri-error-warning-line'
              "
              aria-hidden="true"
            ></i>
            {{ summary | translate }}
          </div>
        }

        <div class="bg-white border-radius pt-20 ps-20 pe-20">
          <div class="tagus-form-group without-icon">
            <label class="d-block mb-12 fw-semibold gray-color" for="recovery-code">
              {{ 'auth.recovery.code' | translate }} <span>*</span>
            </label>
            <mat-form-field appearance="fill">
              <mat-label>{{ 'auth.recovery.placeholders.code' | translate }}</mat-label>
              <input
                id="recovery-code"
                matInput
                formControlName="code"
                inputmode="numeric"
                autocomplete="one-time-code"
                [attr.aria-invalid]="form.controls.code.touched && form.controls.code.invalid"
              />
              @if (fieldError(); as failure) {
                <mat-error>{{ failure | translate }}</mat-error>
              }
            </mat-form-field>
          </div>
        </div>

        <button
          mat-flat-button
          class="tagus d-block fw-semibold"
          type="submit"
          [disabled]="cooldownRemaining() > 0 || busy()"
          [attr.aria-busy]="busy()"
        >
          @if (busy()) {
            {{ 'auth.recovery.verify.submitting' | translate }}
          } @else {
            {{ 'auth.recovery.verify.submit' | translate }}
          }
        </button>

        <button
          mat-flat-button
          class="gray d-block fw-semibold resend"
          type="button"
          [disabled]="cooldownRemaining() > 0 || busy()"
          (click)="resend()"
        >
          @if (cooldownRemaining() > 0) {
            {{ 'auth.recovery.throttled' | translate: { seconds: cooldownRemaining() } }}
          } @else {
            {{ 'auth.recovery.verify.resend' | translate }}
          }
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
    .mdc-button.resend {
      margin-top: 15px;
    }

    @media (max-width: 767px) {
      .mdc-button.resend {
        margin-top: 10px;
      }
    }
  `,
})
export class VerifyCodeComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(AuthApiService);
  private readonly recovery = inject(PasswordRecoveryStore);
  private readonly router = inject(Router);

  private readonly submitState = createAsyncFormSubmit();

  readonly message = this.submitState.formError;
  readonly busy = this.submitState.busy;
  readonly cooldownRemaining = this.submitState.cooldownRemaining;
  readonly form = this.fb.group({
    code: ['', recoveryCodeValidators()],
  });

  submit(): void {
    const email = this.recovery.email();
    if (!email) {
      this.form.markAllAsTouched();
      return;
    }

    if (!this.submitState.begin(this.form)) {
      this.form.markAllAsTouched();
      return;
    }

    const code = this.form.getRawValue().code;
    this.api.verifyOtpCode({ email, code }).subscribe({
      next: () => {
        this.submitState.finish();
        this.recovery.verify(code);
        void this.router.navigate(['/auth/reset-password']);
      },
      error: (failure: ApiError) => {
        this.present(failure, 'auth.recovery.verify.invalid');
      },
    });
  }

  resend(): void {
    const email = this.recovery.email();
    if (!email || !this.submitState.beginRequest()) {
      return;
    }

    this.api.resendOtpCode({ email }).subscribe({
      next: () => {
        this.submitState.finish();
        this.submitState.setFormError('auth.recovery.verify.resent');
      },
      error: (failure: ApiError) => this.present(failure, 'errors.generic'),
    });
  }

  private present(failure: ApiError, fallback: string): void {
    // 400 covers both a wrong code and an unknown email — deliberately
    // indistinguishable, so the copy must not hint at either (FR-020).
    this.submitState.fail(failure, {
      form: this.form,
      throttledMessage: 'auth.recovery.throttled',
      statusMessages: {
        400: 'auth.recovery.verify.invalid',
      },
      // Resend validates `exists:admins,email`; its 422 body would otherwise
      // surface a message that confirms whether the account exists (FR-020).
      validationSummary: 'auth.recovery.verify.invalid',
      defaultMessage: fallback,
    });
  }

  fieldError(): string | null {
    return fieldError(this.form.controls.code, {
      pattern: 'auth.recovery.verify.codeFormat',
    });
  }

  isSuccessMessage(summary: string): boolean {
    return summary === 'auth.recovery.verify.resent';
  }
}
