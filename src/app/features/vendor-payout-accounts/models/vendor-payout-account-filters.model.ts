import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  stringQueryValue,
  zeroOrOneQueryValue,
} from '@shared/utils/list-query';

export interface VendorPayoutAccountFilters {
  vendorId: number;
  tenantId: number;
  provider: string;
  isVerified: 0 | 1;
}

export const VENDOR_PAYOUT_ACCOUNT_FILTER_SPEC: FilterSpec<VendorPayoutAccountFilters> = {
  vendorId: positiveIntegerQueryValue,
  tenantId: positiveIntegerQueryValue,
  provider: stringQueryValue,
  isVerified: zeroOrOneQueryValue,
};

export type VendorPayoutAccountListQuery = ListQuery<VendorPayoutAccountFilters>;
