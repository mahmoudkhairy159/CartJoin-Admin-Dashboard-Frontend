import type { JsonObject, JsonValue } from '@cartjoin/dashboard-core/json-value-editor';
import { NotificationTarget } from '@domain/enums/notification-target';
import { NotificationType } from '@domain/enums/notification-type';
import { NotificationUserType } from '@domain/enums/notification-user-type';

/**
 * `channel` and `status` are **not** PHP enum classes — the codegen therefore
 * emits nothing for them and they are hand-written here (the only two
 * hand-written unions in the feature).
 *
 * Sources:
 * - channel: `UpdateNotificationRequest` / `SendNotificationRequest`
 *   `Rule::in(['database','email','sms','fcm'])`, and the controller's
 *   `private const IN_APP_CHANNEL = 'database'`.
 * - status: `UpdateNotificationRequest` `Rule::in(['pending','sent','failed'])`.
 *
 * Both arrive on the wire as plain lowercase strings, never as ints.
 */
export const NOTIFICATION_CHANNELS = ['database', 'email', 'sms', 'fcm'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const NOTIFICATION_STATUSES = ['pending', 'sent', 'failed'] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

/**
 * The **only** channel the admin index can ever return.
 * `Admin\NotificationController::index` merges
 * `['channel' => self::IN_APP_CHANNEL]` over `$request->all()`, so a
 * caller-supplied `channel` is overwritten server-side and email/sms/fcm rows
 * are unreachable from this list by design. The UI must not offer a channel
 * filter, because the control could not do anything.
 */
export const NOTIFICATION_LIST_CHANNEL: NotificationChannel = 'database';

/**
 * `notifications.user_type` stores a **fully-qualified PHP class name**, not the
 * `NotificationUserType` int. Two places prove it:
 *
 * - `Admin\NotificationController::index` compares `$filters['user_type']` to
 *   `User::class` before adding the tenant eager-loads;
 * - `MarkAllAsReadRequest` validates `user_type` with
 *   `Rule::in([User::class, TenantAdmin::class, Admin::class, VendorAdmin::class])`.
 *
 * So the whitelist *is* the published contract for the `userType` filter and
 * for `POST /notifications/mark-all-as-read`. The URL and every component still
 * speak the generated int enum; the class name appears only at the wire edge,
 * mapped here exactly once.
 */
export const NOTIFICATION_USER_TYPE_CLASSES: Readonly<Record<NotificationUserType, string>> = {
  [NotificationUserType.CUSTOMER]: 'Modules\\User\\App\\Models\\User',
  [NotificationUserType.TENANT_ADMIN]: 'Modules\\TenantAdmin\\App\\Models\\TenantAdmin',
  [NotificationUserType.ADMIN]: 'Modules\\Admin\\App\\Models\\Admin',
  [NotificationUserType.VENDOR_ADMIN]: 'Modules\\VendorAdmin\\App\\Models\\VendorAdmin',
};

/** `readAt` accepts these two sentinels (`NotificationFilter::readAt`). */
export const NOTIFICATION_READ_STATES = ['null', 'not_null'] as const;
export type NotificationReadState = (typeof NOTIFICATION_READ_STATES)[number];

/**
 * `NotificationResource` emits `type` as an **object**, not a scalar:
 * `{ value: <string enum value>, label: <int> }`.
 *
 * `NotificationType::label()` is declared `: int` in the backend enum, so
 * `label` is a meaningless integer here — never render it. Display copy comes
 * from the generated `NotificationTypeLabels` wired through i18n, exactly as
 * CLAUDE.md's "Generated code" section requires.
 */
interface NotificationTypeRef {
  value: NotificationType | string;
  label?: number | string | null;
}

interface NotificationTopicRef {
  id: number;
  key: string;
  name: string;
}

interface NotificationTenantRef {
  id: number;
  name: string | null;
}

/**
 * Single-recipient shape (`user`). Note the asymmetry the resource ships with:
 * `user.type` is a **slug** (`userTypeToSlug`), while `users[].user.type` is the
 * **int** enum value (`userTypeToEnumValue`). Both are modelled, neither is
 * relied on for routing — `user_type` on the row is the authoritative kind.
 */
interface NotificationUserRef {
  id: number;
  name: string | null;
  email: string | null;
  phone: string | null;
  image_url: string | null;
  type?: string | number | null;
  tenant?: NotificationTenantRef | null;
}

/** One row of `users[]` — a broadcast's per-recipient delivery record. */
export interface NotificationRecipientRow {
  id: number;
  user_type: NotificationUserType;
  status: NotificationStatus | string | null;
  read_at: string | null;
  sent_at: string | null;
  user?: NotificationUserRef;
}

export interface NotificationTranslationRow {
  locale: string;
  title: string | null;
  message: string | null;
}

export type NotificationData = JsonObject | JsonValue[];

/**
 * `Modules/Notification/App/resources/Admin/Notification/NotificationResource.php`.
 *
 * Every key after `user_type` is conditional (`when`/`whenLoaded`), so each is
 * optional here rather than nullable — an absent key means "not loaded", which
 * is not the same as "empty".
 */
export interface AdminNotification {
  id: number;
  /** Locale-resolved by the backend from the translation table. */
  title: string;
  message: string;
  type: NotificationTypeRef | null;
  channel: NotificationChannel | string;
  status: NotificationStatus | string;
  read_at: string | null;
  sent_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  is_broadcast: boolean | 0 | 1;
  delivery_summary?: {
    channels: Record<string, Record<string, number>>;
    overdue: number;
  };
  target: NotificationTarget | null;
  target_label: string | null;
  user_type: NotificationUserType;
  /** The edit request can opt into this field. An absent field means it was withheld. */
  data?: NotificationData | null;
  /**
   * **LIM-OPEN-1 — known wrong.** The resource reads
   * `$this->recipients_count ?? 0` while the repository counts `users_count`,
   * so a broadcast routinely reports `0`. Render it only beside an explicit
   * caveat and never derive behaviour from it.
   */
  recipients_count?: number;
  translations?: readonly NotificationTranslationRow[];
  topic?: NotificationTopicRef;
  user?: NotificationUserRef;
  users?: readonly NotificationRecipientRow[];
}

/**
 * `Modules/Notification/App/resources/Shared/Notification/NotificationResource.php`
 * — the `/me/notifications` row. Flatter and differently keyed from the admin
 * resource: `type` is a **plain string**, `data` is always present, `is_read` is
 * precomputed, and there is no `target`/`user_type`/`is_broadcast`.
 */
export interface NotificationUnreadCount {
  unread_count: number;
}

export interface MyNotification {
  action_url?: string | null;
  category?: string;
  id: number;
  title: string;
  message: string;
  type: NotificationType | string | null;
  channel: NotificationChannel | string;
  status: NotificationStatus | string;
  data: Record<string, unknown>;
  is_read: boolean;
  read_at: string | null;
  sent_at: string | null;
  created_at: string | null;
  topic?: NotificationTopicRef;
}

/**
 * `GET /notifications/statistics/overview` — a **flat** object, not a
 * collection: no `data[]`, no pagination, no per-channel breakdown. Rendered as
 * KPI cards.
 */
export interface NotificationStatistics {
  total: number;
  sent: number;
  pending: number;
  failed: number;
  read: number;
  unread: number;
}

/** Locale-keyed translation map, e.g. `{ en: {...}, ar: {...} }`. */
export type NotificationTranslationsPayload = Record<string, { title: string; message: string }>;

/**
 * `SendNotificationRequest`.
 *
 * `user_type` is `required|integer|in:1,2,3,4` — it is **always** sent, and
 * `user_ids[]` narrows that audience to specific members. (The feature doc's
 * "user_type XOR user_ids" phrasing is looser than the rules: omitting
 * `user_type` is a 422, never a valid "specific users" call.)
 *
 * `title`/`message` are `nullable` at the request level because the controller
 * can resolve them out of `translations` — but one of the two sources must
 * produce copy or the recipients get an empty notification.
 */
export interface SendNotificationPayload {
  audience_mode?: 'all' | 'selected';
  purpose?: 'operational';
  user_type: NotificationUserType;
  user_ids?: readonly number[];
  title?: string;
  message?: string;
  channels?: readonly NotificationChannel[];
  type?: NotificationType;
  data?: JsonObject;
  translations?: NotificationTranslationsPayload;
}

/** The `sendNotificationByUserType` service result echoed back by the controller. */
export interface SendNotificationResult {
  id?: number;
  status?: string;
  user_type?: number;
  user_ids?: readonly number[];
  recipients_count: number;
  channels?: readonly string[];
  title?: string;
  message?: string;
  translations?: NotificationTranslationsPayload;
}

/** `UpdateNotificationRequest` — every key is `sometimes`. */
export interface UpdateNotificationPayload {
  topic_id?: number | null;
  type?: NotificationType | string;
  channel?: NotificationChannel;
  status?: NotificationStatus;
  data?: NotificationData;
  translations?: NotificationTranslationsPayload;
}

/** `MarkAllAsReadRequest` — `user_id` required, `user_type` a whitelisted class. */
export interface MarkAllAsReadPayload {
  user_id: number;
  user_type?: string;
}

export interface MarkAllAsReadResult {
  unread_count?: number;
  count: number;
}

/**
 * `reSendNotification` has no FormRequest and no resource — the service's raw
 * return is echoed. Shape is not part of the published contract, so it stays
 * opaque; the UI reports success from the envelope message, not from the body.
 */
export type ResendNotificationResult = Record<string, unknown>;
