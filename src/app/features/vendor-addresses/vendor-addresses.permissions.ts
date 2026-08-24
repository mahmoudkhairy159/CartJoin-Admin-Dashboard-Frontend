import { VENDOR_PERMISSIONS } from '@features/vendors/vendors.permissions';

export const VENDOR_ADDRESS_PERMISSIONS = {
  show: VENDOR_PERMISSIONS.show,
  create: VENDOR_PERMISSIONS.create,
  update: VENDOR_PERMISSIONS.update,
  destroy: VENDOR_PERMISSIONS.destroy,
} as const;
