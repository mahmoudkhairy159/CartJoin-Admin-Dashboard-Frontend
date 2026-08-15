import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PasswordRecoveryStore } from '@core/auth/password-recovery.store';
import { ApiError } from '@core/models/api-error.model';
import { AuthApiService } from '@features/auth/services/auth-api.service';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { passwordPolicyValidator } from '@shared/validators/password-policy.validator';

@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    PasswordFieldComponent,
  ],
  template: `
    <form class="app-form" [formGroup]="form" (ngSubmit)="submit()">
      <h1>{{ 'auth.recovery.reset.title' | translate }}</h1>
      @if (error(); as summary) {
        <p class="app-form-summary" role="alert">{{ summary | translate }}</p>
      }
      @if (codeRejected()) {
        <button mat-button type="button" (click)="restart()">
          {{ 'auth.recovery.reset.restart' | translate }}
        </button>
      }
      <app-password-field
        formControlName="password"
        [label]="'auth.recovery.reset.password' | translate"
        [confirmation]="form.controls.password_confirmation.value"
        [showPolicy]="true"
        autocomplete="new-password"
      />
      <mat-form-field appearance="outline">
        <mat-label>{{ 'auth.recovery.reset.confirmation' | translate }}</mat-label>
        <input
          matInput
          type="password"
          formControlName="password_confirmation"
          autocomplete="new-password"
        />
      </mat-form-field>
      <button mat-flat-button color="primary" type="submit">
        {{ 'auth.recovery.reset.submit' | translate }}
      </button>
    </form>
  `,
})
export class ResetPasswordComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(AuthApiService);
  private readonly recovery = inject(PasswordRecoveryStore);
  private readonly router = inject(Router);

  readonly error = signal<string | null>(null);
  readonly codeRejected = signal(false);
  readonly form = this.fb.group({
    password: ['', [Validators.required, passwordPolicyValidator('password_confirmation')]],
    password_confirmation: ['', Validators.required],
  });

  submit(): void {
    this.error.set(null);
    this.codeRejected.set(false);
    this.form.controls.password.updateValueAndValidity();
    const email = this.recovery.email();
    const code = this.recovery.code();
    if (this.form.invalid || !email || !code) {
      this.form.markAllAsTouched();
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
      this.codeRejected.set(true);
      this.error.set('auth.recovery.reset.codeRejected');
      return;
    }

    if (failure.statusCode === 422) {
      const messages = failure.errors ?? {};
      const passwordMessage = messages['password']?.[0];
      if (passwordMessage) {
        this.form.controls.password.setErrors({ api: passwordMessage });
        this.form.controls.password.markAsTouched();
      }
      this.error.set(passwordMessage ? null : 'auth.recovery.reset.policyRejected');
      return;
    }

    if (failure.statusCode === 429) {
      this.error.set('auth.recovery.throttled');
      return;
    }

    this.error.set(failure.message || 'errors.generic');
  }
}
