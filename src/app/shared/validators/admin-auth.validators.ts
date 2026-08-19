import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

import { phoneE164Validator } from './phone-e164.validator';
import { passwordPolicyValidator } from './password-policy.validator';

export const ADMIN_NAME_MIN_LENGTH = 6;
export const ADMIN_TEXT_MAX_LENGTH = 256;
export const ADMIN_PASSWORD_MIN_LENGTH = 8;
export const ADMIN_PASSWORD_MAX_LENGTH = 256;
/**
 * Laravel's `max:5000` on `image` is measured in kilobytes, not megabytes, so
 * the real ceiling is 5000 KB — slightly under a true 5 MiB. Using 5 MiB here
 * would let a file through the client only for the server to reject it at 422.
 */
export const ADMIN_AVATAR_MAX_BYTES = 5000 * 1024;
export const ADMIN_AVATAR_TYPES = [
  'image/jpeg',
  'image/png',
  'image/jpg',
  'image/svg+xml',
] as const;
export const ADMIN_IMPORT_MAX_BYTES = 10240 * 1024;
export const ADMIN_IMPORT_EXTENSIONS = ['xlsx', 'xls', 'csv'] as const;

export type AdminImportFileValidationError = 'invalidExtension' | 'tooLarge';

/**
 * Backend only requires `alpha_num`; the UI keeps the existing OTP-sized
 * bounds so accidental pasted paragraphs are caught before submission.
 */
export const RECOVERY_CODE_PATTERN = /^[A-Za-z0-9]{4,10}$/;

export function loginIdentityValidators() {
  return [Validators.required];
}

export function loginPasswordValidators() {
  return [Validators.required];
}

export function recoveryEmailValidators() {
  return [Validators.required, Validators.email];
}

export function recoveryCodeValidators() {
  return [Validators.required, Validators.pattern(RECOVERY_CODE_PATTERN)];
}

export function adminPasswordValidators(confirmationControlName?: string) {
  return [
    Validators.required,
    Validators.maxLength(ADMIN_PASSWORD_MAX_LENGTH),
    passwordPolicyValidator(confirmationControlName),
  ];
}

export function adminPasswordConfirmationValidators() {
  return [Validators.required, Validators.maxLength(ADMIN_PASSWORD_MAX_LENGTH)];
}

export function currentAdminPasswordValidators() {
  return [Validators.required];
}

export function adminNameValidators() {
  return [
    Validators.required,
    Validators.minLength(ADMIN_NAME_MIN_LENGTH),
    Validators.maxLength(ADMIN_TEXT_MAX_LENGTH),
  ];
}

export function adminUsernameValidators() {
  return adminNameValidators();
}

export function optionalAdminUsernameValidators(): ValidatorFn[] {
  return [optionalTrimmedTextLengthValidator(ADMIN_NAME_MIN_LENGTH, ADMIN_TEXT_MAX_LENGTH)];
}

export function adminEmailValidators() {
  return [Validators.required, Validators.email];
}

export function adminPhoneValidators() {
  return [Validators.required, phoneE164Validator()];
}

export function optionalAdminBirthDateValidators() {
  return [beforeTodayValidator];
}

/**
 * Mirrors the backend rule `nullable, date, before:today`. A blank value is valid — required-ness
 * is the caller's job — but a supplied date must be strictly before today, matching the 422 the
 * server would otherwise return on `birth_date`.
 */
function beforeTodayValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value as string | null;
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { beforeToday: true };
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  return parsed.getTime() < todayStart.getTime() ? null : { beforeToday: true };
}

export function fcmTokenValidators() {
  return [Validators.required];
}

export function validateAdminAvatar(file: File): string | null {
  if (!ADMIN_AVATAR_TYPES.includes(file.type as (typeof ADMIN_AVATAR_TYPES)[number])) {
    return 'profile.avatar.invalidType';
  }

  if (file.size > ADMIN_AVATAR_MAX_BYTES) {
    return 'profile.avatar.tooLarge';
  }

  return null;
}

export function validateAdminImportFile(file: File): AdminImportFileValidationError | null {
  const extension = file.name.split('.').pop()?.toLowerCase();

  if (!extension || !ADMIN_IMPORT_EXTENSIONS.includes(extension as AdminImportExtension)) {
    return 'invalidExtension';
  }

  if (file.size > ADMIN_IMPORT_MAX_BYTES) {
    return 'tooLarge';
  }

  return null;
}

type AdminImportExtension = (typeof ADMIN_IMPORT_EXTENSIONS)[number];

function optionalTrimmedTextLengthValidator(minLength: number, maxLength: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const rawValue = control.value;
    const value = typeof rawValue === 'string' ? rawValue.trim() : '';

    if (!value) {
      return null;
    }

    if (value.length < minLength) {
      return {
        minlength: {
          requiredLength: minLength,
          actualLength: value.length,
        },
      };
    }

    if (value.length > maxLength) {
      return {
        maxlength: {
          requiredLength: maxLength,
          actualLength: value.length,
        },
      };
    }

    return null;
  };
}
