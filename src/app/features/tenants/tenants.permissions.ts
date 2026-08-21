import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Every permission key the tenants feature routes or gates on, declared once.
 *
 * `tenants.act-as` and `tenants.cross-tenant` exist in the ACL catalogue and
 * in the generated `PermissionKey` union but back no route — they are
 * deliberately omitted here, and that omission is how FR-067 is enforced:
 * this constant is the feature's allowlist.
 */
export const TENANT_PERMISSIONS = {
  show: 'tenants.show',
  create: 'tenants.create',
  update: 'tenants.update',
  destroy: 'tenants.destroy',
  export: 'tenants.export',
  import: 'tenants.import',
} as const satisfies Record<string, PermissionKey>;
