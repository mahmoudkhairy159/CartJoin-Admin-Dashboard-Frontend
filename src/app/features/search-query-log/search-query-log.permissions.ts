import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Search/config/acl.php` — a **single** key, guarding the module's
 * one and only admin route (`GET search/query-log`). There is no export
 * permission because there is no export endpoint, and no write key because
 * there is no write route.
 */
export const SEARCH_QUERY_LOG_PERMISSIONS = {
  show: 'search-query-log.show',
} as const satisfies Record<string, PermissionKey>;
