import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/ShippingProvider/config/acl.php` — exactly four keys, one per
 * standard CRUD action (`ShippingProviderController` constructor:
 * `permission:shipping-providers.{show,create,update,destroy}`). No toggle key
 * — there is no `toggle-is-active` route on this admin surface.
 */
export const SHIPPING_PROVIDER_PERMISSIONS = {
  show: 'shipping-providers.show',
  create: 'shipping-providers.create',
  update: 'shipping-providers.update',
  destroy: 'shipping-providers.destroy',
} as const satisfies Readonly<Record<'show' | 'create' | 'update' | 'destroy', PermissionKey>>;
