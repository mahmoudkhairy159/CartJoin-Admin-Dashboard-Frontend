import {
  FilterSpec,
  ListQuery,
  ListQuerySort,
  positiveIntegerQueryValue,
} from '@shared/utils/list-query';

export interface VendorRoleFilters {
  vendorId: number;
}

export const VENDOR_ROLE_FILTER_SPEC: FilterSpec<VendorRoleFilters> = {
  vendorId: positiveIntegerQueryValue,
};

export type VendorRoleSortField = 'id' | 'created_at' | 'updated_at';

export interface VendorRoleSort extends Omit<ListQuerySort, 'field'> {
  field: VendorRoleSortField;
}

export type VendorRoleListQuery = Omit<ListQuery<VendorRoleFilters>, 'sort'> & {
  sort?: VendorRoleSort;
};
