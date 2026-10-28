/**
 * Date (`YYYY-MM-DD`) + clock (`HH:mm`) picker pairs ↔ ISO-8601 UTC.
 *
 * The schedule pickers (app-date-field + app-time-field) hold the two halves
 * separately; the payload layer combines them into the backend's ISO-8601 UTC
 * timestamp and the patch layer splits a loaded record back into the pair.
 * Both directions construct Dates ONLY from an explicit local
 * `YYYY-MM-DDTHH:mm` shape so browser timezone handling stays consistent.
 */

/** ISO-8601 UTC from the picker pair, or `null` when either half is missing. */
export function toBackendDateTime(date: string, time: string): string | null {
  if (!date || !time) {
    return null;
  }
  const stamp = new Date(`${date}T${time}`);
  return Number.isNaN(stamp.getTime()) ? null : stamp.toISOString();
}

/** ISO-8601 from the API → the `{ date, time }` pair the pickers consume. */
export function toInputDateTimeParts(iso: string | null): { date: string; time: string } {
  if (!iso) {
    return { date: '', time: '' };
  }
  const stamp = new Date(iso);
  if (Number.isNaN(stamp.getTime())) {
    return { date: '', time: '' };
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(stamp.getDate())}`,
    time: `${pad(stamp.getHours())}:${pad(stamp.getMinutes())}`,
  };
}
