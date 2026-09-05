import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Notification/config/acl.php` — five keys, applied in
 * `Admin\NotificationController::__construct` (lines 44-48):
 *
 * ```php
 * permission:notifications.show    -> index, show, statistics
 * permission:notifications.update  -> update, markAsRead, markAllAsRead
 * permission:notifications.destroy -> destroy
 * permission:notifications.send    -> sendNotification
 * permission:notifications.resend  -> reSendNotification
 * ```
 *
 * The `/me/notifications` trio (`myIndex`, `myMarkAsRead`, `myMarkAllAsRead`)
 * is **deliberately absent** from every `->only([...])` list, so it carries no
 * permission gate at all — any authenticated admin reaches their own inbox.
 * Never gate the inbox or the header bell on a key from this map.
 */
export const NOTIFICATION_PERMISSIONS = {
  show: 'notifications.show',
  update: 'notifications.update',
  destroy: 'notifications.destroy',
  send: 'notifications.send',
  resend: 'notifications.resend',
} as const satisfies Record<string, PermissionKey>;
