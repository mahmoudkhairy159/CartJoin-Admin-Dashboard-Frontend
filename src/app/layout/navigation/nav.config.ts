import { NavItem } from '@core/models/nav-item.model';
import { PermissionKey } from '@core/authorization/permission-keys';

const rolesShowPermission = 'roles.show' satisfies PermissionKey;

export const NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'nav.dashboard',
    icon: 'ri-dashboard-line',
    route: '/dashboard',
    permission: 'dashboard.show',
  },
  {
    label: 'nav.administration',
    icon: 'ri-shield-user-line',
    children: [
      {
        label: 'nav.roles',
        icon: 'ri-user-settings-line',
        route: '/roles',
        permission: rolesShowPermission,
      },
    ],
  },
] as const;
