import { QueryParamValue } from '@core/api/query-params.util';
import { ListQuerySort, rangeQueryParams } from '@shared/utils/list-query';
import {
  USER_GROUP_SORTABLE_COLUMNS,
  UserGroupListQuery,
} from '../models/user-group-filters.model';

/**
 * Forwards a sort only when its field is in `BaseController`'s default
 * allowlist (`id`, `created_at`, `updated_at`). `indexSortBy()` silently drops
 * anything else, so sending it would advertise control the endpoint does not
 * offer.
 */
export function userGroupSortParams(
  sort: ListQuerySort | undefined,
): Record<string, QueryParamValue> {
  if (!sort || !(USER_GROUP_SORTABLE_COLUMNS as readonly string[]).includes(sort.field)) {
    return {};
  }

  return { sortBy: sort.field, sortDirection: sort.direction };
}

/**
 * Exactly the keys `Admin\UserGroupController::indexFilters()` whitelists,
 * plus `page`, the `per_page` the base controller reads (default **10**), and
 * the two honoured sort params. `dateRange` goes on the wire as a real
 * two-element query array because `UserGroupFilter::dateRange()` requires
 * `is_array($dates) && count($dates) === 2`.
 */
export function userGroupListParams(query: UserGroupListQuery): Record<string, QueryParamValue> {
  return {
    page: query.page ?? 1,
    per_page: query.per_page ?? 10,
    search: query.search,
    tenantId: query.tenantId,
    isDefault: query.isDefault,
    ...rangeQueryParams('dateRange', query.dateRange),
    ...userGroupSortParams(query.sort),
  };
}
