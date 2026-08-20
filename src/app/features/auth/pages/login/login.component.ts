import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';
import { ApiError } from '@core/models/api-error.model';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createAsyncFormSubmit } from '@shared/forms/async-form-submit';
import { fieldError } from '@shared/forms/form-errors';
import {
  loginIdentityValidators,
  loginPasswordValidators,
} from '@shared/validators/admin-auth.validators';

@Component({
  selector: 'app-login',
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
      [title]="'auth.login.title' | translate"
      [subtitle]="'auth.login.subtitle' | translate"
    >
      <form [formGroup]="form" (ngSubmit)="submit()" [attr.aria-busy]="busy()">
        @if (resetDone()) {
          <div class="alert alert-success" role="status">
            <i class="ri-checkbox-circle-line" aria-hidden="true"></i>
            {{ 'auth.login.resetDone' | translate }}
          </div>
        }

        @if (formError(); as error) {
          <div class="alert alert-danger" role="alert">
            <i class="ri-error-warning-line" aria-hidden="true"></i>
            {{ error | translate }}
          </div>
        }

        @if (attemptWarning()) {
          <div class="alert alert-warning" role="status">
            <i class="ri-alarm-warning-line" aria-hidden="true"></i>
            {{ 'auth.login.attemptWarning' | translate }}
          </div>
        }

        <div class="bg-white border-radius pt-20 ps-20 pe-20">
          <div class="tagus-form-group without-icon">
            <label class="d-block mb-12 fw-semibold gray-color" for="login-identity">
              {{ 'auth.login.identity' | translate }} <span>*</span>
            </label>
            <mat-form-field appearance="fill">
              <mat-label>{{ 'auth.login.placeholders.identity' | translate }}</mat-label>
              <input
                id="login-identity"
                matInput
                formControlName="identity"
                autocomplete="username"
              />
              @if (fieldError('identity'); as error) {
                <mat-error>{{ error | translate }}</mat-error>
              }
            </mat-form-field>
          </div>

          <app-password-field
            formControlName="password"
            [label]="'auth.login.password' | translate"
            [error]="fieldError('password')"
            [required]="true"
            autocomplete="current-password"
            appearance="fill"
          />
        </div>

        <div class="d-flex info align-items-center justify-content-end">
          <a routerLink="/auth/forgot-password" class="d-inline-block main-color fw-medium">
            {{ 'auth.login.forgotPassword' | translate }}
          </a>
        </div>

        <button
          mat-flat-button
          class="tagus d-block fw-semibold"
          type="submit"
          [disabled]="busy() || cooldownRemaining() > 0"
          [attr.aria-busy]="busy()"
        >
          @if (cooldownRemaining() > 0) {
            {{ 'auth.login.cooldown' | translate: { seconds: cooldownRemaining() } }}
          } @else if (busy()) {
            {{ 'auth.login.submitting' | translate }}
          } @else {
            {{ 'auth.login.submit' | translate }}
          }
        </button>
      </form>
    </app-auth-card>
  `,
})
export class LoginComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submitState = createAsyncFormSubmit();

  readonly form = this.fb.group({
    identity: ['', loginIdentityValidators()],
    password: ['', loginPasswordValidators()],
  });
  readonly attemptWarning = signal(false);
  readonly resetDone = signal(false);
  readonly formError = this.submitState.formError;
  readonly busy = this.submitState.busy;
  readonly cooldownRemaining = this.submitState.cooldownRemaining;

  constructor() {
    this.resetDone.set(this.route.snapshot.queryParamMap.get('reset') === 'done');
  }

  submit(): void {
    this.attemptWarning.set(false);
    this.resetDone.set(false);

    if (!this.submitState.begin(this.form)) {
      return;
    }

    this.auth
      .login(this.form.getRawValue())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.submitState.finish();
          void this.router.navigateByUrl(this.returnUrl());
        },
        error: (error: ApiError) => {
          this.presentError(error);
        },
      });
  }

  fieldError(field: 'identity' | 'password'): string | null {
    return fieldError(this.form.controls[field]);
  }

  private presentError(error: ApiError): void {
    if (error.statusCode === 401) {
      this.attemptWarning.set(true);
    }

    this.submitState.fail(error, {
      form: this.form,
      throttledMessage: 'auth.login.errors.throttled',
      statusMessages: {
        400: 'auth.login.errors.blocked',
        401: 'auth.login.errors.invalid',
        403: 'auth.login.errors.inactive',
      },
    });
  }

  /**
   * Only same-origin, single-slash paths are honoured. `//host` and
   * `/\host` are protocol-relative and would be an open redirect.
   */
  private returnUrl(): string {
    const value = this.route.snapshot.queryParamMap.get('returnUrl');
    if (!value || !value.startsWith('/') || /^\/[/\\]/.test(value)) {
      return '/dashboard';
    }

    return value;
  }
}
