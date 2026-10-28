import { FlashSaleUpdatePayload } from '@domain/models/flash-sale.model';
import { toBackendDateTime } from '@shared/utils/date-time-parts';
import { normalizeOptionalText } from '@shared/utils/text';

/** Shape of `flashSaleForm.getRawValue()`. Schedule fields are `YYYY-MM-DD` + `HH:mm` pairs. */
export interface FlashSaleFormValue {
  starts_at_date: string;
  starts_at_time: string;
  ends_at_date: string;
  ends_at_time: string;
  en: { name: string; description: string };
  ar: { name: string; description: string };
}

/**
 * Every field is `sometimes` on `UpdateFlashSaleRequest`. Translations use the
 * locale-keyed `{locale}.{field}` shape (the Astrotomic/house pattern): each
 * locale bag is sent whole when its name is non-blank — `{locale}.name` is
 * `required` whenever the locale is present, so a blank name omits the locale
 * entirely rather than sending an empty string.
 */
export function toFlashSaleUpdatePayload(
  value: FlashSaleFormValue,
  image: File | null,
): FlashSaleUpdatePayload {
  const payload: FlashSaleUpdatePayload = {
    starts_at: toBackendDateTime(value.starts_at_date, value.starts_at_time),
    ends_at: toBackendDateTime(value.ends_at_date, value.ends_at_time),
  };

  payload.en = toLocalePayload(value.en);
  payload.ar = toLocalePayload(value.ar);

  if (image) {
    payload.image = image;
  }

  return payload;
}

function toLocalePayload(value: { name: string; description: string }) {
  const name = value.name.trim();
  if (!name) {
    return undefined;
  }

  return {
    name,
    description: normalizeOptionalText(value.description),
  };
}
