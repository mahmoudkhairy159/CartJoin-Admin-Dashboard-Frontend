import { NavItem } from '@core/models/nav-item.model';
import { ADMIN_PERMISSIONS } from '@features/admins/admins.permissions';
import { ROLE_PERMISSIONS } from '@features/roles/roles.permissions';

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
        permission: ROLE_PERMISSIONS.show,
      },
      {
        label: 'nav.admins',
        icon: 'ri-admin-line',
        route: '/admins',
        permission: ADMIN_PERMISSIONS.show,
      },
    ],
  },
] as const;
