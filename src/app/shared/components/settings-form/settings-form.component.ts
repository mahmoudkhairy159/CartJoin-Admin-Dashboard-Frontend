import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnChanges,
  SimpleChanges,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTabsModule } from '@angular/material/tabs';
import { TranslatePipe } from '@ngx-translate/core';

import { fieldError } from '@shared/forms/form-errors';
import { LaravelValidationErrors, mapLaravelErrorsToForm } from '@shared/forms/form-errors';

export interface SettingsFormEntry {
  key: string;
  type: 'string' | 'boolean' | 'number' | 'file';
  value: string | number | null;
  validation: readonly string[];
  section: string;
  display_name: string;
}

export interface SettingsFormSection {
  key: string;
  label: string;
  entries: readonly SettingsFormEntry[];
}

@Component({
  selector: 'app-settings-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTabsModule,
  ],
  template: `
    <form class="settings-form" [formGroup]="form" (ngSubmit)="submit()">
      <mat-tab-group
        class="settings-form__tabs"
        mat-stretch-tabs="false"
        mat-align-tabs="start"
        animationDuration="0ms"
      >
        @for (section of sections(); track section.key) {
          <mat-tab [label]="section.label">
            <ng-template matTabContent>
              <mat-card class="mb-25 tagus-card settings-form__section">
                <mat-card-header>
                  <h5 class="mb-0">{{ section.label }}</h5>
                </mat-card-header>
                <mat-card-content>
                  <div class="row">
                    @for (entry of section.entries; track entry.key) {
                      <div class="col-lg-6 col-md-6" [class.col-lg-12]="largeControl(entry)">
                        @if (entry.type === 'boolean') {
                          <div
                            class="tagus-form-group without-icon"
                            [attr.data-testid]="'config-' + entry.key"
                          >
                            <label
                              class="d-block mb-12 fw-semibold gray-color"
                              [attr.for]="controlId(entry.key)"
                            >
                              {{ labelFor(entry) }}
                            </label>
                            <mat-slide-toggle
                              [id]="controlId(entry.key)"
                              [formControlName]="entry.key"
                            >
                              {{
                                (booleanValue(entry.key)
                                  ? 'settingsForm.boolean.enabled'
                                  : 'settingsForm.boolean.disabled'
                                ) | translate
                              }}
                            </mat-slide-toggle>
                          </div>
                        } @else if (entry.type === 'file') {
                          <div
                            class="tagus-form-group without-icon settings-form__file"
                            [attr.data-testid]="'config-' + entry.key"
                          >
                            <label class="d-block mb-12 fw-semibold gray-color">{{
                              labelFor(entry)
                            }}</label>
                            @if (entry.value) {
                              <a [href]="entry.value" target="_blank" rel="noreferrer" dir="ltr">
                                {{ entry.value }}
                              </a>
                            } @else {
                              <span class="gray-color">{{
                                'settingsForm.file.empty' | translate
                              }}</span>
                            }
                            <p class="settings-form__hint">
                              {{ 'settingsForm.file.readOnly' | translate }}
                            </p>
                          </div>
                        } @else {
                          <div
                            class="tagus-form-group without-icon"
                            [attr.data-testid]="'config-' + entry.key"
                          >
                            <label
                              class="d-block mb-12 fw-semibold gray-color"
                              [attr.for]="controlId(entry.key)"
                            >
                              {{ labelFor(entry) }}
                              @if (required(entry)) {
                                <span>*</span>
                              }
                            </label>
                            <mat-form-field appearance="fill">
                              <mat-label>{{ labelFor(entry) }}</mat-label>
                              @if (selectOptions(entry); as options) {
                                <mat-select
                                  [id]="controlId(entry.key)"
                                  [formControlName]="entry.key"
                                >
                                  @for (option of options; track option.value) {
                                    <mat-option [value]="option.value">{{
                                      option.label
                                    }}</mat-option>
                                  }
                                </mat-select>
                              } @else if (largeControl(entry)) {
                                <textarea
                                  matInput
                                  [id]="controlId(entry.key)"
                                  [formControlName]="entry.key"
                                  [required]="required(entry)"
                                  [rows]="richTextControl(entry) ? 8 : 4"
                                  [attr.dir]="textDirection(entry.key)"
                                ></textarea>
                              } @else {
                                <input
                                  matInput
                                  [id]="controlId(entry.key)"
                                  [type]="entry.type === 'number' ? 'number' : 'text'"
                                  [formControlName]="entry.key"
                                  [required]="required(entry)"
                                  [attr.dir]="textDirection(entry.key)"
                                />
                              }
                              @if (errorMessage(entry.key); as message) {
                                <mat-error>{{ message | translate }}</mat-error>
                              }
                            </mat-form-field>
                          </div>
                        }
                      </div>
                    }
                  </div>
                </mat-card-content>
              </mat-card>
            </ng-template>
          </mat-tab>
        }
      </mat-tab-group>

      @if (!readOnly()) {
        <div class="settings-form__actions d-flex flex-wrap">
          <button
            mat-flat-button
            class="tagus"
            type="submit"
            [disabled]="submitting() || !hasDirtyKeys()"
            [attr.aria-busy]="submitting()"
          >
            {{
              (submitting() ? 'settingsForm.actions.saving' : 'settingsForm.actions.save')
                | translate
            }}
          </button>
          <button
            mat-flat-button
            class="gray"
            type="button"
            [disabled]="submitting() || !hasDirtyKeys()"
            (click)="resetToInitial()"
          >
            {{ 'settingsForm.actions.reset' | translate }}
          </button>
        </div>
      }
    </form>
  `,
  styles: `
    :host {
      display: block;
    }

    .settings-form__section mat-form-field {
      width: 100%;
    }

    .settings-form__tabs {
      display: block;
    }

    .settings-form__tabs ::ng-deep .mat-mdc-tab-header {
      margin-block-end: 22px;
      border-bottom: 1px solid #eef0f7;
    }

    .settings-form__tabs ::ng-deep .mat-mdc-tab {
      min-width: auto;
      padding: 0 18px;
    }

    .settings-form__tabs ::ng-deep .mdc-tab__text-label {
      color: var(--paragraphColor);
      font-weight: 600;
    }

    .settings-form__tabs ::ng-deep .mdc-tab--active .mdc-tab__text-label {
      color: var(--blackColor);
    }

    .settings-form__tabs ::ng-deep .mdc-tab-indicator__content--underline {
      border-color: var(--blackColor);
      border-width: 2px;
    }

    .settings-form__file {
      min-height: 97px;
      padding: 16px;
      border: 1px solid #eef0f7;
      border-radius: 8px;
      background-color: #f7f8f7;
    }

    .settings-form__file a {
      display: inline-block;
      max-width: 100%;
      color: var(--heraBlueColor);
      overflow-wrap: anywhere;
      unicode-bidi: isolate;
    }

    .settings-form__hint {
      margin: 8px 0 0;
      color: var(--paragraphColor);
      font-size: 13px;
      line-height: 1.5;
    }

    .settings-form__actions {
      gap: 10px;
      margin-block-start: 5px;
    }

    :host-context(body.dark-theme) .settings-form__file {
      background-color: #1e2227;
      border-color: rgba(255, 255, 255, 0.08);
    }

    :host-context(body.dark-theme) .settings-form__tabs ::ng-deep .mat-mdc-tab-header {
      border-color: rgba(255, 255, 255, 0.08);
    }

    :host-context(body.dark-theme) .settings-form__tabs ::ng-deep .mdc-tab--active .mdc-tab__text-label {
      color: var(--whiteColor);
    }

    :host-context(body.dark-theme) .settings-form__tabs ::ng-deep .mdc-tab-indicator__content--underline {
      border-color: var(--whiteColor);
    }
  `,
})
export class SettingsFormComponent implements OnChanges {
  private readonly destroyRef = inject(DestroyRef);
  private initialValues: Record<string, unknown> = {};

