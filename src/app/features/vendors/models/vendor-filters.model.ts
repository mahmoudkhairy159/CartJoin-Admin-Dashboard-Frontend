import { FilterSpec, ListQuery, zeroOrOneQueryValue } from '@shared/utils/list-query';

/** The vendors index filters, verified against Modules/Vendor routes/admin-api.php. */
export interface VendorFilters {
  isActive: 0 | 1;
}

/**
 * The single declaration of the vendors list filters: it drives URL parsing,
 * the filter bar's value round-trip, the clear action, and the list request.
 * There is no `vendorId` filter — the vendor *is* the scope.
 */
export const VENDOR_FILTER_SPEC: FilterSpec<VendorFilters> = {
  isActive: zeroOrOneQueryValue,
};

export type VendorListQuery = ListQuery<VendorFilters>;
