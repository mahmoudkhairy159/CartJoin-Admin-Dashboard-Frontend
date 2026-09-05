import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Dashboard/config/acl.php` exposes exactly one key, and the
 * controller constructor applies it to the single route
 * (`permission:dashboard.show`).
 *
 * The three drill-down keys are **destinations, not dashboard grants**. The
 * widget counters are read-only telemetry with no drill-down endpoint behind
 * them (`dashboard-widgets.md`, constraint 4), so each link is an ordinary
 * client-side route. Its own route sits behind its own `permission:`
 * middleware server-side, so an operator holding `dashboard.show` alone must
 * not be offered a link that will 403 — each is gated on the destination key,
 * never on `dashboard.show`.
 */
export const DASHBOARD_PERMISSIONS = {
  show: 'dashboard.show',
  /** `/payments?status=failed` — `Modules/Payment/config/acl.php`. */
  payments: 'payments.transactions.show',
  /** The tenant-vendors screen — `Modules/Vendor/config/acl.php`. */
  tenantVendors: 'tenant-vendors.show',
  /** `/support-tickets` — `Modules/SupportTicket/config/acl.php`. */
  supportTickets: 'support-tickets.show',
} as const satisfies Record<string, PermissionKey>;
