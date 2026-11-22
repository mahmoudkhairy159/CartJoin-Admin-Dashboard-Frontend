import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { CommerceMode } from '@domain/enums/commerce-mode';
import { TenantCreatePayload, TenantUpdatePayload } from '../../models/tenant-payload.model';
import { normalizeOptionalText } from '@shared/utils/text';

/** Shape of `tenantForm.getRawValue()` — the source every payload is built from. */
export interface TenantFormValue {
  en: { name: string };
  ar: { name: string };
  code: string;
  type: TenantTypeEnum | null;
  is_active: 0 | 1;
  email: string;
  phone: string;
  initial_setup?: boolean;
  provisioning?: {
    plan_id: number | null;
    commerce_mode: CommerceMode;
    owner: { name: string; phone: string; email: string };
  };
}

export function toTenantCreatePayload(
  value: TenantFormValue,
  image: File | null,
): TenantCreatePayload {
  const payload: TenantCreatePayload = {
    en: { name: value.en.name },
    ar: { name: value.ar.name },
    type: requiredType(value.type),
    is_active: value.is_active,
    phone: value.phone,
    email: normalizeOptionalText(value.email),
  };
  const code = value.code.trim();
  if (code) {
    payload.code = code;
  }
  if (image) {
    payload.image = image;
  }
  const provisioning = value.provisioning;
  if (value.initial_setup && provisioning?.plan_id != null) {
    payload.is_active = 1;
    payload.plan_id = provisioning.plan_id;
    payload.commerce_mode = provisioning.commerce_mode;
    payload.owner = {
      name: provisioning.owner.name.trim(),
      phone: provisioning.owner.phone.trim(),
      email: normalizeOptionalText(provisioning.owner.email),
    };
  }
  return payload;
}

/**
 * `code` has no rule in `UpdateTenantRequest` and no path to change after
 * creation, so it is stripped here — a stale form model can never submit it
 * (FR-021). The service strips it again at its own boundary.
 */
export function toTenantUpdatePayload(
  value: TenantFormValue,
  image: File | null,
): TenantUpdatePayload {
  const payload: TenantUpdatePayload = {
    en: { name: value.en.name },
    ar: { name: value.ar.name },
    type: requiredType(value.type),
    phone: value.phone,
    email: normalizeOptionalText(value.email),
  };
  if (image) {
    payload.image = image;
  }
  return payload;
}

/** The type control is required, so an invalid form never reaches the mapper. */
function requiredType(type: TenantTypeEnum | null): TenantTypeEnum {
  if (type === null) {
    throw new Error('Tenant type must be selected before the payload is built.');
  }
  return type;
}
