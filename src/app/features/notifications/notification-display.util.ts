import { I18nService } from '@core/i18n/i18n.service';
import { NotificationTarget } from '@domain/enums/notification-target';
import { NotificationType } from '@domain/enums/notification-type';
import { NotificationUserType } from '@domain/enums/notification-user-type';
import { StatusChipVariant } from '@shared/components/status-chip/status-chip.component';
import { EntityType } from '@shared/utils/entity-destinations';
import {
  AdminNotification,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_STATUSES,
  NotificationChannel,
  NotificationStatus,
} from './models/notification.model';

/**
 * Chip and select label maps.
 *
 * `NotificationType`, `NotificationTarget` and `NotificationUserType` come from
 * the **generated** enums; `channel` and `status` are the two hand-written
 * unions (no PHP enum class exists for either). Every backend `label()` on this
 * module is unusable for display — `NotificationType::label()` is declared
 * `: int` and the others return translation *keys* — so real en/ar copy is owned
 * here, exactly as CLAUDE.md's "Generated code" section requires.
 *
 * Lives at the feature root so the header bell and the inbox can reuse it
 * without reaching into `pages/`.
 */
export function notificationTypeLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [NotificationType.CUSTOM]: i18n.instant('notifications.type.custom'),
    [NotificationType.CUSTOMER_CREATED]: i18n.instant('notifications.type.customerCreated'),
    [NotificationType.CUSTOMER_UPDATED]: i18n.instant('notifications.type.customerUpdated'),
    [NotificationType.CUSTOMER_ACTIVATED]: i18n.instant('notifications.type.customerActivated'),
    [NotificationType.CUSTOMER_DEACTIVATED]: i18n.instant('notifications.type.customerDeactivated'),
    [NotificationType.TENANT_CREATED]: i18n.instant('notifications.type.tenantCreated'),
    [NotificationType.TENANT_UPDATED]: i18n.instant('notifications.type.tenantUpdated'),
    [NotificationType.PAYMENT_RECEIVED]: i18n.instant('notifications.type.paymentReceived'),
    [NotificationType.PAYMENT_FAILED]: i18n.instant('notifications.type.paymentFailed'),
    [NotificationType.NEW_POLICY_UPDATE]: i18n.instant('notifications.type.newPolicyUpdate'),
    [NotificationType.SYSTEM_ANNOUNCEMENT]: i18n.instant('notifications.type.systemAnnouncement'),
    [NotificationType.SYSTEM_UPDATE]: i18n.instant('notifications.type.systemUpdate'),
  };
}

export function notificationChannelLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    database: i18n.instant('notifications.channel.database'),
    email: i18n.instant('notifications.channel.email'),
    sms: i18n.instant('notifications.channel.sms'),
    fcm: i18n.instant('notifications.channel.fcm'),
  };
}

export function notificationStatusLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    pending: i18n.instant('notifications.status.pending'),
    sent: i18n.instant('notifications.status.sent'),
    failed: i18n.instant('notifications.status.failed'),
  };
}

export function notificationTargetLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [NotificationTarget.ALL_CUSTOMERS]: i18n.instant('notifications.target.allCustomers'),
    [NotificationTarget.ALL_TENANT_ADMINS]: i18n.instant('notifications.target.allTenantAdmins'),
    [NotificationTarget.SPECIFIC_CUSTOMERS]: i18n.instant('notifications.target.specificCustomers'),
    [NotificationTarget.SPECIFIC_TENANT_ADMINS]: i18n.instant(
      'notifications.target.specificTenantAdmins',
    ),
    [NotificationTarget.ALL_ADMINS]: i18n.instant('notifications.target.allAdmins'),
    [NotificationTarget.SPECIFIC_ADMINS]: i18n.instant('notifications.target.specificAdmins'),
    [NotificationTarget.ALL_VENDOR_ADMINS]: i18n.instant('notifications.target.allVendorAdmins'),
    [NotificationTarget.SPECIFIC_VENDOR_ADMINS]: i18n.instant(
      'notifications.target.specificVendorAdmins',
    ),
  };
}

export function notificationUserTypeLabels(
  i18n: I18nService,
): Readonly<Record<string | number, string>> {
  return {
    [NotificationUserType.CUSTOMER]: i18n.instant('notifications.userType.customer'),
    [NotificationUserType.TENANT_ADMIN]: i18n.instant('notifications.userType.tenantAdmin'),
    [NotificationUserType.ADMIN]: i18n.instant('notifications.userType.admin'),
    [NotificationUserType.VENDOR_ADMIN]: i18n.instant('notifications.userType.vendorAdmin'),
  };
}

/** `status-chip` polarity: sent is green, failed is rose, pending (queued) is amber. */
export function notificationStatusVariant(
  status: NotificationStatus | string | null | undefined,
): StatusChipVariant {
  switch (status) {
    case 'pending':
      return 'warning';
    case 'sent':
      return 'success';
    case 'failed':
      return 'danger';
    default:
      return 'neutral';
  }
}

/**
 * Resend is accepted for `failed` and `pending` only. Anything else is refused
 * server-side with a raw 422 message, so the action is hidden rather than
 * offered-and-rejected.
 */
export function isResendable(status: NotificationStatus | string | null | undefined): boolean {
  return status === 'failed' || status === 'pending';
}

/**
 * The recipient kind's detail destination, for `app-entity-link`. Only the four
 * kinds with an implemented, independently guarded show route resolve; anything
 * else stays plain text.
 */
export function notificationUserEntityType(
  userType: NotificationUserType | number | null | undefined,
): EntityType | null {
  switch (userType) {
    case NotificationUserType.CUSTOMER:
      return 'user';
    case NotificationUserType.TENANT_ADMIN:
      return 'tenant-admin';
    case NotificationUserType.ADMIN:
      return 'admin';
    case NotificationUserType.VENDOR_ADMIN:
      return 'vendor-admin';
    default:
      return null;
  }
}

/**
 * `type` arrives as `{ value, label }` where `label` is a meaningless int
 * (`NotificationType::label(): int`). Only `value` is ever read.
 */
export function notificationTypeValue(
  record: Pick<AdminNotification, 'type'>,
): string | number | null {
  return record.type?.value ?? null;
}

/** `is_broadcast` is a `0|1` tinyint on the wire, sometimes cast to a bool. */
export function isBroadcast(record: Pick<AdminNotification, 'is_broadcast'>): boolean {
  return record.is_broadcast === true || record.is_broadcast === 1;
}

/** Narrowing guards for the two hand-written unions. */
export function isNotificationChannel(value: unknown): value is NotificationChannel {
  return (NOTIFICATION_CHANNELS as readonly unknown[]).includes(value);
}

export function isNotificationStatus(value: unknown): value is NotificationStatus {
  return (NOTIFICATION_STATUSES as readonly unknown[]).includes(value);
}
