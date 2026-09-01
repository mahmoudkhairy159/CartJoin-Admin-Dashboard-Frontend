import { FlashSaleUpdatePayload } from '@domain/models/flash-sale.model';
import { normalizeOptionalText } from '@shared/utils/text';

/** Shape of `flashSaleForm.getRawValue()`. */
export interface FlashSaleFormValue {
  starts_at: string;
  ends_at: string;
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
    starts_at: toBackendDateTime(value.starts_at),
    ends_at: toBackendDateTime(value.ends_at),
  };

  payload.en = toLocalePayload(value.en);
  payload.ar = toLocalePayload(value.ar);

  if (image) {
    payload.image = image;
  }

  return payload;
}

/** `datetime-local` value → ISO-8601 UTC, or null. */
export function toBackendDateTime(local: string): string | null {
  if (!local) {
    return null;
  }
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** ISO-8601 from the API → `datetime-local` input value. */
export function toDateTimeInputValue(iso: string | null): string {
  if (!iso) {
    return '';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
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
