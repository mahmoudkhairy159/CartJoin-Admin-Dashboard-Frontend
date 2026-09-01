import { PermissionKey } from '@core/authorization/permission-keys';

/** `Modules/FlashSale/config/acl.php` — show + update only on this surface. */
export const FLASH_SALE_PERMISSIONS = {
  show: 'flash-sales.show',
  update: 'flash-sales.update',
} as const satisfies Record<string, PermissionKey>;
