import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { ApiError } from '@core/models/api-error.model';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { PasswordFieldComponent } from '@shared/components/password-field/password-field.component';
import { passwordPolicyValidator } from '@shared/validators/password-policy.validator';

@Component({
  selector: 'app-change-password',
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
    <form class="app-form app-panel" [formGroup]="form" (ngSubmit)="submit()">
      <div class="app-panel__body app-form">
        @if (message(); as summary) {
          <p class="app-form-summary" role="alert">{{ summary | translate }}</p>
        }
        <app-password-field
          formControlName="old_password"
          [label]="'profile.changePassword.current' | translate"
          autocomplete="current-password"
        />
        @if (oldPasswordError()) {
          <p class="app-field-error">{{ oldPasswordError() | translate }}</p>
        }
        <app-password-field
          formControlName="password"
          [label]="'profile.changePassword.next' | translate"
          [confirmation]="form.controls.password_confirmation.value"
          [showPolicy]="true"
          autocomplete="new-password"
        />
        <mat-form-field appearance="outline">
          <mat-label>{{ 'profile.changePassword.confirmation' | translate }}</mat-label>
          <input
            matInput
            type="password"
            formControlName="password_confirmation"
            autocomplete="new-password"
          />
        </mat-form-field>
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

  readonly message = signal<string | null>(null);
  readonly busy = signal(false);
  readonly form = this.fb.group({
    old_password: ['', Validators.required],
    password: ['', [Validators.required, passwordPolicyValidator('password_confirmation')]],
    password_confirmation: ['', Validators.required],
  });

  submit(): void {
    this.message.set(null);
    this.form.controls.password.updateValueAndValidity();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.busy.set(true);
    this.profileApi.changePassword(this.form.getRawValue()).subscribe({
      next: () => {
        this.busy.set(false);
        this.form.reset();
        this.message.set('profile.changePassword.changed');
      },
      error: (error: ApiError) => {
        this.busy.set(false);
        this.present(error);
      },
    });
  }

  private present(error: ApiError): void {
    // 401 here means the *current* password was wrong, not an expired session —
    // the interceptor deliberately leaves this endpoint alone.
    if (error.statusCode === 401) {
      this.setFieldError('old_password', 'profile.changePassword.currentIncorrect');
      return;
    }

    if (error.statusCode === 422) {
      const errors = error.errors ?? {};
      let mapped = false;
      for (const field of ['old_password', 'password', 'password_confirmation'] as const) {
        const message = errors[field]?.[0];
        if (message) {
          this.setFieldError(field, message);
          mapped = true;
        }
      }

      // Unmapped validation keys still have to reach the administrator.
      const unmapped = Object.entries(errors)
        .filter(([field]) => !(field in this.form.controls))
        .flatMap(([, messages]) => messages);
      this.message.set(unmapped[0] ?? (mapped ? null : error.message));
      return;
    }

    this.message.set(error.message);
  }

  private setFieldError(
    field: 'old_password' | 'password' | 'password_confirmation',
    message: string,
  ): void {
    this.form.controls[field].setErrors({ api: message });
    this.form.controls[field].markAsTouched();
  }

  oldPasswordError(): string | null {
    const control = this.form.controls.old_password;
    const api = control.getError('api');
    if (typeof api === 'string') {
      return api;
    }
    return control.touched && control.hasError('required') ? 'validation.required' : null;
  }
}
