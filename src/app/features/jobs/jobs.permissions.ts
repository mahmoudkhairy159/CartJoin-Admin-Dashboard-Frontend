import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * There is **no** `jobs.*` ACL group — the Job Center is a client-side view over
 * jobs this session dispatched, not a backend resource, so inventing a key would
 * mean inventing a permission the server never checks (CLAUDE.md hard rule 7).
 *
 * Instead the route is gated on the **union of the export grants that can put a
 * row on this screen**: the six standard async-export resources plus report
 * exports. `permissionGuard` treats an array as *any of*, so anyone who can
 * queue at least one kind of job can see the queue, and an admin who can queue
 * none never reaches a screen that would be permanently empty.
 *
 * `tenant-admins.export` is included as a raw generated key rather than through
 * `TENANT_ADMIN_PERMISSIONS`: that const deliberately omits export/import
 * because the frontend defers tenant-admin bulk tooling (D-004), but the ACL key
 * exists and a job registered under it must not be invisible.
 */
export const JOB_CENTER_PERMISSIONS = [
  'admins.export',
  'users.export',
  'tenants.export',
  'tenant-branches.export',
  'tenant-admins.export',
  'vendors.export',
  'reports.export',
] as const satisfies readonly PermissionKey[];
