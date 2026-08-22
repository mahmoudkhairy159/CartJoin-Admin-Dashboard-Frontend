import { NavItem } from '@core/models/nav-item.model';
import { ADMIN_PERMISSIONS } from '@features/admins/admins.permissions';
import { ROLE_PERMISSIONS } from '@features/roles/roles.permissions';
import { TENANT_BRANCH_PERMISSIONS } from '@features/tenant-branches/tenant-branches.permissions';
import { TENANT_ADMIN_PERMISSIONS } from '@features/tenant-admins/tenant-admins.permissions';
import { TENANT_PERMISSIONS } from '@features/tenants/tenants.permissions';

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
  {
    label: 'nav.tenancy',
    icon: 'ri-building-line',
    section: MAIN_SECTION,
    children: [
      {
        label: 'nav.tenants',
        icon: 'ri-store-2-line',
        route: '/tenants',
        permission: TENANT_PERMISSIONS.show,
      },
      {
        label: 'nav.branches',
        icon: 'ri-map-pin-line',
        route: '/tenant-branches',
        permission: TENANT_BRANCH_PERMISSIONS.show,
      },
      {
        label: 'nav.tenantAdmins',
        icon: 'ri-user-star-line',
        route: '/tenant-admins',
        permission: TENANT_ADMIN_PERMISSIONS.show,
      },
    ],
  },
] as const;
