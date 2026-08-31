import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Product/config/acl.php` — three-segment keys (never parse them).
 * Only these four have admin routes; `catalog.products.publish|export|import`
 * and `catalog.attributes.manage` are registered but unreachable on this
 * surface (products.md Known Limitations).
 */
export const PRODUCT_PERMISSIONS = {
  show: 'catalog.products.show',
  create: 'catalog.products.create',
  update: 'catalog.products.update',
  destroy: 'catalog.products.destroy',
} as const satisfies Record<string, PermissionKey>;
