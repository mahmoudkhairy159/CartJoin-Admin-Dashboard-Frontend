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
import { createCooldown } from '@shared/utils/cooldown';

@Component({
  selector: 'app-verify-code',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  template: `
    <form class="app-form" [formGroup]="form" (ngSubmit)="submit()">
      <h1>{{ 'auth.recovery.verify.title' | translate }}</h1>
      <p class="app-muted">{{ 'auth.recovery.verify.copy' | translate }}</p>
      @if (message(); as summary) {
        <p class="app-form-summary" role="alert">{{ summary | translate }}</p>
      }
      <mat-form-field appearance="outline">
        <mat-label>{{ 'auth.recovery.code' | translate }}</mat-label>
        <input
          matInput
          formControlName="code"
          inputmode="numeric"
          autocomplete="one-time-code"
          [attr.aria-invalid]="form.controls.code.touched && form.controls.code.invalid"
        />
        @if (form.controls.code.touched && form.controls.code.invalid) {
          <mat-error>{{ 'auth.recovery.verify.codeFormat' | translate }}</mat-error>
        }
      </mat-form-field>
      <button
        mat-flat-button
        color="primary"
        type="submit"
        [disabled]="cooldownRemaining() > 0 || busy()"
      >
        {{ 'auth.recovery.verify.submit' | translate }}
      </button>
      <button mat-button type="button" [disabled]="cooldownRemaining() > 0" (click)="resend()">
        @if (cooldownRemaining() > 0) {
          {{ 'auth.recovery.throttled' | translate }} {{ cooldownRemaining() }}s
        } @else {
          {{ 'auth.recovery.verify.resend' | translate }}
        }
      </button>
    </form>
  `,
})
export class VerifyCodeComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(AuthApiService);
  private readonly recovery = inject(PasswordRecoveryStore);
  private readonly router = inject(Router);

  private readonly cooldown = createCooldown();

  readonly message = signal<string | null>(null);
  readonly busy = signal(false);
  readonly cooldownRemaining = this.cooldown.remaining;
  readonly form = this.fb.group({
    code: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9]{4,10}$/)]],
  });

  submit(): void {
    this.message.set(null);
    const email = this.recovery.email();
    if (this.form.invalid || !email || this.cooldownRemaining() > 0) {
      this.form.markAllAsTouched();
      return;
    }

    const code = this.form.getRawValue().code;
    this.busy.set(true);
    this.api.verifyOtpCode({ email, code }).subscribe({
      next: () => {
        this.busy.set(false);
        this.recovery.verify(code);
        void this.router.navigate(['/auth/reset-password']);
      },
      error: (failure: ApiError) => {
        this.busy.set(false);
        this.present(failure, 'auth.recovery.verify.invalid');
      },
    });
  }

  resend(): void {
    const email = this.recovery.email();
    if (!email || this.cooldownRemaining() > 0) {
      return;
    }

    this.message.set(null);
    this.api.resendOtpCode({ email }).subscribe({
      next: () => this.message.set('auth.recovery.verify.resent'),
      error: (failure: ApiError) => this.present(failure, 'errors.generic'),
    });
  }

  private present(failure: ApiError, fallback: string): void {
    if (failure.statusCode === 429) {
      this.cooldown.start(failure.retryAfter ?? 60);
      this.message.set('auth.recovery.throttled');
      return;
    }

    // 400 covers both a wrong code and an unknown email — deliberately
    // indistinguishable, so the copy must not hint at either (FR-020).
    this.message.set(failure.statusCode === 400 ? 'auth.recovery.verify.invalid' : fallback);
  }
}
