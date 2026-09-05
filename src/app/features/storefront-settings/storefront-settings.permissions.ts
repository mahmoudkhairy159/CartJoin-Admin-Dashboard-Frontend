import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * `Modules/Storefront/config/acl.php:19-31` — a **single** key. It guards the
 * module's one and only platform-admin route, and it is applied in the
 * controller *constructor*
 * (`App/Http/Controllers/Admin/StorefrontSettingsController.php:34`), so it
 * covers every method the class will ever gain.
 *
 * There is no manage/update key on this guard: writes to storefront settings
 * live on the tenant surface (`Controllers/Tenant/StorefrontSettingsController`),
 * which this dashboard does not talk to.
 */
export const STOREFRONT_SETTINGS_PERMISSIONS = {
  show: 'storefront.settings.show',
} as const satisfies Record<string, PermissionKey>;
