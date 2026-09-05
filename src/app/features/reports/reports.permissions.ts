import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Reports/config/acl.php` registers exactly two keys, and
 * `Admin/ReportController::__construct` binds them per action:
 *
 * | key              | routes                                     |
 * |------------------|--------------------------------------------|
 * | `reports.show`   | `GET /reports/{type}`                      |
 * | `reports.export` | `POST /reports/{type}/export`              |
 * | *(none)*         | `GET /reports/exports/{jobId}` — auth only |
 *
 * The status route is deliberately ungated: `middleware('auth:admin-api')` with
 * no `permission:`. Ownership is the boundary — `ReportService::exportStatus()`
 * `abort(404)`s unless the cached `actor_type`/`actor_id` match the caller. So
 * there is no key to check before polling, and inventing one would hide jobs
 * from the admin who owns them.
 */
export const REPORT_PERMISSIONS = {
  show: 'reports.show',
  export: 'reports.export',
} as const satisfies Record<string, PermissionKey>;
