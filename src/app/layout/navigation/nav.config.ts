import { NavItem } from '@core/models/nav-item.model';
import { PermissionKey } from '@core/authorization/permission-keys';

const rolesShowPermission = 'roles.show' satisfies PermissionKey;
const adminsShowPermission = 'admins.show' satisfies PermissionKey;

const MAIN_SECTION = 'nav.sections.main';

export const NAV_ITEMS: readonly NavItem[] = [
  {
    label: 'nav.dashboard',
    icon: 'ri-dashboard-line',
    route: '/dashboard',
    permission: 'dashboard.show',
    section: MAIN_SECTION,
  },
  {
    label: 'nav.administration',
    icon: 'ri-shield-user-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.roles',
        icon: 'ri-user-settings-line',
        route: '/roles',
        permission: rolesShowPermission,
      },
      {
        label: 'nav.admins',
        icon: 'ri-admin-line',
        route: '/admins',
        permission: adminsShowPermission,
      },
    ],
  },
] as const;