  readonly entries = input.required<readonly SettingsFormEntry[]>();
  readonly sectionLabels = input<Record<string, string>>({});
  readonly labels = input<Record<string, string>>({});
  readonly readOnly = input(false);
  readonly submitting = input(false);

  readonly save = output<Record<string, unknown>>();
  readonly dirtyChange = output<boolean>();

  readonly form = new FormGroup({});

  readonly sections = computed<readonly SettingsFormSection[]>(() => {
    const labels = this.sectionLabels();
    const groups = new Map<string, SettingsFormEntry[]>();
    this.entries().forEach((entry) => {
      const section = groups.get(entry.section) ?? [];
      section.push(entry);
      groups.set(entry.section, section);
    });

    return [...groups.entries()].map(([key, entries]) => ({
      key,
      label: labels[key] ?? key,
      entries,
    }));
  });

  constructor() {
    this.form.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.dirtyChange.emit(this.hasDirtyKeys());
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['entries']) {
      this.rebuildForm();
    }

    if (changes['readOnly']) {
      this.applyDisabledState();
    }
  }

  submit(): void {
    if (this.readOnly()) {
      return;
    }

    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }

    this.save.emit(this.dirtyPatch());
  }

  applyValidationErrors(
    errors: LaravelValidationErrors,
    summary = 'validation.invalid',
  ): string | null {
    const mapped = mapLaravelErrorsToForm(this.form, errors, { fallbackMessage: summary });
    return mapped.unmapped[0] ?? (mapped.mapped.length ? null : summary);
  }

  hasDirtyKeys(): boolean {
    return Object.keys(this.dirtyPatch()).length > 0;
  }

  dirtyPatch(): Record<string, unknown> {
    const patch: Record<string, unknown> = {};
    this.entries().forEach((entry) => {
      if (entry.type === 'file') {
        return;
      }

      const control = this.form.get(entry.key);
      if (!control?.dirty) {
        return;
      }

      patch[entry.key] = serializeValue(entry, control.value);
    });
    return patch;
  }

  resetToInitial(): void {
    this.form.reset(this.initialValues);
    this.form.markAsPristine();
    this.dirtyChange.emit(false);
  }

  errorMessage(key: string): string | null {
    const control = this.form.get(key);
    return control ? fieldError(control) : null;
  }

  labelFor(entry: SettingsFormEntry): string {
    return this.labels()[entry.key] ?? entry.display_name;
  }

  controlId(key: string): string {
    return `config-${key}`;
  }

  required(entry: SettingsFormEntry): boolean {
    return entry.validation.includes('required');
  }

  booleanValue(key: string): boolean {
    return this.form.get(key)?.value === true;
  }

  richTextControl(entry: SettingsFormEntry): boolean {
    return (
      (entry.section === 'terms' || entry.section === 'client_terms') &&
      (entry.key.includes('policy') || entry.key.includes('terms_of_services'))
    );
  }

  largeControl(entry: SettingsFormEntry): boolean {
    return (
      this.richTextControl(entry) || entry.key.startsWith('summary_') || entry.key === 'map_iframe'
    );
  }

  textDirection(key: string): 'ltr' | 'rtl' | 'auto' {
    if (key.endsWith('_ar')) {
      return 'rtl';
    }
    if (
      key.endsWith('_en') ||
      key.includes('url') ||
      key.includes('link') ||
      key.includes('phone') ||
      key.includes('api_key') ||
      key.includes('latitude') ||
      key.includes('longitude')
    ) {
      return 'ltr';
    }
    return 'auto';
  }

  selectOptions(entry: SettingsFormEntry): readonly { label: string; value: string }[] | null {
    const inRule = entry.validation.find((rule) => rule.startsWith('in:'));
    if (!inRule || entry.type !== 'string') {
      return null;
    }

    return inRule
      .slice(3)
      .split(',')
      .map((value) => ({ value, label: value }));
  }

  private rebuildForm(): void {
    Object.keys(this.form.controls).forEach((key) => this.form.removeControl(key));
    this.initialValues = {};

    this.entries().forEach((entry) => {
      const value = controlValue(entry);
      this.initialValues[entry.key] = value;
      this.form.addControl(
        entry.key,
        new FormControl(value, validatorsFromRules(entry.validation, entry.type)),
      );
    });

    this.form.markAsPristine();
    this.applyDisabledState();
    this.dirtyChange.emit(false);
  }

  private applyDisabledState(): void {
    if (this.readOnly()) {
      this.form.disable({ emitEvent: false });
    } else {
      this.form.enable({ emitEvent: false });
      this.entries()
        .filter((entry) => entry.type === 'file')
        .forEach((entry) => this.form.get(entry.key)?.disable({ emitEvent: false }));
    }
  }
}

