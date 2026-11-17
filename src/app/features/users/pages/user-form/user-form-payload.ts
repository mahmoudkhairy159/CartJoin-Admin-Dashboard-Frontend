import { normalizeOptionalText } from '@shared/utils/text';
import { UserCreatePayload, UserUpdatePayload } from '../../models/user-payload.model';

export interface UserFormValue {
  tenant_id: number | null;
  name: string;
  username: string;
  email: string;
  phone: string;
  password: string;
  password_confirmation: string;
  is_active: 0 | 1;
  blocked: 0 | 1;
}

/**
 * Create: a blank `username`/`email` is omitted so the observer generates a
 * username and the request normalizes a blank email — an empty string must
 * never be sent expecting server defaults.
 */
export function toUserCreatePayload(value: UserFormValue, image: File | null): UserCreatePayload {
  const payload: UserCreatePayload = {
    tenant_id: value.tenant_id ?? 0,
    name: value.name,
    phone: value.phone,
    password: value.password,
    password_confirmation: value.password_confirmation,
    is_active: value.is_active,
    blocked: value.blocked,
    username: normalizeOptionalText(value.username),
    email: normalizeOptionalText(value.email),
  };
  if (image) {
    payload.image = image;
  }
  return payload;
}

/**
 * Update: same shape minus the password pair when the operator left both
 * blank. `username` is stripped by the API service — it has no validation
 * rule on update, so the server would drop it anyway.
 */
export function toUserUpdatePayload(value: UserFormValue, image: File | null): UserUpdatePayload {
  const { password, password_confirmation, ...base } = toUserCreatePayload(value, image);
  const changesPassword = Boolean(value.password.trim() || value.password_confirmation.trim());
  const update = { ...base, tenant_id: value.tenant_id };
  return changesPassword ? { ...update, password, password_confirmation } : update;
}
