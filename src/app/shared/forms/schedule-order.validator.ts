import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

import { toBackendDateTime } from '@shared/utils/date-time-parts';

/**
 * Strict "ends after starts" across a date+time picker pair. Reads the
 * `starts_at_date` / `starts_at_time` / `ends_at_date` / `ends_at_time`
 * controls — the shared schedule-field names (coupon, flash-sale and banner
 * forms).
 *
 * Compares the combined instants, not the date halves, so a same-day sale
 * (10:00 → 20:00) stays valid. Pass `{ allowEqual: true }` where the backend
 * uses `after_or_equal` (banners) instead of `after:` (coupons, flash-sales).
 * Incomplete halves are left to the controls' own required/optional handling.
 */
export function scheduleOrderValidator(options: { allowEqual?: boolean } = {}): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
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
    const ordered = options.allowEqual ? ends >= starts : ends > starts;
    return ordered ? null : { dateRange: true };
  };
}
