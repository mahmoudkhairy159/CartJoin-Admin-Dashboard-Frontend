import { PermissionKey } from '@core/authorization/permission-keys';

/** `Modules/Banner/config/acl.php` — admin-api CRUD plus PATCH toggle. */
export const BANNER_PERMISSIONS = {
  show: 'banners.show',
  create: 'banners.create',
  update: 'banners.update',
  destroy: 'banners.destroy',
} as const satisfies Record<string, PermissionKey>;
