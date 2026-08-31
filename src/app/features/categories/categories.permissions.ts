import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Category/config/acl.php`. There is no `categories.toggle` key —
 * `toggle-is-active` is gated by `categories.update`
 * (`CategoryController.php:37`).
 */
export const CATEGORY_PERMISSIONS = {
  show: 'categories.show',
  create: 'categories.create',
  update: 'categories.update',
  destroy: 'categories.destroy',
  export: 'categories.export',
} as const satisfies Record<string, PermissionKey>;
