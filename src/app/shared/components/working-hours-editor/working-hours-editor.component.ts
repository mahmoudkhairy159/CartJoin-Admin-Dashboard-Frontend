import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
} from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { TranslatePipe } from '@ngx-translate/core';

import { WeekDay, WeekDayValues } from '@domain/enums/week-day';
import { WorkingDay } from '@domain/models/working-hours.model';

type DayError = 'slotRequired' | 'rangeInvalid' | 'rangeOverlap';

let nextEditorId = 0;

interface SlotControls {
  from: FormControl<string>;
  to: FormControl<string>;
}

interface DayControls {
  day: FormControl<WeekDay>;
  is_open: FormControl<boolean>;
  slots: FormArray<FormGroup<SlotControls>>;
}

/**
 * Seven-day trading-hours control. Owns validation only — the host page
 * submits via TenantsApiService. Nothing is pre-filled: the platform never
 * returns trading hours (D-003).
 */
@Component({
  selector: 'app-working-hours-editor',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    MatButtonModule,
    MatExpansionModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
  ],
  template: `
    <mat-accordion multi class="working-hours-editor">
      @for (dayView of daysView(); track dayView.day) {
        @let day = dayView.day;
        <mat-expansion-panel
          [attr.data-testid]="'working-day-' + day"
          [expanded]="dayView.isOpen"
        >
          <mat-expansion-panel-header>
            <mat-panel-title>
              {{ 'workingHoursEditor.days.' + day | translate }}
            </mat-panel-title>
            <mat-panel-description>
              <mat-slide-toggle
                [checked]="dayView.isOpen"
                [attr.data-testid]="'working-day-' + day + '-toggle'"
                (click)="$event.stopPropagation()"
                (change)="setDayOpen(day, $event.checked)"
              >
                {{
                  (dayView.isOpen
                    ? 'workingHoursEditor.open'
                    : 'workingHoursEditor.closed'
                  ) | translate
                }}
              </mat-slide-toggle>
            </mat-panel-description>
          </mat-expansion-panel-header>

          @if (dayView.isOpen) {
            <div [attr.data-testid]="'working-day-' + day + '-slots'" class="working-hours-editor__slots">
              @for (slot of dayView.slots; track $index; let index = $index) {
                <div class="working-hours-editor__slot row">
                  <div class="col-md-5">
                    <div class="tagus-form-group without-icon">
                      <label
                        class="d-block mb-12 fw-semibold gray-color"
                        [attr.for]="slotFieldId(day, index, 'from')"
                      >
                        {{ 'workingHoursEditor.start' | translate }}
                      </label>
                      <mat-form-field appearance="fill" subscriptSizing="dynamic">
                        <input
                          matInput
                          type="time"
                          [id]="slotFieldId(day, index, 'from')"
                          [formControl]="slot.controls.from"
                          (input)="onSlotChange()"
                        />
                        @if (dayErrors()[day]; as dayError) {
                          <mat-error>{{ 'workingHoursEditor.' + dayError | translate }}</mat-error>
                        }
                      </mat-form-field>
                    </div>
                  </div>
                  <div class="col-md-5">
                    <div class="tagus-form-group without-icon">
                      <label
                        class="d-block mb-12 fw-semibold gray-color"
                        [attr.for]="slotFieldId(day, index, 'to')"
                      >
                        {{ 'workingHoursEditor.end' | translate }}
                      </label>
                      <mat-form-field appearance="fill" subscriptSizing="dynamic">
                        <input
                          matInput
                          type="time"
                          [id]="slotFieldId(day, index, 'to')"
                          [formControl]="slot.controls.to"
                          (input)="onSlotChange()"
                        />
                        @if (dayErrors()[day]; as dayError) {
                          <mat-error>{{ 'workingHoursEditor.' + dayError | translate }}</mat-error>
                        }
                      </mat-form-field>
                    </div>
                  </div>
                  <div class="col-md-2 d-flex align-items-end mb-25">
                    <button
                      mat-button
                      type="button"
                      class="text-danger"
                      [attr.data-testid]="'working-day-' + day + '-remove-' + index"
                      (click)="removeSlot(day, index)"
                    >
                      {{ 'workingHoursEditor.removeSlot' | translate }}
                    </button>
                  </div>
                </div>
              }

              @if (dayErrors()[day]; as dayError) {
                <p class="cdk-visually-hidden" role="alert" [id]="dayErrorId(day)">
                  {{ 'workingHoursEditor.' + dayError | translate }}
                </p>
              }

              <button
                mat-stroked-button
                type="button"
                [attr.data-testid]="'working-day-' + day + '-add'"
                (click)="addSlot(day)"
              >
                {{ 'workingHoursEditor.addSlot' | translate }}
              </button>
            </div>
          }
        </mat-expansion-panel>
      }
    </mat-accordion>
  `,
  styles: `
    :host {
      display: block;
    }

    .working-hours-editor__slots {
      padding-block: 8px 4px;
    }

    .working-hours-editor__slot mat-form-field {
      width: 100%;
    }
  `,
})
export class WorkingHoursEditorComponent {
  readonly days = new FormArray<FormGroup<DayControls>>(
    WeekDayValues.map((day) => this.createDayGroup(day)),
  );

  /**
   * Bumped on every edit. The form array is not reactive, so this is what makes
   * `dayErrors` and `isValid` recompute — and, because the template reads them,
   * what re-renders this OnPush component.
   */
  private readonly revision = signal(0);
  private readonly instanceId = nextEditorId++;

