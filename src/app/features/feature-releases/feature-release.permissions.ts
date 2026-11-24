import { PermissionKey } from '@core/authorization/permission-keys';
import { FEATURE_FLAG_PERMISSIONS } from '@features/feature-flags/feature-flags.permissions';

export const FEATURE_RELEASE_PERMISSIONS = {
  show: [
    'settings.feature-releases.show',
    FEATURE_FLAG_PERMISSIONS.show,
    'settings.feature-releases.approve',
    'settings.feature-releases.emergency',
  ],
  manage: ['settings.feature-releases.manage', FEATURE_FLAG_PERMISSIONS.manage],
  approve: 'settings.feature-releases.approve',
  emergency: 'settings.feature-releases.emergency',
  communicate: 'settings.feature-releases.communicate',
} as const satisfies Record<string, PermissionKey | readonly PermissionKey[]>;
