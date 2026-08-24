import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Every permission key the vendors feature routes or gates on, declared once.
 *
 * `vendors.act-as` and `vendors.cross-vendor` exist in the ACL catalogue and
 * in the generated `PermissionKey` union but back no route — they are
 * deliberately omitted here, and that omission is how FR-067 is enforced:
 * this constant is the feature's allowlist.
 */
export const VENDOR_PERMISSIONS = {
  show: 'vendors.show',
  create: 'vendors.create',
  update: 'vendors.update',
  destroy: 'vendors.destroy',
  export: 'vendors.export',
  import: 'vendors.import',
} as const satisfies Record<string, PermissionKey>;
