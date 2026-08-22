import { ComponentFixture, TestBed } from '@angular/core/testing';

import { WeekDay, WeekDayValues } from '@domain/enums/week-day';
import { WorkingHour } from '@domain/models/working-hours.model';
import { provideTranslateStub } from '../../../../../testing/translate.stub';
import { WorkingHoursSummaryComponent } from './working-hours-summary.component';

/** Today in `WeekDay` terms — the highlighted row moves with the calendar. */
const today = (new Date().getDay() + 1) as WeekDay;
/** Any other day, so "today" assertions never collide with the fixture day. */
const otherDay = ((today % 7) + 1) as WeekDay;

describe('WorkingHoursSummaryComponent', () => {
  let fixture: ComponentFixture<WorkingHoursSummaryComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkingHoursSummaryComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkingHoursSummaryComponent);
  });

  it('shows the not-configured empty state when no day is open', () => {
    render([]);

    expect(query('app-empty-state')).not.toBeNull();
    expect(text()).toContain('tenants.workingHours.notConfigured.title');
    expect(query('[data-testid="working-hours-now"]')).toBeNull();
  });

  it('renders all seven days, marking the unconfigured ones closed', () => {
    render([openDay(otherDay, [{ from: '09:00', to: '17:00' }])]);

    for (const day of WeekDayValues) {
      expect(query(`[data-testid="working-hours-day-${day}"]`)).not.toBeNull();
    }
    expect(text()).toContain('workingHoursEditor.closed');
  });

  /*
   * The platform serialises slot times as Carbon, so the wire value is an ISO
   * timestamp with a meaningless date. Rendering it verbatim was the original
   * defect; feeding it to `new Date` would be the next one.
   */
  it('formats the platform ISO slot values as wall-clock readings', () => {
    render([
      openDay(otherDay, [
        { from: '2026-08-22T09:00:00.000000Z', to: '2026-08-22T17:00:00.000000Z' },
      ]),
    ]);

    const rendered = text();
    expect(rendered).not.toContain('2026-08-22T09:00:00.000000Z');
    expect(rendered).toContain('9:00');
    expect(rendered).toContain('5:00');
  });

  it('summarises open days and the weekly total', () => {
    render([
      openDay(otherDay, [{ from: '09:00', to: '17:00' }]),
      openDay(today, [{ from: '10:00', to: '14:00' }]),
    ]);

    expect(text()).toContain('tenants.workingHours.summary.openDays');
    expect(fixture.componentInstance.openDayCount()).toBe(2);
    // 8h + 4h. The unit suffix is a translation key under the stub.
    expect(fixture.componentInstance.weeklyTotal()).toMatch(/^12/);
  });

  it('marks today and reports the open/closed state', () => {
    render([openDay(today, [{ from: '00:00', to: '23:59' }])]);

    const row = query(`[data-testid="working-hours-day-${today}"]`);
    expect(row?.classList.contains('is-today')).toBe(true);
    expect(text()).toContain('tenants.workingHours.today');
    expect(query('[data-testid="working-hours-now"]')?.textContent).toContain(
      'tenants.workingHours.status.openNow',
    );
  });

  it('reports closed-now when today has no live slot', () => {
    render([openDay(otherDay, [{ from: '09:00', to: '17:00' }])]);

    expect(query('[data-testid="working-hours-now"]')?.textContent).toContain(
      'tenants.workingHours.status.closedNow',
    );
  });

  /** An open day with no usable slot is data noise, not an open day. */
  it('treats an open day with no parseable slot as closed', () => {
    render([openDay(otherDay, [{ from: '', to: '' }])]);

    expect(query('app-empty-state')).not.toBeNull();
  });

  function render(hours: readonly WorkingHour[]): void {
    fixture.componentRef.setInput('hours', hours);
    fixture.detectChanges();
  }

  function openDay(day: WeekDay, slots: readonly { from: string; to: string }[]): WorkingHour {
    return {
      id: day,
      day,
      day_name: '',
      is_open: 1,
      slots: slots.map((slot, index) => ({ id: index + 1, ...slot })),
    };
  }

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});
