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
import { WorkingDay, WorkingSlot } from '@domain/models/working-hours.model';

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
    <mat-accordion multi class="working-hours-editor" [attr.data-revision]="revisionView()">
      @for (dayGroup of days.controls; track dayGroup.controls.day.value) {
        @let day = dayGroup.controls.day.value;
        <mat-expansion-panel
          [attr.data-testid]="'working-day-' + day"
          [expanded]="dayGroup.controls.is_open.value"
        >
          <mat-expansion-panel-header>
            <mat-panel-title>
              {{ 'workingHoursEditor.days.' + day | translate }}
            </mat-panel-title>
            <mat-panel-description>
              <mat-slide-toggle
                [checked]="dayGroup.controls.is_open.value"
                [attr.data-testid]="'working-day-' + day + '-toggle'"
                (click)="$event.stopPropagation()"
                (change)="setDayOpen(day, $event.checked)"
              >
                {{
                  (dayGroup.controls.is_open.value
                    ? 'workingHoursEditor.open'
                    : 'workingHoursEditor.closed'
                  ) | translate
                }}
              </mat-slide-toggle>
            </mat-panel-description>
          </mat-expansion-panel-header>

          @if (dayGroup.controls.is_open.value) {
            <div [attr.data-testid]="'working-day-' + day + '-slots'" class="working-hours-editor__slots">
              @for (slot of dayGroup.controls.slots.controls; track $index; let index = $index) {
                <div class="working-hours-editor__slot row">
                  <div class="col-md-5">
                    <div class="tagus-form-group without-icon">
                      <label class="d-block mb-12 fw-semibold gray-color">
                        {{ 'workingHoursEditor.start' | translate }}
                      </label>
                      <mat-form-field appearance="fill" subscriptSizing="dynamic">
                        <input
                          matInput
                          type="time"
                          [formControl]="slot.controls.from"
                          (input)="onSlotChange()"
                        />
                      </mat-form-field>
                    </div>
                  </div>
                  <div class="col-md-5">
                    <div class="tagus-form-group without-icon">
                      <label class="d-block mb-12 fw-semibold gray-color">
                        {{ 'workingHoursEditor.end' | translate }}
                      </label>
                      <mat-form-field appearance="fill" subscriptSizing="dynamic">
                        <input
                          matInput
                          type="time"
                          [formControl]="slot.controls.to"
                          (input)="onSlotChange()"
                        />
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

              @if (dayErrors()[day] === 'slotRequired') {
                <p class="text-danger" role="alert">
                  {{ 'workingHoursEditor.slotRequired' | translate }}
                </p>
              }
              @if (dayErrors()[day] === 'rangeInvalid') {
                <p class="text-danger" role="alert">
                  {{ 'workingHoursEditor.rangeInvalid' | translate }}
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

  private readonly revision = signal(0);
  /** Exposed so the template re-reads form state under OnPush. */
  readonly revisionView = this.revision.asReadonly();
  readonly dayErrors = computed(() => {
    this.revision();
    return this.computeDayErrors();
  });
  readonly dirty = signal(false);

  isValid(): boolean {
    this.revision();
    return Object.keys(this.computeDayErrors()).length === 0;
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

  setSlot(day: WeekDay, index: number, slot: WorkingSlot): void {
    const group = this.dayGroup(day);
    while (group.controls.slots.length <= index) {
      group.controls.slots.push(this.createSlotGroup());
    }
    const control = group.controls.slots.at(index);
    control.controls.from.setValue(normalizeTime(slot.from));
    control.controls.to.setValue(normalizeTime(slot.to));
    this.markDirty();
  }

  slotCount(day: WeekDay): number {
    return this.dayGroup(day).controls.slots.length;
  }

  addSlot(day: WeekDay): void {
    this.dayGroup(day).controls.slots.push(this.createSlotGroup());
    this.markDirty();
  }

  removeSlot(day: WeekDay, index: number): void {
    this.dayGroup(day).controls.slots.removeAt(index);
    this.markDirty();
  }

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

  private computeDayErrors(): Partial<Record<WeekDay, 'slotRequired' | 'rangeInvalid'>> {
    const errors: Partial<Record<WeekDay, 'slotRequired' | 'rangeInvalid'>> = {};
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
      }
    }
    return errors;
  }

  private markDirty(): void {
    this.dirty.set(true);
    this.revision.update((value) => value + 1);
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
