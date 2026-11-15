import { BidiTranslateComponent } from '@shared/components/bidi-translate/bidi-translate.component';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { interval } from 'rxjs';

import { I18nService } from '@core/i18n/i18n.service';
import { WeekDay, WeekDayValues } from '@domain/enums/week-day';
import { WorkingHour } from '@domain/models/working-hours.model';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import {
  clockRangeMinutes,
  formatClockTime,
  formatDuration,
  isWithinClockRange,
  normalizeClockTime,
} from '@shared/utils/clock-time';

/** How often the open/closed pill re-evaluates. A minute is the display grain. */
const TICK_MS = 60_000;

interface SlotView {
  from: string;
  to: string;
  duration: string;
  live: boolean;
}

interface DayView {
  day: WeekDay;
  isOpen: boolean;
  isToday: boolean;
  slots: readonly SlotView[];
  total: string;
}

/**
 * Read-only trading week for the tenant overview.
 *
 * Replaces the definition-list rendering, which printed the platform's raw
 * `2026-08-22T09:00:00.000000Z` slot values and gave a closed day the same
 * visual weight as an open one. Times are formatted as wall-clock readings —
 * see `@shared/utils/clock-time` for why they are never fed to `new Date`.
 */
@Component({
  selector: 'app-working-hours-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BidiTranslateComponent, TranslatePipe, EntityCardComponent, EmptyStateComponent],
  templateUrl: './working-hours-summary.component.html',
  styleUrl: './working-hours-summary.component.scss',
})
export class WorkingHoursSummaryComponent {
  private readonly i18n = inject(I18nService);

  /** Stored week from `GET /tenants/{id}` — missing days are treated as closed. */
  readonly hours = input<readonly WorkingHour[]>([]);

  /**
   * Minutes since local midnight, refreshed each minute so the "open now" pill
   * and the live-slot highlight stay honest on a page left open.
   */
  private readonly nowMinutes = signal(minutesNow());
  private readonly today = signal(todayWeekDay());

  readonly days = computed<readonly DayView[]>(() => {
    const locale = this.i18n.language();
    const today = this.today();
    const now = this.nowMinutes();
    const byDay = new Map(this.hours().map((entry) => [entry.day, entry]));

    return WeekDayValues.map((day) => {
      const entry = byDay.get(day);
      const isOpen = entry?.is_open === 1 && (entry?.slots.length ?? 0) > 0;
      const slots = isOpen
        ? (entry?.slots ?? [])
            .map((slot) => ({
              from: normalizeClockTime(slot.from),
              to: normalizeClockTime(slot.to),
            }))
            .filter((slot) => slot.from !== '' && slot.to !== '')
            .map((slot) => ({
              from: formatClockTime(slot.from, locale),
              to: formatClockTime(slot.to, locale),
              duration: this.duration(clockRangeMinutes(slot.from, slot.to), locale),
              live: day === today && isWithinClockRange(slot.from, slot.to, now),
            }))
        : [];

      return {
        day,
        isOpen: slots.length > 0,
        isToday: day === today,
        slots,
        total: this.duration(this.dayMinutes(entry), locale),
      };
    });
  });

  readonly openDayCount = computed(() => this.days().filter((day) => day.isOpen).length);
  readonly configured = computed(() => this.openDayCount() > 0);
  readonly isOpenNow = computed(() => this.days().some((day) => day.slots.some((s) => s.live)));

  readonly weeklyTotal = computed(() =>
    this.duration(
      this.hours().reduce((total, entry) => total + this.dayMinutes(entry), 0),
      this.i18n.language(),
    ),
  );

  constructor() {
    interval(TICK_MS)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        this.nowMinutes.set(minutesNow());
        this.today.set(todayWeekDay());
      });
  }

  private dayMinutes(entry: WorkingHour | undefined): number {
    if (entry?.is_open !== 1) {
      return 0;
    }
    return entry.slots.reduce((total, slot) => total + clockRangeMinutes(slot.from, slot.to), 0);
  }

  /**
   * `instant()` reads the catalogue without registering a dependency, so the
   * unit suffixes would stay English after a language switch without this.
   */
  private duration(minutes: number, locale: string): string {
    this.i18n.catalogueVersion();
    return formatDuration(
      minutes,
      locale,
      this.i18n.instant('tenants.workingHours.units.hour'),
      this.i18n.instant('tenants.workingHours.units.minute'),
    );
  }
}

function minutesNow(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

/** `WeekDay` is 1-based from Sunday; `Date#getDay()` is 0-based from Sunday. */
function todayWeekDay(): WeekDay {
  return (new Date().getDay() + 1) as WeekDay;
}
