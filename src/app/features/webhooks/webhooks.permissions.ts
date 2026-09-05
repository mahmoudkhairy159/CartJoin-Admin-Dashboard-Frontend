import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Webhook/config/acl.php` — exactly three keys, and the controller
 * constructor splits them across the five routes:
 *
 * ```php
 * $this->middleware('permission:webhook-deliveries.show')->only(['index', 'deliveries', 'delivery']);
 * $this->middleware('permission:webhooks.block')->only('block');
 * $this->middleware('permission:webhooks.unblock')->only('unblock');
 * ```
 *
 * Note the asymmetry: the **registrations** list is gated on the *deliveries*
 * key, not on a `webhooks.show` key — there is no such key and no
 * single-webhook show route. `createCrudRoutes` is therefore not used.
 */
export const WEBHOOK_PERMISSIONS = {
  show: 'webhook-deliveries.show',
  block: 'webhooks.block',
  unblock: 'webhooks.unblock',
} as const satisfies Record<string, PermissionKey>;
