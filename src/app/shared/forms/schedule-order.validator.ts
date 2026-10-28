import { AbstractControl, ValidationErrors } from '@angular/forms';

import { toBackendDateTime } from '@shared/utils/date-time-parts';

/**
 * Strict "ends after starts" across a date+time picker pair. Reads the
 * `starts_at_date` / `starts_at_time` / `ends_at_date` / `ends_at_time`
 * controls — the shared schedule-field names (coupon and flash-sale forms).
 *
 * Compares the combined instants, not the date halves, so a same-day sale
 * (10:00 → 20:00) stays valid. The backend uses `after:`, not
 * `after_or_equal`, so equality fails too. Incomplete halves are left to the
 * controls' own required/optional handling.
 */
export function scheduleOrderValidator(group: AbstractControl): ValidationErrors | null {
  const starts = toBackendDateTime(
    group.get('starts_at_date')?.value ?? '',
    group.get('starts_at_time')?.value ?? '',
  );
  const ends = toBackendDateTime(
    group.get('ends_at_date')?.value ?? '',
    group.get('ends_at_time')?.value ?? '',
  );
  if (starts === null || ends === null) {
    return null;
  }
  return ends > starts ? null : { dateRange: true };
}
