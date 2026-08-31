import { PermissionKey } from '@core/authorization/permission-keys';

/** `Modules/FlashSale/config/acl.php` — admin-api exposes read/update only. */
export const FLASH_SALE_PERMISSIONS = {
  show: 'flash-sales.show',
  create: 'flash-sales.update',
  update: 'flash-sales.update',
} as const satisfies Record<string, PermissionKey>;
