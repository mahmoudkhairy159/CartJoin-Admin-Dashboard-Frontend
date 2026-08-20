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
import { recoveryEmailValidators } from '@shared/validators/admin-auth.validators';

@Component({
  selector: 'app-forgot-password',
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
      [title]="'auth.recovery.request.title' | translate"
      [subtitle]="'auth.recovery.request.copy' | translate"
    >
      <form [formGroup]="form" (ngSubmit)="submit()">
        @if (error(); as summary) {
          <div class="alert alert-danger" role="alert">
            <i class="ri-error-warning-line" aria-hidden="true"></i>
            {{ summary | translate }}
          </div>
        }

        <div class="bg-white border-radius pt-20 ps-20 pe-20">
          <div class="tagus-form-group without-icon">
            <label class="d-block mb-12 fw-semibold gray-color" for="recovery-email">
              {{ 'auth.recovery.email' | translate }} <span>*</span>
            </label>
            <mat-form-field appearance="fill">
              <mat-label>{{ 'auth.recovery.placeholders.email' | translate }}</mat-label>
              <input
                id="recovery-email"
                matInput
                type="email"
                formControlName="email"
                autocomplete="email"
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
          [disabled]="busy() || cooldownRemaining() > 0"
        >
          @if (cooldownRemaining() > 0) {
            {{ 'auth.recovery.throttled' | translate: { seconds: cooldownRemaining() } }}
          } @else {
            {{ 'auth.recovery.request.submit' | translate }}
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
})
export class ForgotPasswordComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(AuthApiService);
  private readonly recovery = inject(PasswordRecoveryStore);
  private readonly router = inject(Router);

  private readonly submitState = createAsyncFormSubmit();

  readonly error = this.submitState.formError;
  readonly busy = this.submitState.busy;
  readonly cooldownRemaining = this.submitState.cooldownRemaining;
  readonly form = this.fb.group({
    email: ['', recoveryEmailValidators()],
  });

  submit(): void {
    if (!this.submitState.begin(this.form)) {
      return;
    }

    const { email } = this.form.getRawValue();
    this.api.forgotPassword({ email }).subscribe({
      // The backend answers 200 whether or not the address exists. Advancing
      // unconditionally is what keeps the flow non-enumerable (FR-020).
      next: () => {
        this.submitState.finish();
        this.recovery.request(email);
        void this.router.navigate(['/auth/verify-code']);
      },
      error: (failure: ApiError) => {
        this.submitState.fail(failure, {
          form: this.form,
          throttledMessage: 'auth.recovery.throttled',
          defaultMessage: 'errors.generic',
        });
      },
    });
  }

  fieldError(): string | null {
    return fieldError(this.form.controls.email);
  }
}
