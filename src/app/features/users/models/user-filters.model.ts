import {
  FilterSpec,
  ListQuery,
  ListQuerySort,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/**
 * The filters `GET /users` can actually reach. `BaseController::indexFilters()`
 * (not overridden by `UserController`) whitelists
 * `search, status, blocked, tenantId, verified, createdBetween, createdBy,
 * updatedBy, deletedBy`; of those, `UserFilter` implements
 * `search, blocked, tenantId, verified, createdBetween, createdBy, updatedBy`
 * — `status`/`deletedBy` are silent no-ops. `isActive` is a real filter method
 * but is **not** whitelisted, so no active-state filter exists on this screen.
 *
 * `createdBetween`/`createdBy`/`updatedBy` are reachable but have no
 * filter-bar primitive in this app, so the screen exposes the three below.
 */
export interface UserFilters {
  /** First registration store. */
  tenantId: number;
  /** Store relationship, independent of registration origin. */
  customerTenantId: number;
  /** `UserFilter::userGroupId()` — membership via `user_group_members`; whitelisted by `Admin\UserController::indexFilters()`. */
  userGroupId: number;
  blocked: 0 | 1;
  verified: 0 | 1;
}

export const USER_FILTER_SPEC: FilterSpec<UserFilters> = {
  tenantId: positiveIntegerQueryValue,
  customerTenantId: positiveIntegerQueryValue,
  userGroupId: positiveIntegerQueryValue,
  blocked: zeroOrOneQueryValue,
  verified: zeroOrOneQueryValue,
};

/** Whitelisted by `BaseController::indexSortableColumns()` — the only three. */
type UserSortField = 'id' | 'created_at' | 'updated_at';

interface UserSort extends ListQuerySort {
  field: UserSortField;
}

export type UserListQuery = Omit<ListQuery<UserFilters>, 'sort'> & {
  sort?: UserSort;
};
