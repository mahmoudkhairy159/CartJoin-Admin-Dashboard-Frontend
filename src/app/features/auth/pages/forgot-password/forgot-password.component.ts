import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { PasswordRecoveryStore } from '@core/auth/password-recovery.store';
import { ApiError } from '@core/models/api-error.model';
import { AuthApiService } from '@features/auth/services/auth-api.service';
import { createCooldown } from '@shared/utils/cooldown';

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
  ],
  template: `
    <form class="app-form" [formGroup]="form" (ngSubmit)="submit()">
      <h1>{{ 'auth.recovery.request.title' | translate }}</h1>
      <p class="app-muted">{{ 'auth.recovery.request.copy' | translate }}</p>
      @if (error(); as summary) {
        <p class="app-form-summary" role="alert">{{ summary | translate }}</p>
      }
      <mat-form-field appearance="outline">
        <mat-label>{{ 'auth.recovery.email' | translate }}</mat-label>
        <input matInput type="email" formControlName="email" autocomplete="email" />
        @if (form.controls.email.touched && form.controls.email.invalid) {
          <mat-error>{{ 'validation.email' | translate }}</mat-error>
        }
      </mat-form-field>
      <button
        mat-flat-button
        color="primary"
        type="submit"
        [disabled]="busy() || cooldownRemaining() > 0"
      >
        @if (cooldownRemaining() > 0) {
          {{ 'auth.recovery.throttled' | translate }} {{ cooldownRemaining() }}s
        } @else {
          {{ 'auth.recovery.request.submit' | translate }}
        }
      </button>
      <a routerLink="/auth/login">{{ 'auth.backToLogin' | translate }}</a>
    </form>
  `,
})
export class ForgotPasswordComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(AuthApiService);
  private readonly recovery = inject(PasswordRecoveryStore);
  private readonly router = inject(Router);

  private readonly cooldown = createCooldown();

  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly cooldownRemaining = this.cooldown.remaining;
  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
  });

  submit(): void {
    this.error.set(null);
    if (this.form.invalid || this.cooldownRemaining() > 0) {
      this.form.markAllAsTouched();
      return;
    }

    const { email } = this.form.getRawValue();
    this.busy.set(true);
    this.api.forgotPassword({ email }).subscribe({
      // The backend answers 200 whether or not the address exists. Advancing
      // unconditionally is what keeps the flow non-enumerable (FR-020).
      next: () => {
        this.busy.set(false);
        this.recovery.request(email);
        void this.router.navigate(['/auth/verify-code']);
      },
      error: (failure: ApiError) => {
        this.busy.set(false);
        if (failure.statusCode === 429) {
          this.cooldown.start(failure.retryAfter ?? 60);
          this.error.set('auth.recovery.throttled');
          return;
        }
        this.error.set('errors.generic');
      },
    });
  }
}
