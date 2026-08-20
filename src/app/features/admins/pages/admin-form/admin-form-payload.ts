import { ValidatorFn, Validators } from '@angular/forms';

import {
  AdminCreatePayload,
  AdminUpdatePayload,
} from '../../models/admin-payload.model';
import {
  adminPasswordConfirmationValidators,
  adminPasswordValidators,
} from '@shared/validators/admin-auth.validators';

/** Shape of `adminForm.getRawValue()` — the source every payload is built from. */
export interface AdminFormValue {
  name: string;
  username: string;
  email: string;
  phone: string;
  birth_date: string;
  is_active: 0 | 1;
  blocked: 0 | 1;
  role_id: number | null;
  password: string;
  password_confirmation: string;
}

export function toAdminCreatePayload(value: AdminFormValue, image: File | null): AdminCreatePayload {
  const payload: AdminCreatePayload = {
    name: value.name,
    email: value.email,
    phone: value.phone,
    birth_date: normalizeOptionalText(value.birth_date),
    is_active: value.is_active,
    blocked: value.blocked,
    role_id: value.role_id ?? 0,
    password: value.password,
    password_confirmation: value.password_confirmation,
  };
  const username = value.username.trim();
  if (username) {
    payload.username = username;
  }
  if (image) {
    payload.image = image;
  }
  return payload;
}

export function toAdminUpdatePayload(value: AdminFormValue, image: File | null): AdminUpdatePayload {
  // Do not replicate the self-security-field privilege rule client-side: whether the actor may
  // change their own role, active state, or blocked state depends on server-only grant state.
  // Per FR-005, the form submits and renders the server's localized refusal message inline.
  const payload: AdminUpdatePayload = {
    name: value.name,
    email: value.email,
    phone: value.phone,
    birth_date: normalizeOptionalText(value.birth_date),
    is_active: value.is_active,
    blocked: value.blocked,
    role_id: value.role_id ?? 0,
  };
  const password = value.password.trim();
  const confirmation = value.password_confirmation.trim();
  if (password || confirmation) {
    payload.password = value.password;
    payload.password_confirmation = value.password_confirmation;
  }
  if (image) {
    payload.image = image;
  }
  return payload;
}

/** Edit mode: password pair optional, but the full policy applies once either field is filled. */
export function optionalAdminPasswordValidators(): ValidatorFn[] {
  const validators = adminPasswordValidators('password_confirmation').filter(
    (validator) => validator !== Validators.required,
  );

  return [
    (control) => {
      if (!String(control.value ?? '').trim()) {
        return null;
      }

      return validators.reduce(
        (errors, validator) => ({ ...errors, ...(validator(control) ?? {}) }),
        null as ReturnType<ValidatorFn>,
      );
    },
  ];
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}
