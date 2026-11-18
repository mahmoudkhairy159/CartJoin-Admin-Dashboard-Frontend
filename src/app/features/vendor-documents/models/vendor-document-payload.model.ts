import { VendorDocumentStatus } from '@domain/enums/vendor-document-status';
import { VendorDocumentType } from '@domain/enums/vendor-document-type';

/**
 * `StoreVendorDocumentRequest` — `vendor_id`, `type` and the `path` **file** are
 * required; `status` is optional and defaults to `PENDING` at the DB level.
 */
export interface VendorDocumentCreatePayload {
  vendor_id: number;
  type: VendorDocumentType;
  /** The uploaded file. Named `path` because that is the request's field name. */
  path: File;
  expires_on?: string | null;
  status?: VendorDocumentStatus | null;
}

/**
 * `UpdateVendorDocumentRequest` — every rule is `sometimes`, so only the fields
 * actually supplied are persisted and the stored file survives an edit that
 * does not attach a replacement.
 */
export interface VendorDocumentUpdatePayload {
  vendor_id?: number;
  type?: VendorDocumentType;
  path?: File;
  expires_on?: string | null;
  status?: VendorDocumentStatus;
}

/** `mimes:pdf,jpg,jpeg,png,webp` on both write requests. */
export const VENDOR_DOCUMENT_FILE_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

/** `max:15000`, and Laravel counts kibibytes for a file rule. */
export const VENDOR_DOCUMENT_FILE_MAX_BYTES = 15000 * 1024;

export function validateVendorDocumentFile(file: File): string | null {
  if (
    !VENDOR_DOCUMENT_FILE_TYPES.includes(file.type as (typeof VENDOR_DOCUMENT_FILE_TYPES)[number])
  ) {
    return 'vendorDocuments.file.invalidType';
  }
  if (file.size > VENDOR_DOCUMENT_FILE_MAX_BYTES) {
    return 'vendorDocuments.file.tooLarge';
  }
  return null;
}
