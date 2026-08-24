import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  stringQueryValue,
} from '@shared/utils/list-query';

export interface VendorAddressFilters {
  search: string;
  vendorId: number;
  tenantId: number;
  type: number;
  countryId: number;
}

export const VENDOR_ADDRESS_FILTER_SPEC: FilterSpec<VendorAddressFilters> = {
  search: stringQueryValue,
  vendorId: positiveIntegerQueryValue,
  tenantId: positiveIntegerQueryValue,
  type: positiveIntegerQueryValue,
  countryId: positiveIntegerQueryValue,
};

export type VendorAddressListQuery = ListQuery<VendorAddressFilters>;
