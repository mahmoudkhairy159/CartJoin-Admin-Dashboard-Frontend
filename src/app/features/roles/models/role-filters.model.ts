import { ListQuery } from '@shared/utils/list-query';

/**
 * Roles index takes only the base paging/search/sort params — see
 * Modules/Admin/routes/admin-api.php. No filter spec is needed.
 */
export type RoleListQuery = ListQuery;
