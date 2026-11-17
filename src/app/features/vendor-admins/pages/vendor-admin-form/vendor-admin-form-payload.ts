import { VendorAdminAddressType } from '@domain/enums/vendor-admin-address-type';
import {
  VendorAdminAddressPayload,
  VendorAdminCreatePayload,
  VendorAdminProfilePayload,
  VendorAdminUpdatePayload,
} from '../../models/vendor-admin-payload.model';
import { normalizeOptionalText } from '@shared/utils/text';

interface VendorAdminAddressFormValue {
  type: VendorAdminAddressType | null;
  label: string;
  phone: string;
  address: string;
  postal_code: string;
  /**
   * The three geography levels, chosen through the shared cascade.
   *
   * They are genuinely writable here — unlike on a branch address, where the
   * form request accepts none of them — and the platform now correlates them:
   * a state must belong to the submitted country and a city to the submitted
   * state, or the write is a 422 on that field.
   */
  country_id: number | null;
  state_id: number | null;
  city_id: number | null;
}

export interface VendorAdminFormValue {
  vendor_id: number | null;
  role_id: number | null;
  name: string;
  email: string;
  phone: string;
  password: string;
  password_confirmation: string;
  is_active: 0 | 1;
  is_owner: 0 | 1;
  profile: {
    preferred_locale: string;
    bio: string;
    date_of_birth: string;
    gender: number | null;
    nationality: string;
    national_id: string;
  };
  address: VendorAdminAddressFormValue;
}

/**
 * JSON only — a vendor admin has no avatar/image field, so no write on this
 * feature is ever multipart (vendor-admins.md Models).
 */
export function toVendorAdminCreatePayload(value: VendorAdminFormValue): VendorAdminCreatePayload {
  const payload: VendorAdminCreatePayload = {
    vendor_id: value.vendor_id ?? 0,
    role_id: value.role_id,
    name: value.name,
    email: value.email,
    phone: value.phone,
    password: value.password,
    password_confirmation: value.password_confirmation,
    is_active: value.is_active,
    is_owner: value.is_owner,
  };
  const profile = toProfilePayload(value.profile);
  const address = toAddressPayload(value.address);
  if (profile) payload.profile = profile;
  if (address) payload.address = address;
  return payload;
}

export function toVendorAdminUpdatePayload(value: VendorAdminFormValue): VendorAdminUpdatePayload {
  const { password, password_confirmation, ...base } = toVendorAdminCreatePayload(value);
  const changesPassword = Boolean(value.password.trim() || value.password_confirmation.trim());
  return changesPassword ? { ...base, password, password_confirmation } : base;
}

function toAddressPayload(value: VendorAdminAddressFormValue): VendorAdminAddressPayload | null {
  const anyValue = Object.values(value).some((item) => item !== null && String(item).trim() !== '');
  if (!anyValue) return null;
  return {
    label: normalizeOptionalText(value.label),
    address: value.address,
    type: value.type,
    phone: normalizeOptionalText(value.phone),
    postal_code: normalizeOptionalText(value.postal_code),
    // Always sent, including as `null`. The form seeds these from the stored
    // address, so an untouched field re-sends what was already there; sending
    // `null` is how the operator clears a level they deliberately emptied.
    country_id: value.country_id,
    state_id: value.state_id,
    city_id: value.city_id,
  };
}

function toProfilePayload(
  value: VendorAdminFormValue['profile'],
): VendorAdminProfilePayload | null {
  const anyValue = Object.values(value).some((item) => item !== null && String(item).trim() !== '');
  if (!anyValue) return null;
  return {
    preferred_locale: normalizeOptionalText(value.preferred_locale),
    bio: normalizeOptionalText(value.bio),
    date_of_birth: normalizeOptionalText(value.date_of_birth),
    gender: value.gender,
    nationality: normalizeOptionalText(value.nationality),
    national_id: normalizeOptionalText(value.national_id),
  };
}
