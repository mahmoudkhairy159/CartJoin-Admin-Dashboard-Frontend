import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';
import { TenantAdministrationSort } from '@features/tenant-roles/models/tenant-role-filters.model';

export interface TenantAdminFilters {
  tenantId: number;
  roleId: number;
  isActive: 0 | 1;
  blocked: 0 | 1;
  deletedByUser: 0 | 1;
}

export const TENANT_ADMIN_FILTER_SPEC: FilterSpec<TenantAdminFilters> = {
  tenantId: positiveIntegerQueryValue,
  roleId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
  blocked: zeroOrOneQueryValue,
  deletedByUser: zeroOrOneQueryValue,
};

export type TenantAdminListQuery = Omit<ListQuery<TenantAdminFilters>, 'sort'> & {
  sort?: TenantAdministrationSort;
};
