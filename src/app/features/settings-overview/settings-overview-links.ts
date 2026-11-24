import type { PermissionKey } from '@core/authorization/permission-keys';
import { PLATFORM_SETTINGS_PERMISSIONS } from '@features/platform-settings/platform-settings.permissions';
import { STOREFRONT_SETTINGS_PERMISSIONS } from '@features/storefront-settings/storefront-settings.permissions';
import { CONFIG_PERMISSIONS } from '@features/core/core.permissions';
import { FEATURE_FLAG_PERMISSIONS } from '@features/feature-flags/feature-flags.permissions';
import { FEATURE_RELEASE_PERMISSIONS } from '@features/feature-releases/feature-release.permissions';

export const SETTINGS_OVERVIEW_LINKS = [
  {
    path: '/platform-settings',
    label: 'nav.platformSettings',
    permission: PLATFORM_SETTINGS_PERMISSIONS.show,
  },
  { path: '/configs', label: 'nav.configs', permission: CONFIG_PERMISSIONS.show },
  { path: '/feature-flags', label: 'nav.featureFlags', permission: FEATURE_FLAG_PERMISSIONS.show },
  {
    path: '/feature-releases',
    label: 'nav.featureReleases',
    permission: FEATURE_RELEASE_PERMISSIONS.show,
  },
  {
    path: '/storefront-settings',
    label: 'nav.storefrontSettings',
    permission: STOREFRONT_SETTINGS_PERMISSIONS.show,
  },
] as const;

export const SETTINGS_OVERVIEW_PERMISSIONS = SETTINGS_OVERVIEW_LINKS.flatMap<PermissionKey>(
  ({ permission }) => (typeof permission === 'string' ? [permission] : [...permission]),
);
