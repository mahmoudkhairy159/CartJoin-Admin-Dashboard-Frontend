import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Product/config/acl.php` — three-segment keys (never parse them).
 * Publisher authority covers explicit publish, reject and unpublish commands;
 * `catalog.products.export|import`
 * and `catalog.attributes.manage` are registered but unreachable on this
 * surface (products.md Known Limitations).
 */
export const PRODUCT_PERMISSIONS = {
  show: 'catalog.products.show',
  create: 'catalog.products.create',
  update: 'catalog.products.update',
  publish: 'catalog.products.publish',
  destroy: 'catalog.products.destroy',
} as const satisfies Record<string, PermissionKey>;
