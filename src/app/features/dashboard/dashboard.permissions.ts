import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Dashboard/config/acl.php` exposes exactly one key, and the
 * controller constructor applies it to the single route
 * (`permission:dashboard.show`).
 *
 * Every other key here is a **destination, not a dashboard grant**. The
 * widgets are read-only telemetry with no drill-down endpoint behind them, so
 * each link on the screen is an ordinary client-side route whose own
 * `permission:` middleware runs server-side. An operator holding
 * `dashboard.show` alone must never be offered a link that will 403, so each
 * link is gated on its destination key, never on `dashboard.show`.
 */
export const DASHBOARD_PERMISSIONS = {
  show: 'dashboard.show',
  /** `/payments?status=failed` — `Modules/Payment/config/acl.php`. */
  payments: 'payments.transactions.show',
  /** The tenant-vendors screen — `Modules/Vendor/config/acl.php`. */
  tenantVendors: 'tenant-vendors.show',
  /** `/support-tickets` — `Modules/SupportTicket/config/acl.php`. */
  supportTickets: 'support-tickets.show',
  /** `/orders` and `/orders/:id` — `Modules/Order/config/acl.php`. */
  orders: 'orders.show',
  /** `/products?status=…` — `Modules/Product/config/acl.php`. */
  products: 'catalog.products.show',
  /** `/reviews?status=…` — `Modules/Review/config/acl.php`. */
  reviews: 'reviews.show',
  /** `/tenants/:id` — `Modules/Tenant/config/acl.php`. */
  tenants: 'tenants.show',
  /** `/vendors/:id` — `Modules/Vendor/config/acl.php`. */
  vendors: 'vendors.show',
  /** `/users` — `Modules/User/config/acl.php`. */
  users: 'users.show',
} as const satisfies Record<string, PermissionKey>;
