import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Coupon/config/acl.php` — six keys. There is no toggle endpoint, so
 * no separate toggle permission; `coupons.redemptions.show` independently
 * guards the redemption history route and its link/controls.
 */
export const COUPON_PERMISSIONS = {
  show: 'coupons.show',
  create: 'coupons.create',
  update: 'coupons.update',
  destroy: 'coupons.destroy',
  redemptionsShow: 'coupons.redemptions.show',
  export: 'coupons.export',
} as const satisfies Record<string, PermissionKey>;
