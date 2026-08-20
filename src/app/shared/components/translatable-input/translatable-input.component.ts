import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
  input,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTabsModule } from '@angular/material/tabs';
import { TranslatePipe } from '@ngx-translate/core';

import { fieldError } from '@shared/forms/form-errors';

export interface TranslatableLocale {
  code: string;
  label: string;
  dir?: 'ltr' | 'rtl';
}

export interface TranslatableInputField {
  controlName: string;
  label: string;
  required?: boolean;
  multiline?: boolean;
  rows?: number;
}

@Component({
  selector: 'app-translatable-input',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatFormFieldModule, MatInputModule, MatTabsModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <div class="translatable-input" [formGroup]="form()">
      <mat-tab-group>
        @for (locale of locales(); track locale.code) {
          <mat-tab [label]="locale.label">
            <div
              class="translatable-input__panel"
              [formGroupName]="locale.code"
              [attr.dir]="locale.dir"
            >
              @for (field of fields(); track field.controlName) {
                <div class="tagus-form-group without-icon">
                  <label
                    class="d-block mb-12 fw-semibold gray-color"
                    [attr.for]="fieldId(locale.code, field.controlName)"
                  >
                    {{ field.label }}
                    @if (field.required) {
                      <span>*</span>
                    }
                  </label>
                  <mat-form-field appearance="fill">
                    <mat-label>{{ field.label }}</mat-label>

                    @if (field.multiline) {
                      <textarea
                        matInput
                        [id]="fieldId(locale.code, field.controlName)"
                        [formControlName]="field.controlName"
                        [required]="field.required ?? false"
                        [rows]="field.rows ?? 4"
                      ></textarea>
                    } @else {
                      <input
                        matInput
                        type="text"
                        [id]="fieldId(locale.code, field.controlName)"
                        [formControlName]="field.controlName"
                        [required]="field.required ?? false"
                      />
                    }

                    @if (errorMessage(locale.code, field.controlName); as message) {
                      <mat-error>{{ message | translate }}</mat-error>
                    }
                  </mat-form-field>
                </div>
              }
            </div>
          </mat-tab>
        }
      </mat-tab-group>
    </div>
  `,
  styles: `
    .translatable-input {
      display: block;
    }

    .translatable-input__panel {
      display: grid;
      gap: 20px;
      padding-block-start: 20px;
    }

    .translatable-input__panel mat-form-field {
      width: 100%;
    }
  `,
})
export class TranslatableInputComponent implements OnInit {
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly form = input.required<FormGroup>();
  readonly locales = input.required<readonly TranslatableLocale[]>();
  readonly fields = input.required<readonly TranslatableInputField[]>();

  ngOnInit(): void {
    this.watchControlState();
  }

  fieldId(locale: string, controlName: string): string {
    return `translatable-${locale}-${controlName}`;
  }

  errorMessage(locale: string, controlName: string): string | null {
    const control = this.form().get(`${locale}.${controlName}`);
    return control ? fieldError(control) : null;
  }

  private watchControlState(): void {
    const form = this.form();

    this.locales().forEach((locale) => {
      this.fields().forEach((field) => {
        form
          .get(`${locale.code}.${field.controlName}`)
          ?.events.pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe(() => this.changeDetector.markForCheck());
      });
    });
  }
}
