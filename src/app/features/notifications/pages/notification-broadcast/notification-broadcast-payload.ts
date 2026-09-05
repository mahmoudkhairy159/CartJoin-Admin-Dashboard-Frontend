import { AbstractControl, ValidationErrors } from '@angular/forms';

import { NotificationType } from '@domain/enums/notification-type';
import { NotificationUserType } from '@domain/enums/notification-user-type';
import {
  NotificationChannel,
  NotificationTranslationsPayload,
  SendNotificationPayload,
} from '../../models/notification.model';

/** The two locales the platform ships (`lang/{en,ar}`). */
export const NOTIFICATION_LOCALES = ['en', 'ar'] as const;
export type NotificationLocale = (typeof NOTIFICATION_LOCALES)[number];

export interface NotificationTranslationFormValue {
  title: string;
  message: string;
}

export interface NotificationBroadcastFormValue {
  user_type: NotificationUserType | null;
  audience: 'all' | 'specific';
  title: string;
  message: string;
  channels: readonly NotificationChannel[];
  type: NotificationType | null;
  data: string;
  translated: boolean;
  translations: Record<NotificationLocale, NotificationTranslationFormValue>;
}

/**
 * `data` is `sometimes|array` server-side, so it must decode to a JSON
 * **object** — a bare string, number or array would be rejected (or silently
 * reinterpreted) by Laravel's array rule.
 */
export function dataJsonValidator(control: AbstractControl): ValidationErrors | null {
  const raw = typeof control.value === 'string' ? control.value.trim() : '';
  if (!raw) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    const isObject = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
    return isObject ? null : { dataJson: true };
  } catch {
    return { dataJson: true };
  }
}

/** A translation entry counts only when **both** halves are present. */
export function isCompleteTranslation(entry: NotificationTranslationFormValue): boolean {
  return entry.title.trim().length > 0 && entry.message.trim().length > 0;
}

/** A half-filled entry is a 422 waiting to happen (`translations.*.title` is `required`). */
export function isPartialTranslation(entry: NotificationTranslationFormValue): boolean {
  const hasTitle = entry.title.trim().length > 0;
  const hasMessage = entry.message.trim().length > 0;
  return hasTitle !== hasMessage;
}

export function completeTranslations(
  value: NotificationBroadcastFormValue,
): NotificationTranslationsPayload {
  if (!value.translated) {
    return {};
  }

  const payload: NotificationTranslationsPayload = {};
  for (const locale of NOTIFICATION_LOCALES) {
    const entry = value.translations[locale];
    if (isCompleteTranslation(entry)) {
      payload[locale] = { title: entry.title.trim(), message: entry.message.trim() };
    }
  }

  return payload;
}

/**
 * Whether the composer has copy the backend can actually deliver.
 *
 * `title`/`message` are `nullable` in `SendNotificationRequest`, so an empty
 * pair passes validation — the controller then falls back to
 * `resolveTitleAndMessage()`, which reads the current locale's `translations`
 * entry. With neither source filled, the request succeeds and every recipient
 * gets a blank notification. This is the client-side rule that closes that gap.
 */
export function hasDeliverableCopy(value: NotificationBroadcastFormValue): boolean {
  if (value.title.trim() && value.message.trim()) {
    return true;
  }

  return Object.keys(completeTranslations(value)).length > 0;
}

/**
 * Builds the `POST /notifications/send-notification` body.
 *
 * `user_type` is always sent — it is `required|integer|in:1,2,3,4`, and
 * `user_ids[]` *narrows* that audience rather than replacing it. Omitting
 * `user_ids` (the "all" mode) is what makes the send a broadcast.
 *
 * `channels` is sent explicitly even though the controller defaults to
 * `[database, fcm]`: an implicit default that differs from what the operator
 * sees checked would be a silent surprise.
 */
export function toSendNotificationPayload(
  value: NotificationBroadcastFormValue,
  userIds: readonly number[],
): SendNotificationPayload {
  const translations = completeTranslations(value);
  const data = parseDataObject(value.data);

  const payload: SendNotificationPayload = {
    user_type: value.user_type as NotificationUserType,
    channels: [...value.channels],
  };

  if (value.audience === 'specific') {
    payload.user_ids = [...userIds];
  }

  if (value.title.trim()) {
    payload.title = value.title.trim();
  }
  if (value.message.trim()) {
    payload.message = value.message.trim();
  }
  if (value.type) {
    payload.type = value.type;
  }
  if (data) {
    payload.data = data;
  }
  if (Object.keys(translations).length > 0) {
    payload.translations = translations;
  }

  return payload;
}

function parseDataObject(raw: string): Record<string, unknown> | undefined {
  const text = raw.trim();
  if (!text) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}
