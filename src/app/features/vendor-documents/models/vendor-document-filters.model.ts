import {
  FilterSpec,
  ListQuery,
  positiveIntegerQueryValue,
  enumQueryValue,
} from '@shared/utils/list-query';

export interface VendorDocumentFilters {
  vendorId: number;
  type: number;
  status: number;
  expiry: 'expired' | 'expiring' | 'undated';
}

export const VENDOR_DOCUMENT_FILTER_SPEC: FilterSpec<VendorDocumentFilters> = {
  vendorId: positiveIntegerQueryValue,
  type: positiveIntegerQueryValue,
  status: positiveIntegerQueryValue,
  expiry: enumQueryValue(['expired', 'expiring', 'undated']),
};

export type VendorDocumentListQuery = ListQuery<VendorDocumentFilters>;
