import { Component, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';

import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import {
  TypeToConfirmDialogComponent,
  TypeToConfirmDialogData,
} from '@shared/components/type-to-confirm-dialog/type-to-confirm-dialog.component';
import { phoneE164Validator } from '@shared/validators/phone-e164.validator';

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/jpg', 'image/svg+xml'] as const;
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
type ProfileField = 'name' | 'username' | 'email' | 'phone' | 'birth_date';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  template: `
    <form class="app-form app-panel" autocomplete="off" [formGroup]="form" (ngSubmit)="submit()">
      <div class="app-panel__body app-form">
        @if (formError(); as summary) {
          <p class="app-form-summary" role="alert">{{ summary | translate }}</p>
        }

        <div class="app-form__row">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'profile.fields.name' | translate }}</mat-label>
            <input matInput formControlName="name" autocomplete="off" />
            @if (fieldError('name'); as error) {
              <mat-error>{{ error | translate }}</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>{{ 'profile.fields.username' | translate }}</mat-label>
            <input matInput formControlName="username" autocomplete="off" />
            @if (fieldError('username'); as error) {
              <mat-error>{{ error | translate }}</mat-error>
            }
          </mat-form-field>
        </div>

        <div class="app-form__row">
          <mat-form-field appearance="outline">
            <mat-label>{{ 'profile.fields.email' | translate }}</mat-label>
            <input matInput type="email" formControlName="email" autocomplete="off" />
            @if (fieldError('email'); as error) {
              <mat-error>{{ error | translate }}</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>{{ 'profile.fields.phone' | translate }}</mat-label>
            <input matInput formControlName="phone" autocomplete="off" />
            @if (fieldError('phone'); as error) {
              <mat-error>{{ error | translate }}</mat-error>
            }
          </mat-form-field>
        </div>

        <mat-form-field appearance="outline">
          <mat-label>{{ 'profile.fields.birthDate' | translate }}</mat-label>
          <input matInput type="date" formControlName="birth_date" />
        </mat-form-field>

        <label class="avatar">
          <span>{{ 'profile.fields.avatar' | translate }}</span>
          <input
            type="file"
            accept=".jpeg,.jpg,.png,.svg,image/jpeg,image/png,image/svg+xml"
            (change)="selectAvatar($event)"
          />
        </label>
        @if (avatarError()) {
          <p class="app-field-error">{{ avatarError() | translate }}</p>
        }

        <div class="app-inline">
          <button mat-flat-button color="primary" type="submit" [disabled]="busy()">
            {{ 'profile.actions.save' | translate }}
          </button>
          <button mat-stroked-button color="warn" type="button" (click)="closeAccount()">
            {{ 'profile.actions.closeAccount' | translate }}
          </button>
        </div>
      </div>
    </form>
  `,
})
export class ProfileComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly profileApi = inject(ProfileApiService);
  private readonly session = inject(SessionStore);
  private readonly dialog = inject(MatDialog);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private selectedAvatar: File | null = null;

  readonly avatarError = signal<string | null>(null);
  readonly formError = signal<string | null>(null);
  readonly busy = signal(false);
  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(256)]],
    username: ['', [Validators.required, Validators.minLength(6), Validators.maxLength(256)]],
    email: ['', [Validators.required, Validators.email]],
    phone: ['', [Validators.required, phoneE164Validator()]],
    birth_date: [''],
  });

  constructor() {
    // Reacts to the store instead of reading it once: the identity can arrive
    // after construction (cold start still restoring, or a refresh elsewhere),
    // and a one-shot read leaves the form permanently blank when it does.
    effect(() => {
      const admin = this.session.admin();
      if (!admin) {
        return;
      }

      untracked(() => {
        if (this.form.dirty) {
          return;
        }

        this.form.patchValue({
          name: admin.name,
          username: admin.username,
          email: admin.email,
          phone: admin.phone,
          birth_date: admin.birth_date ?? '',
        });
        this.form.markAsPristine();
      });
    });
  }

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  submit(): void {
    this.formError.set(null);
    if (this.form.invalid || this.avatarError()) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    this.busy.set(true);
    this.profileApi
      .updateProfile({
        ...raw,
        birth_date: raw.birth_date || null,
        ...(this.selectedAvatar ? { image: this.selectedAvatar } : {}),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (admin) => {
          this.busy.set(false);
          if (admin) {
            this.session.setAdmin(admin);
          }
          this.selectedAvatar = null;
          this.form.markAsPristine();
          this.toast.success(this.i18n.instant('profile.saved'));
        },
        error: (error: ApiError) => {
          this.busy.set(false);
          this.mapError(error);
        },
      });
  }

  selectAvatar(event: Event): void {
    this.avatarError.set(null);
    this.selectedAvatar = null;
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    if (!file) {
      return;
    }

    if (!AVATAR_TYPES.includes(file.type as (typeof AVATAR_TYPES)[number])) {
      this.avatarError.set('profile.avatar.invalidType');
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      this.avatarError.set('profile.avatar.tooLarge');
      return;
    }

    this.selectedAvatar = file;
    this.form.markAsDirty();
  }

  fieldError(field: ProfileField): string | null {
    const control = this.form.controls[field];
    if (!control.touched && !control.dirty) {
      return null;
    }

    if (control.hasError('required')) {
      return 'validation.required';
    }
    if (control.hasError('email')) {
      return 'validation.email';
    }
    if (control.hasError('e164')) {
      return 'validation.e164';
    }
    if (control.hasError('minlength')) {
      return 'validation.minLength';
    }
    const api = control.getError('api');
    return typeof api === 'string' ? api : null;
  }

  closeAccount(): void {
    const username = this.session.admin()?.username;
    if (!username) {
      return;
    }

    this.dialog
      .open<TypeToConfirmDialogComponent, TypeToConfirmDialogData, boolean>(
        TypeToConfirmDialogComponent,
        {
          data: {
            title: 'profile.closure.title',
            prompt: 'profile.closure.prompt',
            expectedValue: username,
            confirmLabel: 'profile.actions.closeAccount',
          },
        },
      )
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed) {
          this.profileApi.closeAccount().subscribe({
            error: (error: ApiError) => this.formError.set(error.message),
          });
        }
      });
  }

  private mapError(error: ApiError): void {
    if (error.statusCode === 422 && error.errors) {
      Object.entries(error.errors).forEach(([key, messages]) => {
        const field = key as ProfileField;
        if (field in this.form.controls) {
          this.form.controls[field].setErrors({ api: messages[0] ?? 'validation.invalid' });
          this.form.controls[field].markAsTouched();
        }
      });
      return;
    }

    this.formError.set(error.message);
  }
}
