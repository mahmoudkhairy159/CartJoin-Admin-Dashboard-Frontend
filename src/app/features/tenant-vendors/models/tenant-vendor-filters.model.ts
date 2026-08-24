import {
  FilterSpec,
  ListQuery,
  ListQuerySort,
  positiveIntegerQueryValue,
  stringQueryValue,
} from '@shared/utils/list-query';

export interface TenantVendorFilters {
  search: string;
  status: number;
  tenantId: number;
  vendorId: number;
}

export const TENANT_VENDOR_FILTER_SPEC: FilterSpec<TenantVendorFilters> = {
  search: stringQueryValue,
  status: positiveIntegerQueryValue,
  tenantId: positiveIntegerQueryValue,
  vendorId: positiveIntegerQueryValue,
};

export type TenantVendorSortField = 'id' | 'created_at' | 'updated_at';

export interface TenantVendorSort extends Omit<ListQuerySort, 'field'> {
  field: TenantVendorSortField;
}

export type TenantVendorListQuery = Omit<ListQuery<TenantVendorFilters>, 'sort'> & {
  sort?: TenantVendorSort;
};
