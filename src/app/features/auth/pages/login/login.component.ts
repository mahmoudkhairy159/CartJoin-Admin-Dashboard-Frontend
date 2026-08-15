import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';
import { ApiError } from '@core/models/api-error.model';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { createCooldown } from '@shared/utils/cooldown';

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
    PasswordFieldComponent,
  ],
  template: `
    <form class="app-form" [formGroup]="form" (ngSubmit)="submit()">
      <div>
        <h1>{{ 'auth.login.title' | translate }}</h1>
        <p class="app-muted">{{ 'auth.login.subtitle' | translate }}</p>
      </div>

      @if (formError(); as error) {
        <p class="app-form-summary" role="alert">{{ error | translate }}</p>
      }

      @if (attemptWarning()) {
        <p class="app-form-summary app-form-summary--warning" role="status">
          {{ 'auth.login.attemptWarning' | translate }}
        </p>
      }

      <mat-form-field appearance="outline">
        <mat-label>{{ 'auth.login.identity' | translate }}</mat-label>
        <input matInput formControlName="identity" autocomplete="username" />
        @if (fieldError('identity'); as error) {
          <mat-error>{{ error | translate }}</mat-error>
        }
      </mat-form-field>

      <app-password-field
        formControlName="password"
        [label]="'auth.login.password' | translate"
        autocomplete="current-password"
      />
      @if (fieldError('password'); as error) {
        <p class="app-field-error">{{ error | translate }}</p>
      }

      <button
        mat-flat-button
        color="primary"
        type="submit"
        [disabled]="form.invalid || busy() || cooldownRemaining() > 0"
      >
        @if (cooldownRemaining() > 0) {
          {{ 'auth.login.cooldown' | translate }} {{ cooldownRemaining() }}s
        } @else {
          {{ 'auth.login.submit' | translate }}
        }
      </button>

      <a routerLink="/auth/forgot-password">{{ 'auth.login.forgotPassword' | translate }}</a>
    </form>
  `,
})
export class LoginComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cooldown = createCooldown();

  readonly form = this.fb.group({
    identity: ['', Validators.required],
    password: ['', Validators.required],
  });
  readonly formError = signal<string | null>(null);
  readonly attemptWarning = signal(false);
  readonly busy = signal(false);
  readonly cooldownRemaining = this.cooldown.remaining;

  submit(): void {
    this.formError.set(null);
    this.attemptWarning.set(false);

    if (this.form.invalid || this.busy() || this.cooldownRemaining() > 0) {
      this.form.markAllAsTouched();
      return;
    }

    this.busy.set(true);
    this.auth
      .login(this.form.getRawValue())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          void this.router.navigateByUrl(this.returnUrl());
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          this.presentError(error);
        },
      });
  }

  fieldError(field: 'identity' | 'password'): string | null {
    const control = this.form.controls[field];
    if (!control.touched && !control.dirty) {
      return null;
    }

    if (control.hasError('required')) {
      return 'validation.required';
    }

    const api = control.getError('api');
    return typeof api === 'string' ? api : null;
  }

  private presentError(error: ApiError): void {
    if (error.statusCode === 422 && error.errors) {
      this.mapFieldErrors(error.errors);
      return;
    }

    if (error.statusCode === 429) {
      this.formError.set('auth.login.errors.throttled');
      this.cooldown.start(error.retryAfter ?? 60);
      return;
    }

    const errorMap: Record<number, string> = {
      400: 'auth.login.errors.blocked',
      401: 'auth.login.errors.invalid',
      403: 'auth.login.errors.inactive',
    };

    if (error.statusCode === 401) {
      this.attemptWarning.set(true);
    }

    // A 0 means the request never reached a server and a 5xx means it failed
    // there. Both used to collapse into the same opaque generic message, which
    // reads as "wrong password" to an administrator whose backend is simply down.
    if (error.statusCode === 0) {
      this.formError.set('errors.offline');
      return;
    }

    if (error.statusCode >= 500) {
      this.formError.set('errors.server');
      return;
    }

    this.formError.set(errorMap[error.statusCode] ?? 'errors.generic');
  }

  private mapFieldErrors(errors: Record<string, string[]>): void {
    Object.entries(errors).forEach(([field, messages]) => {
      const key = field === 'identity' ? 'identity' : field === 'password' ? 'password' : null;
      if (key) {
        this.form.controls[key].setErrors({ api: messages[0] ?? 'validation.invalid' });
        this.form.controls[key].markAsTouched();
      }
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