  /**
   * The template renders from this rather than reading `days.controls`
   * directly. A `FormArray` is not reactive, so a template that touched it
   * straight would never re-render under OnPush when `setDayOpen` or a slot
   * edit changed it — every read has to go through `revision`.
   */
  readonly daysView = computed(() => {
    this.revision();
    return this.days.controls.map((group) => ({
      day: group.controls.day.value,
      isOpen: group.controls.is_open.value,
      slots: group.controls.slots.controls,
    }));
  });

  readonly dayErrors = computed(() => {
    this.revision();
    return this.computeDayErrors();
  });

  /** A signal, not a method: the host binds it, so it must not re-run per CD pass. */
  readonly isValid = computed(() => Object.keys(this.dayErrors()).length === 0);

  readonly dirty = signal(false);

  /** Unique per instance so two editors on one page cannot collide on ids. */
  slotFieldId(day: WeekDay, index: number, bound: 'from' | 'to'): string {
    return `working-hours-${this.instanceId}-${day}-${index}-${bound}`;
  }

  dayErrorId(day: WeekDay): string {
    return `working-hours-${this.instanceId}-${day}-error`;
  }

  toWorkingDays(): WorkingDay[] {
    return this.days.controls.map((group) => ({
      day: group.controls.day.value,
      is_open: group.controls.is_open.value ? 1 : 0,
      slots: group.controls.is_open.value
        ? group.controls.slots.controls.map((slot) => ({
            from: normalizeTime(slot.controls.from.value),
            to: normalizeTime(slot.controls.to.value),
          }))
        : [],
    }));
  }

  setDayOpen(day: WeekDay, open: boolean): void {
    const group = this.dayGroup(day);
    group.controls.is_open.setValue(open);
    if (!open) {
      group.controls.slots.clear();
    } else if (group.controls.slots.length === 0) {
      group.controls.slots.push(this.createSlotGroup());
    }
    this.markDirty();
  }

  addSlot(day: WeekDay): void {
    this.dayGroup(day).controls.slots.push(this.createSlotGroup());
    this.markDirty();
  }

  removeSlot(day: WeekDay, index: number): void {
    this.dayGroup(day).controls.slots.removeAt(index);
    this.markDirty();
  }

  /** A slot input changed; bump the revision so validity and the view refresh. */
  onSlotChange(): void {
    this.markDirty();
  }

  private createDayGroup(day: WeekDay): FormGroup<DayControls> {
    return new FormGroup<DayControls>({
      day: new FormControl(day, { nonNullable: true }),
      is_open: new FormControl(false, { nonNullable: true }),
      slots: new FormArray<FormGroup<SlotControls>>([]),
    });
  }

  private createSlotGroup(from = '', to = ''): FormGroup<SlotControls> {
    return new FormGroup<SlotControls>({
      from: new FormControl(from, { nonNullable: true }),
      to: new FormControl(to, { nonNullable: true }),
    });
  }

  private dayGroup(day: WeekDay): FormGroup<DayControls> {
    const group = this.days.controls.find((candidate) => candidate.controls.day.value === day);
    if (!group) {
      throw new Error(`Unknown weekday: ${day}`);
    }
    return group;
  }

  private computeDayErrors(): Partial<Record<WeekDay, DayError>> {
    const errors: Partial<Record<WeekDay, DayError>> = {};
    for (const group of this.days.controls) {
      const day = group.controls.day.value;
      if (!group.controls.is_open.value) {
        continue;
      }
      const slots = group.controls.slots.controls.map((slot) => ({
        from: normalizeTime(slot.controls.from.value),
        to: normalizeTime(slot.controls.to.value),
      }));
      if (slots.length === 0 || slots.some((slot) => !slot.from || !slot.to)) {
        errors[day] = 'slotRequired';
        continue;
      }
      if (slots.some((slot) => !isRangeValid(slot.from, slot.to))) {
        errors[day] = 'rangeInvalid';
        continue;
      }
      // Neither the platform nor `from < to` catches 09:00-12:00 overlapping
      // 11:00-14:00, which would double-count a trading hour.
      if (hasOverlap(slots)) {
        errors[day] = 'rangeOverlap';
      }
    }
    return errors;
  }

  private markDirty(): void {
    this.dirty.set(true);
    this.revision.update((value) => value + 1);
    this.syncControlErrors();
  }

  /**
   * Day validity is a cross-slot rule, so it cannot live on a single control's
   * validator. Push the result onto every slot control instead: that is what
   * turns on `mat-form-field`'s error state, which in turn is what makes
   * Material emit `aria-invalid` and wire `aria-describedby` to the message.
   * Setting the attributes from the template does not work — `matInput` owns
   * them via host bindings and overwrites anything bound alongside.
   */
  private syncControlErrors(): void {
    const errors = this.computeDayErrors();

    this.days.controls.forEach((group) => {
      const dayError = errors[group.controls.day.value];

      group.controls.slots.controls.forEach((slot) => {
        [slot.controls.from, slot.controls.to].forEach((control) => {
          control.setErrors(dayError ? { workingHours: dayError } : null);
          control.markAsTouched();
        });
      });
    });
  }
}

/** Strip seconds so every emitted value is `HH:mm` (FR-036). */
function normalizeTime(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(trimmed);
  if (!match) {
    return trimmed;
  }
  const hours = match[1] ?? '';
  const minutes = match[2] ?? '';
  return `${hours.padStart(2, '0')}:${minutes}`;
}

function isRangeValid(from: string, to: string): boolean {
  return from < to;
}

/** `HH:mm` strings sort lexicographically, so a sorted sweep is enough. */
function hasOverlap(slots: readonly { from: string; to: string }[]): boolean {
  const sorted = [...slots].sort((left, right) => left.from.localeCompare(right.from));

  return sorted.some((slot, index) => index > 0 && slot.from < (sorted[index - 1]?.to ?? ''));
}
