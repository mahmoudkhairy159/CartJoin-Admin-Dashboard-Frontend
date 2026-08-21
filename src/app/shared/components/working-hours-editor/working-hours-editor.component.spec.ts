import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { WeekDay, WeekDayValues } from '@domain/enums/week-day';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { WorkingHoursEditorComponent } from './working-hours-editor.component';

describe('WorkingHoursEditorComponent', () => {
  let fixture: ComponentFixture<WorkingHoursEditorComponent>;
  let component: WorkingHoursEditorComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkingHoursEditorComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkingHoursEditorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders all seven days from the generated WeekDay enum with i18n day names (FR-034)', () => {
    const rendered = text();

    expect(WeekDayValues).toHaveLength(7);
    for (const day of WeekDayValues) {
      expect(rendered).toContain(`workingHoursEditor.days.${day}`);
      expect(query(`[data-testid="working-day-${day}"]`)).not.toBeNull();
    }
  });

  it('starts with nothing pre-filled — every day closed and no slots (D-003)', () => {
    const days = component.toWorkingDays();
    expect(days).toHaveLength(7);
    for (const day of days) {
      expect(day.is_open).toBe(0);
      expect(day.slots).toEqual([]);
    }
    expect(component.isValid()).toBe(true);
  });

  it('blocks save when an open day has no slots (B-002)', () => {
    openDay(WeekDay.Monday);
    removeSlot(WeekDay.Monday, 0);

    expect(component.isValid()).toBe(false);
    expect(text()).toContain('workingHoursEditor.slotRequired');
  });

  it('blocks a range whose start is not before its end', () => {
    openDay(WeekDay.Tuesday);
    typeSlot(WeekDay.Tuesday, 0, '17:00', '09:00');

    expect(component.isValid()).toBe(false);
    expect(text()).toContain('workingHoursEditor.rangeInvalid');
  });

  it('blocks two ranges on the same day that overlap', () => {
    openDay(WeekDay.Friday);
    typeSlot(WeekDay.Friday, 0, '09:00', '12:00');
    addSlot(WeekDay.Friday);
    typeSlot(WeekDay.Friday, 1, '11:00', '14:00');

    expect(component.isValid()).toBe(false);
    expect(text()).toContain('workingHoursEditor.rangeOverlap');
  });

  it('accepts two ranges on the same day that do not overlap', () => {
    openDay(WeekDay.Saturday);
    typeSlot(WeekDay.Saturday, 0, '09:00', '12:00');
    addSlot(WeekDay.Saturday);
    typeSlot(WeekDay.Saturday, 1, '13:00', '17:00');

    expect(component.isValid()).toBe(true);
  });

  it('clears and hides slots when a day is marked closed', () => {
    openDay(WeekDay.Wednesday);
    typeSlot(WeekDay.Wednesday, 0, '09:00', '17:00');
    expect(slotInputs(WeekDay.Wednesday)).toHaveLength(2);

    closeDay(WeekDay.Wednesday);

    expect(query(`[data-testid="working-day-${WeekDay.Wednesday}-slots"]`)).toBeNull();
    expect(component.toWorkingDays().find((day) => day.day === WeekDay.Wednesday)?.slots).toEqual(
      [],
    );
    expect(component.isValid()).toBe(true);
  });

  it('emits times as HH:mm with no seconds', () => {
    openDay(WeekDay.Thursday);
    typeSlot(WeekDay.Thursday, 0, '09:00:00', '17:30:00');

    const thursday = component.toWorkingDays().find((day) => day.day === WeekDay.Thursday);
    expect(thursday?.slots[0]).toEqual({ from: '09:00', to: '17:30' });
    expect(component.isValid()).toBe(true);
  });

  it('gives every time input an accessible name and links the day error to it', () => {
    openDay(WeekDay.Tuesday);
    typeSlot(WeekDay.Tuesday, 0, '17:00', '09:00');

    const from = slotInputs(WeekDay.Tuesday)[0] as HTMLInputElement;
    const label = fixture.nativeElement.querySelector(
      `label[for="${from.id}"]`,
    ) as HTMLLabelElement | null;

    expect(from.id).not.toBe('');
    expect(label).not.toBeNull();
    // Material owns aria-invalid/aria-describedby on matInput; driving the
    // control's error state is what makes it report them.
    expect(from.getAttribute('aria-invalid')).toBe('true');
    expect(query('mat-error')).not.toBeNull();
    expect(query(`[id="${component.dayErrorId(WeekDay.Tuesday)}"]`)).not.toBeNull();
  });

  // --- helpers: drive the DOM the way an operator does, so the (input)
  // --- wiring and the rendered error state are both under test.

  // `setDayOpen` is the same method the slide toggle's (change) binding calls,
  // so this drives production code rather than Material's internals.
  function openDay(day: WeekDay): void {
    component.setDayOpen(day, true);
    fixture.detectChanges();
  }

  function closeDay(day: WeekDay): void {
    component.setDayOpen(day, false);
    fixture.detectChanges();
  }

  function addSlot(day: WeekDay): void {
    click(`[data-testid="working-day-${day}-add"]`);
  }

  function removeSlot(day: WeekDay, index: number): void {
    click(`[data-testid="working-day-${day}-remove-${index}"]`);
  }

  function typeSlot(day: WeekDay, index: number, from: string, to: string): void {
    const inputs = slotInputs(day);
    setValue(inputs[index * 2] as HTMLInputElement, from);
    setValue(inputs[index * 2 + 1] as HTMLInputElement, to);
  }

  function slotInputs(day: WeekDay): HTMLInputElement[] {
    return Array.from(
      fixture.nativeElement.querySelectorAll(
        `[data-testid="working-day-${day}-slots"] input[type="time"]`,
      ),
    );
  }

  function setValue(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function click(selector: string): void {
    (query(selector) as HTMLElement).click();
    fixture.detectChanges();
  }

  function query(selector: string): Element | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});
