import { VendorCreatePayload } from '../../models/vendor-payload.model';
import { normalizeOptionalText } from '@shared/utils/text';

/** Shape of `vendorForm.getRawValue()` — the source every payload is built from. */
export interface VendorFormValue {
  en: { name: string; description: string };
  ar: { name: string; description: string };
  slug: string;
  is_active: 0 | 1;
  email: string;
  phone: string;
  website: string;
}

/**
 * `StoreVendorRequest` and `UpdateVendorRequest` accept the same keys — `slug`
 * included, unlike Tenants' write-once `code` — so create and update share one
 * builder. The service, not this function, decides JSON vs multipart: a `logo`
 * present here is what flips the request to `POST` + `_method=PUT`.
 */
export function toVendorPayload(value: VendorFormValue, logo: File | null): VendorCreatePayload {
  const payload: VendorCreatePayload = {
    en: { name: value.en.name, description: normalizeOptionalText(value.en.description) },
    ar: { name: value.ar.name, description: normalizeOptionalText(value.ar.description) },
    is_active: value.is_active,
    email: value.email,
    slug: normalizeOptionalText(value.slug),
    phone: normalizeOptionalText(value.phone),
    website: normalizeOptionalText(value.website),
  };
  if (logo) {
    payload.logo = logo;
  }
  return payload;
}
