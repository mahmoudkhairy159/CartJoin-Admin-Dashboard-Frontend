import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/GiftCard/config/acl.php` declares exactly these three keys, and
 * `routes/admin-api.php` puts one on each of the three routes:
 *
 * ```php
 * Route::get('gift-card-overview',        …)->middleware('permission:gift-cards.show');
 * Route::get('gift-card-reconciliation',  …)->middleware('permission:gift-cards.reconcile');
 * Route::get('gift-card-security-alerts', …)->middleware('permission:gift-cards.security-monitor');
 * ```
 *
 * They are **independent**: an operator may hold `show` without `reconcile`, so
 * each Angular route is gated on its own key rather than on a shared `show`.
 * Keys are imported from the generated `PermissionKey` union, never typed by
 * hand, and never parsed (they are opaque strings).
 */
export const GIFT_CARD_PERMISSIONS = {
  show: 'gift-cards.show',
  reconcile: 'gift-cards.reconcile',
  securityMonitor: 'gift-cards.security-monitor',
} as const satisfies Record<string, PermissionKey>;

/**
 * All three keys, for the parent route and the nav group: holding any one of
 * them is enough to enter `/gift-cards`, and each child route then enforces the
 * specific key its endpoint requires. Mirrors `GEO_SHOW_PERMISSIONS`.
 */
export const GIFT_CARD_SHOW_PERMISSIONS = [
  GIFT_CARD_PERMISSIONS.show,
  GIFT_CARD_PERMISSIONS.reconcile,
  GIFT_CARD_PERMISSIONS.securityMonitor,
] as const satisfies readonly PermissionKey[];
