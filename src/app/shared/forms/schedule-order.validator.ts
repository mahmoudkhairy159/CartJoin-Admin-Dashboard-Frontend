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
 * Pass `requireCompletePairs` for optional boundaries that must be wholly
 * empty or have both parts set.
 */
export function scheduleOrderValidator(
  options: { allowEqual?: boolean; requireCompletePairs?: boolean } = {},
): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const startDate = group.get('starts_at_date')?.value ?? '';
    const startTime = group.get('starts_at_time')?.value ?? '';
    const endDate = group.get('ends_at_date')?.value ?? '';
    const endTime = group.get('ends_at_time')?.value ?? '';

    if (
      options.requireCompletePairs &&
      (Boolean(startDate) !== Boolean(startTime) || Boolean(endDate) !== Boolean(endTime))
    ) {
      return { dateTimeIncomplete: true };
    }

    const starts = toBackendDateTime(startDate, startTime);
    const ends = toBackendDateTime(endDate, endTime);
    if (starts === null || ends === null) {
      return null;
    }
    const ordered = options.allowEqual ? ends >= starts : ends > starts;
    return ordered ? null : { dateRange: true };
  };
}
