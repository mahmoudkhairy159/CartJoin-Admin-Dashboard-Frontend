import { FilterSpec, ListQuery, positiveIntegerQueryValue } from '@shared/utils/list-query';

export interface VendorDocumentFilters {
  vendorId: number;
  type: number;
  status: number;
}

export const VENDOR_DOCUMENT_FILTER_SPEC: FilterSpec<VendorDocumentFilters> = {
  vendorId: positiveIntegerQueryValue,
  type: positiveIntegerQueryValue,
  status: positiveIntegerQueryValue,
};

export type VendorDocumentListQuery = ListQuery<VendorDocumentFilters>;
