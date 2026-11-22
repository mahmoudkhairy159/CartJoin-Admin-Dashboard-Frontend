import { VendorDocumentStatus } from '@domain/enums/vendor-document-status';
import { VendorDocumentType } from '@domain/enums/vendor-document-type';

export interface VendorSubresourceVendorSummary {
  id: number;
  name: string;
  slug: string | null;
}

export interface VendorDocument {
  id: number;
  vendor_id: number;
  type: VendorDocumentType;
  status: VendorDocumentStatus;
  expires_on?: string | null;
  is_expired?: boolean;
  expires_soon?: boolean;
  path: string | null;
  has_file?: boolean;
  url: string | null;
  created_at: string;
  updated_at: string;
  vendor?: VendorSubresourceVendorSummary | null;
}
