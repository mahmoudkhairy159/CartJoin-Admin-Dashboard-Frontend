import { PermissionKey } from '@core/authorization/permission-keys';

/**
 * Settings module platform-scope ACL. Keys verified against
 * Modules/Settings/config/acl.php and PlatformSettingController middleware.
 */
export const PLATFORM_SETTINGS_PERMISSIONS = {
  show: 'settings.platform.show',
  manage: 'settings.platform.manage',
} as const satisfies Readonly<Record<'show' | 'manage', PermissionKey>>;

/**
 * Settings module feature-flag ACL. Keys verified against
 * Modules/Settings/config/acl.php and FeatureFlagController middleware.
 */
export const FEATURE_FLAG_PERMISSIONS = {
  show: 'settings.feature-flags.show',
  manage: 'settings.feature-flags.manage',
} as const satisfies Readonly<Record<'show' | 'manage', PermissionKey>>;
