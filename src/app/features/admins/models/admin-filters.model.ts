import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

/** The admins index filters, verified against Modules/Admin routes/admin-api.php. */
export interface AdminFilters {
  isActive: 0 | 1;
  roleId: number;
  blocked: 0 | 1;
}

/**
 * The single declaration of the admins list filters: it drives URL parsing,
 * the filter bar's value round-trip, the clear action, and the list request.
 */
export const ADMIN_FILTER_SPEC: FilterSpec<AdminFilters> = {
  isActive: zeroOrOneQueryValue,
  roleId: positiveIntegerQueryValue,
  blocked: zeroOrOneQueryValue,
};

export type AdminListQuery = ListQuery<AdminFilters>;
