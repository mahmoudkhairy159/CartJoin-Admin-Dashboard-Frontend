import { BrandCreatePayload, BrandUpdatePayload } from '@domain/models/brand.model';
import { normalizeOptionalText } from '@shared/utils/text';

/** Shape of `brandForm.getRawValue()` — the source every payload is built from. */
export interface BrandFormValue {
  tenant_id: number | null;
  en: { name: string; description: string };
  ar: { name: string; description: string };
  website_url: string;
  sort_order: number | null;
  is_active: boolean;
}

export function toBrandCreatePayload(
  value: BrandFormValue,
  image: File | null,
): BrandCreatePayload {
  const payload: BrandCreatePayload = {
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
    tenant_id: requiredTenant(value.tenant_id),
    website_url: normalizeOptionalText(value.website_url),
    sort_order: value.sort_order,
    is_active: value.is_active ? 1 : 0,
  };
  if (image) {
    payload.image = image;
  }
  return payload;
}

/**
 * `tenant_id` never travels on update — `UpdateBrandRequest` has no rule for
 * it, so a client-supplied value would be silently dropped, not rejected.
 * Neither does a `slug` — it is server-generated and fixed at creation.
 */
export function toBrandUpdatePayload(
  value: BrandFormValue,
  image: File | null,
): BrandUpdatePayload {
  const payload: BrandUpdatePayload = {
    en: toLocalePayload(value.en),
    ar: toLocalePayload(value.ar),
    website_url: normalizeOptionalText(value.website_url),
    sort_order: value.sort_order,
    is_active: value.is_active ? 1 : 0,
  };
  if (image) {
    payload.image = image;
  }
  return payload;
}

function toLocalePayload(value: { name: string; description: string }) {
  return {
    name: value.name.trim(),
    description: normalizeOptionalText(value.description),
  };
}

function requiredTenant(tenantId: number | null): number {
  if (tenantId === null) {
    throw new Error('A tenant must be selected before the payload is built.');
  }
  return tenantId;
}
