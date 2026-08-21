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
      expect(fixture.nativeElement.querySelector(`[data-testid="working-day-${day}"]`)).not.toBeNull();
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
    component.setDayOpen(WeekDay.Monday, true);
    fixture.detectChanges();

    expect(component.isValid()).toBe(false);
    expect(text()).toContain('workingHoursEditor.slotRequired');
  });

  it('blocks a range whose start is not before its end', () => {
    component.setDayOpen(WeekDay.Tuesday, true);
    component.setSlot(WeekDay.Tuesday, 0, { from: '17:00', to: '09:00' });
    fixture.detectChanges();

    expect(component.isValid()).toBe(false);
    expect(text()).toContain('workingHoursEditor.rangeInvalid');
  });

  it('clears and hides slots when a day is marked closed', () => {
    component.setDayOpen(WeekDay.Wednesday, true);
    component.setSlot(WeekDay.Wednesday, 0, { from: '09:00', to: '17:00' });
    fixture.detectChanges();

    expect(component.slotCount(WeekDay.Wednesday)).toBe(1);

    component.setDayOpen(WeekDay.Wednesday, false);
    fixture.detectChanges();

    expect(component.slotCount(WeekDay.Wednesday)).toBe(0);
    expect(fixture.nativeElement.querySelector(`[data-testid="working-day-${WeekDay.Wednesday}-slots"]`)).toBeNull();
    expect(component.isValid()).toBe(true);
  });

  it('emits times as HH:mm with no seconds', () => {
    component.setDayOpen(WeekDay.Thursday, true);
    component.setSlot(WeekDay.Thursday, 0, { from: '09:00:00', to: '17:30:00' });
    fixture.detectChanges();

    const thursday = component.toWorkingDays().find((day) => day.day === WeekDay.Thursday);
    expect(thursday?.slots[0]).toEqual({ from: '09:00', to: '17:30' });
    expect(component.isValid()).toBe(true);
  });

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});