function controlValue(entry: SettingsFormEntry): string | number | boolean | null {
  if (entry.type === 'boolean') {
    return entry.value === 1 || entry.value === '1';
  }

  return entry.value ?? '';
}

function serializeValue(entry: SettingsFormEntry, value: unknown): unknown {
  if (entry.type === 'boolean') {
    return value ? 1 : 0;
  }

  if (entry.type === 'number') {
    return value === '' || value === null || value === undefined ? null : Number(value);
  }

  return typeof value === 'string' ? value.trim() : value;
}

/**
 * Laravel's `min`/`max` are polymorphic: on a numeric attribute they bound the
 * *value*, on a string they bound the *length*. Mapping both to one Angular
 * validator would reject valid input on one of the two — `min:1` on
 * `auth_user_otp_ttl_minutes` (numeric) means "at least 1", not "at least one
 * character". So the entry's declared type picks the validator.
 */
function validatorsFromRules(
  rules: readonly string[],
  type: SettingsFormEntry['type'],
): ValidatorFn[] {
  const numeric = type === 'number' || rules.includes('numeric') || rules.includes('integer');
  const validators: ValidatorFn[] = [];
  rules.forEach((rule) => {
    if (rule === 'required') {
      validators.push(Validators.required);
    } else if (rule === 'email') {
      validators.push(Validators.email);
    } else if (rule === 'url') {
      validators.push(urlValidator);
    } else if (rule === 'numeric' || rule === 'integer') {
      validators.push(numberValidator);
    } else if (rule.startsWith('min:')) {
      const min = Number(rule.slice(4));
      if (Number.isFinite(min)) {
        validators.push(numeric ? Validators.min(min) : Validators.minLength(min));
      }
    } else if (rule.startsWith('max:')) {
      const max = Number(rule.slice(4));
      if (Number.isFinite(max)) {
        validators.push(numeric ? Validators.max(max) : Validators.maxLength(max));
      }
    } else if (rule.startsWith('in:') && rule !== 'in:1,0') {
      const allowed = rule.slice(3).split(',');
      validators.push((control) =>
        control.value === null || control.value === '' || allowed.includes(String(control.value))
          ? null
          : { pattern: true },
      );
    }
  });
  return validators;
}

const numberValidator: ValidatorFn = (control: AbstractControl) => {
  if (control.value === null || control.value === '') {
    return null;
  }
  return Number.isFinite(Number(control.value)) ? null : { pattern: true };
};

const urlValidator: ValidatorFn = (control: AbstractControl) => {
  const value = String(control.value ?? '').trim();
  if (!value) {
    return null;
  }
  try {
    new URL(value);
    return null;
  } catch {
    return { pattern: true };
  }
};
