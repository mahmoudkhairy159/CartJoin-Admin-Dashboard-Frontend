import { FilterSpec, ListQuery, positiveIntegerQueryValue } from '@shared/utils/list-query';

/**
 * The tenant-branches index filters — the two the platform actually applies.
 *
 * `TenantBranchController::indexFilters()` also accepts `createdBetween`,
 * `createdBy` and `updatedBy`, but `TenantBranchFilter` implements only
 * `search()` and `tenantId()`. The platform's filter mechanism ignores any key
 * with no matching method, so those three are accepted and silently discarded —
 * a request carrying them returns the *unfiltered* collection (B-004).
 *
 * They are deliberately not declared here: a control bound to any of them would
 * look like it worked while doing nothing, which is worse than not offering it.
 */
export interface TenantBranchFilters {
  tenantId: number;
}

/**
 * The single declaration of the branch list filters: it drives URL parsing, the
 * filter bar's value round-trip, the clear action, and the list request.
 *
 * `search` comes from the shared base query. No `sort` is declared — see
 * `toBranchQueryRecord` in the API service.
 */
export const TENANT_BRANCH_FILTER_SPEC: FilterSpec<TenantBranchFilters> = {
  tenantId: positiveIntegerQueryValue,
};

export type TenantBranchListQuery = ListQuery<TenantBranchFilters>;
