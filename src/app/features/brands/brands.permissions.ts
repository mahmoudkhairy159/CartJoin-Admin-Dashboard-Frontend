import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Brand/config/acl.php`. There is no `brands.toggle` key —
 * `toggle-is-active` is gated by `brands.update` (`BrandController.php:37`).
 */
export const BRAND_PERMISSIONS = {
  show: 'brands.show',
  create: 'brands.create',
  update: 'brands.update',
  destroy: 'brands.destroy',
  export: 'brands.export',
} as const satisfies Record<string, PermissionKey>;
