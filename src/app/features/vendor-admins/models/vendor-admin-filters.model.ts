import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';
export interface VendorAdminFilters {
  vendorId: number;
  roleId: number;
  isActive: 0 | 1;
  isOwner: 0 | 1;
}

export const VENDOR_ADMIN_FILTER_SPEC: FilterSpec<VendorAdminFilters> = {
  vendorId: positiveIntegerQueryValue,
  roleId: positiveIntegerQueryValue,
  isActive: zeroOrOneQueryValue,
  isOwner: zeroOrOneQueryValue,
};

export type VendorAdminListQuery = Omit<ListQuery<VendorAdminFilters>, 'sort'>;
