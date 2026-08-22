import {
  FilterSpec,
  ListQuery,
  ListQuerySort,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

export interface TenantRoleFilters {
  tenantId: number;
}

export const TENANT_ROLE_FILTER_SPEC: FilterSpec<TenantRoleFilters> = {
  tenantId: positiveIntegerQueryValue,
};

export type TenantAdministrationSortField = 'id' | 'created_at' | 'updated_at';

export interface TenantAdministrationSort extends Omit<ListQuerySort, 'field'> {
  field: TenantAdministrationSortField;
}

export type TenantRoleListQuery = Omit<ListQuery<TenantRoleFilters>, 'sort'> & {
  sort?: TenantAdministrationSort;
};
