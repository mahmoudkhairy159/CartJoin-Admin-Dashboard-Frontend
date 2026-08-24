import { PermissionKey } from '@core/authorization/permission-keys';

export const VENDOR_DOCUMENT_PERMISSIONS = {
  show: 'vendor-documents.show',
  create: 'vendor-documents.create',
  update: 'vendor-documents.update',
  destroy: 'vendor-documents.destroy',
  approve: 'vendor-documents.approve',
  reject: 'vendor-documents.reject',
} as const satisfies Record<string, PermissionKey>;
