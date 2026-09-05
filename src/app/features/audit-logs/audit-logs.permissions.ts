import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/AuditLog/config/acl.php` — exactly two keys, and the module
 * declares **no write routes at all**, so there is deliberately no `create`,
 * `update` or `destroy` member to reach for.
 *
 * `AuditLogController::__construct` applies `permission:audit-logs.show` to
 * `index` + `show` and `permission:audit-logs.export` to `export`, so the
 * export affordance is gated independently of the list.
 */
export const AUDIT_LOG_PERMISSIONS = {
  show: 'audit-logs.show',
  export: 'audit-logs.export',
} as const satisfies Record<string, PermissionKey>;
